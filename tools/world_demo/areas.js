// areas.js — Mira as bare areas, to walk through and to measure: her home land with today's tile numbers, the road, the town, a wild
// wood to claim and build on, and north of the road wild land without end (src/game/land_wilds.js).
// Nothing of it is in the game. The layout: src/game/land_areas.js.
const bare = (w, h, set = []) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (set.find(([, a, b, c, d]) => x >= a && y >= b && x <= c && y <= d) || '.')[0]).join(''));
const TREES = ['oak', 'pine', 'birch', 'bush', 'fern'];
const MIRA_AREAS = {
  // Where the home land, the wood beside it and the town lie nothing wild can: the first row of the wilds is one area wide.
  lay: 1, ...LandWilds.of({ seed: 4711, world: 'mira', at: [150, 44], from: { area: 'road', way: 'north', x: 36 }, shut: [[-1e9, 0, -1, 0], [1, 0, 1e9, 0], [-1e9, 1, -2, 1]] }), home: 'home', areas: {
    // Today's map. The street goes on over the river and past the third homestead to the east.
    home: {
      id: 'home', name: 'Home', world: 'mira', at: [0, 0], w: 150, h: 120, seed: 21, rim: 16, sight: [-12, -14, 155, 126], start: { x: 59, y: 75 },
      rows: bare(150, 120, [['=', 84, 59, 90, 62]]), stairs: [],
      streams: [[1.6, [1, -20], [2.4, 5], [1.6, 20], [1.2, 35], [2.4, 50], [1.2, 60], [2, 80], [1.2, 98], [2, 115], [1, 140]], [1.25, [87, -20], [87.6, 0], [88.6, 6], [87.6, 15], [88.8, 22], [86.8, 30], [86.6, 47], [86.9, 60], [86.4, 65], [87.8, 72], [88.4, 79], [87, 86], [87.3, 95], [85.8, 102], [87.8, 111], [88, 140]]],
      paths: [['dirt', 1.4, [55, 74.5], [56, 71], [56.5, 60.5]], ['dirt', 1.1, [25, 60], [56.5, 60.5], [92, 60.5], [96, 64.5], [166, 64.5]], ['dirt', 0.9, [72.5, 60.5], [71.5, 66], [71.5, 74]], ['dirt', 0.8, [71.5, 73.5], [77, 73.5]], ['dirt', 3.4, [55, 76], [57, 76]], ['dirt', 1, [57.5, 60], [56.6, 40], [58, 18], [57.5, -16]]],
      ways: { north: { at: [56, 0, 58, 0], to: 'north', into: 'south', out: [57, 3] }, east: { at: [149, 63, 149, 65], to: 'road', into: 'west', out: [146, 64] } },
      bare: [[62, 44, 90, 65], [91, 62, 149, 66], [54, 58, 61, 62], [55, 0, 60, 57]], kept: [['relic_3', 77, 50]],
      things: [['sign', 58, 62], ['lamp', 60, 62], ['lamp', 83, 62], ['lamp', 92, 63], ['lamp', 147, 62]],
      woods: [[62, 44, 83, 57, 0.2, TREES, 1], [150, -15, 165, 135, 0.5, TREES], [-15, -15, 149, -1, 0.5, TREES], [-15, 120, 149, 135, 0.5, TREES], [-15, 0, -1, 119, 0.5, TREES], [6, 4, 145, 116, 0.06, ['wild', 'sedge', 'fern'], 0.3], [80, 0, 95, 119, 0.4, ['reeds']]],
    },
    // A wild wood beside home, with a hill at its back and a stream along its side: whoever has its deed can clear it, power it and build.
    north: {
      id: 'north', name: 'North Wood', about: 'Wild land. A sign stands by the path.', world: 'mira', at: [35, -40], w: 44, h: 40, seed: 31, rim: 16, sight: [-10, -10, 54, 50], top: 1.2, crops: ['carrot', 'grain', 'tomato'],
      rows: bare(44, 40, [['^', 0, 0, 23, 11], ['^', 24, 0, 29, 7]]), stairs: [[12, 8, 14, 11]],
      streams: [[1.4, [40.4, -20], [40.2, 0], [41, 9], [40.3, 18], [40.4, 27], [41.4, 36], [40.8, 60]]],
      paths: [['dirt', 1, [22.5, 56], [22.5, 39], [21.6, 31], [22.4, 24], [18, 17.5], [13.5, 13.5]]],
      ways: { south: { at: [21, 39, 23, 39], to: 'home', into: 'north', out: [22, 36] } },
      sites: [{ piece: 'windmill', name: 'Hill', at: [7, 7] }, { piece: 'mill', name: 'Stream', at: [37, 22] }, { piece: 'sun_house', name: 'Rock shelf', at: [30, 12] }],
      things: [['sign', 25, 33, { find: { kind: 'sign', deed: 1, name: 'North Wood' } }]],
      woods: [[2, 13, 37, 37, 0.09, ['oak', 'pine', 'birch'], 1.2, 1], [1, 1, 28, 9, 0.12, ['pine', 'oak'], 0.8, 1], [24, 9, 37, 18, 0.26, ['boulder'], 0.8, 1], [1, 13, 37, 37, 0.018, ['boulder'], 1, 1], [1, 1, 27, 9, 0.08, ['boulder'], 0.8, 1], [0, 0, 43, 39, 0.10, ['wild', 'sedge', 'fern'], 0.3], [36, -10, 44, 50, 0.4, ['reeds']],
        [-15, -15, 59, -1, 0.5, TREES], [-15, 40, 59, 55, 0.45, TREES, 1.2], [-15, 0, -1, 39, 0.5, TREES], [44, 0, 59, 39, 0.5, TREES]],
    },
    // The road to town, through a wood.
    road: {
      id: 'road', name: 'The mill road', world: 'mira', at: [150, 44], w: 112, h: 40, seed: 22, rim: 16, sight: [-12, -12, 116, 46], rows: bare(112, 40), stairs: [],
      streams: [], paths: [['dirt', 1.1, [-16, 20.5], [8, 20.5], [22, 14], [38, 17], [50, 26], [66, 27], [80, 18], [96, 20.5], [128, 20.5]], ['dirt', 0.7, [38, 17], [42, 9], [40, 6]], ['dirt', 1, [41.4, 10.5], [37.6, 6], [36.5, 3], [36.5, -16]], ['dirt', 0.7, [60.5, 22.4], [60.5, 26.5]], ['dirt', 0.7, [98.4, 13.5], [102.5, 13.5], [103.5, 20.5]]],
      wayside: [[60, 20, 0], [96, 13, 1]], clear: [[56, 16, 63, 23], [92, 9, 99, 16]], lot: 5,
      ways: { north: { at: [35, 0, 37, 0], to: 'wild_0_0', into: 'south', out: [36, 3] }, west: { at: [0, 19, 0, 21], to: 'home', into: 'east', out: [3, 20] }, east: { at: [111, 19, 111, 21], to: 'town', into: 'west', out: [108, 20] } },
      things: [['lamp', 22, 16], ['lamp', 50, 24], ['lamp', 80, 20], ['bench', 40, 5], ['glyph', 43, 5], ['chest', 71, 34, { find: { kind: 'chest', name: 'Chest' } }], ['ore', 30, 27, { find: { kind: 'node', node: 'ore', name: 'Ore' } }]],
      woods: [[-15, -15, 127, 11, 0.42, TREES, 0.9], [-15, 12, 127, 55, 0.3, TREES, 1.1], [0, 0, 111, 39, 0.1, ['wild', 'sedge', 'fern'], 0.3]],
    },
    // The town round its square, everything under the name it has today.
    town: {
      id: 'town', name: 'Mira Town', world: 'mira', at: [262, 36], w: 64, h: 56, seed: 23, rim: 16, sight: [-12, -12, 70, 62], rows: bare(64, 56), stairs: [],
      streams: [], paths: [['dirt', 1.1, [-16, 28.5], [20, 28.5]], ['stone', 4.2, [27, 28.5], [38, 28.5]], ['stone', 1, [32.5, 28], [32.5, 20]], ['dirt', 0.8, [38, 28.5], [52, 28.5]], ['dirt', 0.8, [32.5, 30], [32.5, 41]], ['dirt', 0.8, [24, 41], [42, 41]], ['dirt', 0.8, [14, 28.5], [14, 23]]],
      ways: { west: { at: [0, 27, 0, 29], to: 'road', into: 'east', out: [3, 28] } },
      kept: [['hall', 32, 19, { piece: 'hall' }], ['guild', 24, 22, { piece: 'guild' }], ['cantina', 41, 22, { piece: 'cantina' }], ['h6', 48, 26, { piece: 'forge' }], ['h1', 14, 21, { piece: 'cottage_1' }], ['h2', 52, 26, { piece: 'cottage_2' }], ['h3', 24, 39, { piece: 'cottage_3' }], ['h4', 32, 43, { piece: 'cottage_1' }], ['h5', 41, 39, { piece: 'cottage_2' }], ['town_stall', 37, 30, { piece: 'stall' }]],
      spots: { 1: [[48, 28], [44, 28]], 2: [[24, 25], [28, 29]], 3: [[32, 22], [34, 28]], 4: [[30, 30], [36, 27], [32, 34]], 5: [[41, 25], [38, 31]], 8: [[42, 42], [26, 41], [20, 28]] },
      things: [['lamp', 28, 24], ['lamp', 37, 24], ['lamp', 28, 33], ['lamp', 37, 33], ['well', 27, 31], ['bench', 36, 33], ['oak', 30, 25], ['stock', 44, 21], ['lamp', 12, 30], ['stock', 50, 24], ['flowers', 29, 21], ['flowers', 35, 21], ['flowers', 30, 32], ['flowers', 35, 32], ['workbench', 46, 28], ['pickup', 26, 26], ['van', 40, 25], ['rover', 45, 24], ['tractor', 21, 41], ['stall', 29, 35, { turn: 1 }], ['sign', 21, 30], ['great_oak', 18, 35], ['scarecrow', 27, 44], ['dry_well', 46, 36], ['gate', 14, 25], ['fence', 12, 25], ['fence', 11, 25], ['fence', 16, 25], ['fence', 17, 25], ['ruin', 50, 35], ['relay', 54, 18], ['workbench', 20, 21]],
      woods: [[-15, -15, 79, 9, 0.45, TREES], [-15, 46, 79, 71, 0.45, TREES], [-15, 10, 8, 45, 0.35, TREES, 1], [58, 10, 79, 45, 0.45, TREES], [0, 0, 63, 55, 0.08, ['wild', 'sedge', 'fern'], 0.3]],
    },
  },
};
