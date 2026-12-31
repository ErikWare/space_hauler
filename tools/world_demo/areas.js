// areas.js — Mira as bare areas, to walk through and to measure: her home land with today's tile numbers, the road, the town, the falls with
// everything there is to explore, a wild wood to claim and build on, and north of the road wild land without end (src/game/land_wilds.js).
// The page of areas goes straight to a place of PLACES: areas_demo.html?at=vault.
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
      streams: [], paths: [['dirt', 1.1, [-16, 28.5], [20, 28.5]], ['stone', 4.2, [27, 28.5], [38, 28.5]], ['stone', 1, [32.5, 28], [32.5, 20]], ['dirt', 0.8, [38, 28.5], [80, 28.5]], ['dirt', 0.8, [32.5, 30], [32.5, 41]], ['dirt', 0.8, [24, 41], [42, 41]], ['dirt', 0.8, [14, 28.5], [14, 23]]],
      ways: { west: { at: [0, 27, 0, 29], to: 'road', into: 'east', out: [3, 28] }, east: { at: [63, 27, 63, 29], to: 'falls', into: 'west', out: [60, 28] } },
      kept: [['hall', 32, 19, { piece: 'hall' }], ['guild', 24, 22, { piece: 'guild' }], ['cantina', 41, 22, { piece: 'cantina' }], ['h6', 48, 26, { piece: 'forge' }], ['h1', 14, 21, { piece: 'cottage_1' }], ['h2', 52, 26, { piece: 'cottage_2' }], ['h3', 24, 39, { piece: 'cottage_3' }], ['h4', 32, 43, { piece: 'cottage_1' }], ['h5', 41, 39, { piece: 'cottage_2' }], ['town_stall', 37, 30, { piece: 'stall' }]],
      spots: { 1: [[48, 28], [44, 28]], 2: [[24, 25], [28, 29]], 3: [[32, 22], [34, 28]], 4: [[30, 30], [36, 27], [32, 34]], 5: [[41, 25], [38, 31]], 8: [[42, 42], [26, 41], [20, 28]] },
      things: [['lamp', 28, 24], ['lamp', 37, 24], ['lamp', 28, 33], ['lamp', 37, 33], ['well', 27, 31], ['bench', 36, 33], ['oak', 30, 25], ['stock', 44, 21], ['lamp', 12, 30], ['stock', 50, 24], ['flowers', 29, 21], ['flowers', 35, 21], ['flowers', 30, 32], ['flowers', 35, 32], ['workbench', 46, 28], ['pickup', 26, 26], ['van', 40, 25], ['rover', 45, 24], ['tractor', 21, 41], ['stall', 29, 35, { turn: 1 }], ['sign', 21, 30], ['great_oak', 18, 35], ['scarecrow', 27, 44], ['dry_well', 46, 36], ['gate', 14, 25], ['fence', 12, 25], ['fence', 11, 25], ['fence', 16, 25], ['fence', 17, 25], ['ruin', 50, 35], ['relay', 54, 18], ['workbench', 20, 21]],
      woods: [[-15, -15, 79, 9, 0.45, TREES], [-15, 46, 79, 71, 0.45, TREES], [-15, 10, 8, 45, 0.35, TREES, 1], [58, 10, 79, 45, 0.45, TREES], [0, 0, 63, 55, 0.08, ['wild', 'sedge', 'fern'], 0.3]],
    },
    // The patch's bluff and falls (patch.js) as a place to explore: the digging behind the water and today's four doors under the cliff,
    // a landmark and an outlook on top, and three chests off every path: at a camp, by the pool, in the thicket past the wreck.
    falls: {
      id: 'falls', name: 'The falls', about: 'Old ways lead under the hill.', world: 'mira', at: [326, 33], seed: 5, w: 40, h: 40, top: 1.7, rim: 16, sight: [-12, -16, 44, 43], outlook: [16.5, 7, 1.9, 0.72, 300],
      rows: MIRA_PATCH.rows.map(q => q.replace(/f/g, '.')), stairs: MIRA_PATCH.stairs, peaks: MIRA_PATCH.peaks, falls: MIRA_PATCH.falls, streams: MIRA_PATCH.streams, start: { x: 4, y: 31 },
      paths: [
        ['dirt', 0.8, [-16, 31.5], [6, 31.5], [12, 30], [13.4, 26], [15.4, 22.6], [18.4, 21.7], [20.5, 21]], ['stone', 1, [20.5, 21], [20.5, 9]], ['stone', 0.7, [20.5, 6], [20.5, 3.4]], ['dirt', 0.6, [20.5, 4], [25.5, 4.4]], ['dirt', 0.55, [20, 4], [17.4, 5.6]],
        ['dirt', 0.6, [13.4, 23.6], [11.4, 21.6], [9.4, 19], [8.7, 16.4], [9.8, 13], [11, 10.6]], ['dirt', 0.7, [20.5, 12.6], [27, 11], [31, 8.4], [36.5, 9]], ['dirt', 0.6, [27, 11], [31.5, 14.6]], ['dirt', 0.6, [12, 30], [17, 33.4], [24, 33]],
      ],
      ways: { west: { at: [0, 30, 0, 32], to: 'town', into: 'east', out: [3, 31] }, digging: { at: [10, 9, 11, 9], to: 'digging', into: 'out', out: [10, 10] } },
      clear: [[29, 14, 36, 19], [22, 33, 29, 38], [30, 7, 38, 10]],
      kept: [['door_cave1', 30, 6], ['door_cave2', 36, 7], ['door_ruin1', 31, 13], ['door_wreck1', 25, 32], ['lm_mira_ring', 26, 3], ['relic_4', 17, 5], ['relic_6', 37, 19]],
      things: [
        ['lamp', 17, 4], ['bush', 23, 3], ['bench', 16, 7, { turn: 1 }], ['lamp', 22, 11], ['sign', 18, 22], ['parapet', 18, 20, { turn: 1, kind: 0 }], ['parapet', 22, 20, { turn: 1, kind: 1 }], ['lamp', 22, 22], ['mouth', 10, 9], ['boulder', 13, 12, { kind: 0 }], ['lamp', 28, 8],
        ['camp', 7, 15], ['chest', 6, 17, { turn: 1, find: { kind: 'chest', name: 'Chest' } }], ['chest', 17, 10, { find: { kind: 'chest', name: 'Chest' } }], ['chest', 36, 36, { find: { kind: 'chest', name: 'Chest' } }], ['stump', 10, 17], ['stump', 34, 36],
        ['bush', 11, 14, { kind: 1, find: { kind: 'node', node: 'berry', name: 'Berry bush' } }], ['boulder', 9, 11, { kind: 2, find: { kind: 'node', node: 'rock', name: 'Rock' } }], ['boulder', 28, 35, { kind: 1, find: { kind: 'node', node: 'rock', name: 'Rock' } }],
      ],
      woods: [
        [-15, -15, 55, 0, 0.42, ['pine', 'pine', 'pine', 'bush', 'oak']], [-15, 1, -1, 23, 0.42, ['pine', 'pine', 'bush']], [-15, 24, -1, 55, 0.5, ['pine', 'oak', 'oak', 'bush'], 1], [40, 1, 55, 55, 0.5, ['pine', 'oak', 'oak', 'birch', 'bush'], 0.4], [0, 41, 39, 55, 0.45, ['oak', 'pine', 'bush']],
        [0, 1, 11, 7, 0.4, ['pine', 'oak', 'bush', 'fern'], 0.5], [28, 1, 39, 4, 0.5, ['pine', 'oak', 'bush'], 1], [3, 10, 8, 13, 0.5, ['oak', 'pine', 'birch', 'fern'], 0.7], [3, 14, 5, 19, 0.6, ['oak', 'pine', 'birch', 'fern'], 0.5], [3, 20, 9, 23, 0.34, ['oak', 'birch', 'bush', 'fern'], 0.7], [6, 13, 12, 19, 0.36, ['wild', 'sedge', 'fern', 'wild'], 0.2],
        [24, 15, 39, 19, 0.3, ['oak', 'birch', 'pine', 'bush', 'fern'], 1], [1, 24, 11, 28, 0.3, ['oak', 'pine', 'birch', 'bush'], 1], [30, 25, 39, 39, 0.34, ['oak', 'pine', 'bush', 'fern'], 1], [2, 34, 22, 39, 0.3, ['oak', 'pine', 'birch', 'bush'], 1], [16, 24, 30, 30, 0.1, ['bush', 'boulder', 'birch'], 1],
        [0, 10, 55, 24, 0.5, ['reeds']], [11, 9, 17, 18, 0.34, ['fern', 'sedge', 'wild'], 0.1], [0, 5, 39, 39, 0.13, ['wild', 'sedge', 'fern', 'sedge'], 0.3],
      ],
    },
    // The cave behind the falls, made by hand. Its rule: mushrooms wake where somebody walks and stay awake, so it gets lighter the more of it is seen.
    digging: {
      ...MIRA_CAVE, id: 'digging', ikind: 'cave', name: 'The old digging', about: 'Something glows further in.', fleeting: 1, at: [0, 0], woods: [], things: MIRA_CAVE.things.filter(([piece]) => piece !== 'glyph'), kept: [['relic_5', 21, 4]],
      ways: { out: { at: [7, 23, 8, 23], to: 'falls', into: 'digging', out: [7, 21] } },
      rule: {
        near: 3.2, caps: [[8, 19], [9, 17], [6, 15], [8, 12], [10, 11], [12, 12], [13, 16], [15, 15], [19, 12], [20, 16], [16, 12], [23, 15], [18, 11], [16, 10], [18, 8], [19, 6], [16, 6], [20, 3], [17, 4], [21, 6]],
        tick({ R, x, y, stand, mem }) { R.caps.forEach(([a, b], i) => { if (Math.hypot(a + 0.5 - x, b + 0.5 - y) < R.near) mem[i] = 1; stand[i] = [mem[i] ? 'glowcap_lit' : 'glowcap', a, b, { kind: i % 2 }]; }); },
      },
    },
  },
};
// Where the page can go at once, and what has to be so there: jobs: 'core' the core is looked for, 'done' the job board is finished, a number: the hour.
const PLACES = {
  falls: ['The falls', 'falls', 4, 31], outlook: ['The outlook', 'falls', 18, 6], digging: ['The digging', 'falls', 10, 12], cave: ['A cave', 'falls', 30, 9], ruin: ['The old hall', 'falls', 30, 15], freighter: ['The freighter', 'falls', 25, 34, 'core'], vault: ['The vault', 'falls', 36, 10, 'done'],
  house: ['Your house', 'home', 71, 76], barn: ['The barn', 'home', 76, 75], town: ['The town', 'town', 32, 26], cantina: ['Evening', 'town', 41, 26, 19],
};
