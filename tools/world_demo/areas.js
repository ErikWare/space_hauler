// areas.js — Mira as three bare areas, to walk through and to measure: her home land with today's tile numbers, the road and the town.
// Nothing of it is in the game. The layout: src/game/land_areas.js.
const bare = (w, h, set = []) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (set.find(([, a, b, c, d]) => x >= a && y >= b && x <= c && y <= d) || '.')[0]).join(''));
const TREES = ['oak', 'pine', 'birch', 'bush', 'fern'];
const MIRA_AREAS = {
  lay: 1, home: 'home', areas: {
    // Today's map. The street goes on over the river and past the third homestead to the east.
    home: {
      id: 'home', name: 'Home', world: 'mira', at: [0, 0], w: 150, h: 120, seed: 21, rim: 16, sight: [-12, -14, 155, 126], start: { x: 59, y: 75 },
      rows: bare(150, 120, [['=', 84, 59, 90, 62]]), stairs: [],
      streams: [[1.6, [1, -20], [2.4, 5], [1.6, 20], [1.2, 35], [2.4, 50], [1.2, 60], [2, 80], [1.2, 98], [2, 115], [1, 140]], [1.25, [87, -20], [87.6, 0], [88.6, 6], [87.6, 15], [88.8, 22], [86.8, 30], [86.6, 47], [86.9, 60], [86.4, 65], [87.8, 72], [88.4, 79], [87, 86], [87.3, 95], [85.8, 102], [87.8, 111], [88, 140]]],
      paths: [['dirt', 1.4, [55, 74.5], [56, 71], [56.5, 60.5]], ['dirt', 1.1, [25, 60], [56.5, 60.5], [92, 60.5], [96, 64.5], [166, 64.5]], ['dirt', 0.9, [72.5, 60.5], [71.5, 66], [71.5, 74]], ['dirt', 0.8, [71.5, 73.5], [77, 73.5]], ['dirt', 3.4, [55, 76], [57, 76]]],
      ways: { east: { at: [149, 63, 149, 65], to: 'road', into: 'west', out: [146, 64] } },
      bare: [[62, 44, 90, 65], [91, 62, 149, 66], [54, 58, 61, 62]], kept: [['relic_3', 77, 50]],
      things: [['sign', 58, 62], ['lamp', 60, 62], ['lamp', 83, 62], ['lamp', 92, 63], ['lamp', 147, 62]],
      woods: [[62, 44, 83, 57, 0.2, TREES, 1], [150, -15, 165, 135, 0.5, TREES], [-15, -15, 149, -1, 0.5, TREES], [-15, 120, 149, 135, 0.5, TREES], [-15, 0, -1, 119, 0.5, TREES], [6, 4, 145, 116, 0.06, ['wild', 'sedge', 'fern'], 0.3], [80, 0, 95, 119, 0.4, ['reeds']]],
    },
    // The road to town, through a wood.
    road: {
      id: 'road', name: 'The mill road', world: 'mira', at: [150, 44], w: 112, h: 40, seed: 22, rim: 16, sight: [-12, -12, 116, 46], rows: bare(112, 40), stairs: [],
      streams: [], paths: [['dirt', 1.1, [-16, 20.5], [8, 20.5], [22, 14], [38, 17], [50, 26], [66, 27], [80, 18], [96, 20.5], [128, 20.5]], ['dirt', 0.7, [38, 17], [42, 9], [40, 6]]],
      ways: { west: { at: [0, 19, 0, 21], to: 'home', into: 'east', out: [3, 20] }, east: { at: [111, 19, 111, 21], to: 'town', into: 'west', out: [108, 20] } },
      things: [['lamp', 22, 16], ['lamp', 50, 24], ['lamp', 80, 20], ['bench', 40, 5], ['glyph', 43, 5], ['chest', 71, 34, { find: { kind: 'chest', name: 'Chest' } }], ['ore', 30, 27, { find: { kind: 'node', node: 'ore', name: 'Ore' } }]],
      woods: [[-15, -15, 127, 11, 0.42, TREES, 0.9], [-15, 12, 127, 55, 0.3, TREES, 1.1], [0, 0, 111, 39, 0.1, ['wild', 'sedge', 'fern'], 0.3]],
    },
    // The town round its square, everything under the name it has today.
    town: {
      id: 'town', name: 'Mira Town', world: 'mira', at: [262, 36], w: 64, h: 56, seed: 23, rim: 16, sight: [-12, -12, 70, 62], rows: bare(64, 56), stairs: [],
      streams: [], paths: [['dirt', 1.1, [-16, 28.5], [20, 28.5]], ['stone', 4.2, [27, 28.5], [38, 28.5]], ['stone', 1, [32.5, 28], [32.5, 20]], ['dirt', 0.8, [38, 28.5], [52, 28.5]], ['dirt', 0.8, [32.5, 30], [32.5, 41]], ['dirt', 0.8, [24, 41], [42, 41]], ['dirt', 0.8, [14, 28.5], [14, 23]]],
      ways: { west: { at: [0, 27, 0, 29], to: 'road', into: 'east', out: [3, 28] } },
      kept: [['hall', 32, 19], ['guild', 24, 22], ['cantina', 41, 22], ['h6', 48, 26], ['h1', 14, 21], ['h2', 52, 26], ['h3', 24, 39], ['h4', 32, 43], ['h5', 41, 39], ['town_stall', 37, 30]],
      spots: { 1: [[48, 28], [44, 28]], 2: [[24, 25], [28, 29]], 3: [[32, 22], [34, 28]], 4: [[30, 30], [36, 27], [32, 34]], 5: [[41, 25], [38, 31]], 8: [[42, 42], [26, 41], [20, 28]] },
      things: [['lamp', 28, 24], ['lamp', 37, 24], ['lamp', 28, 33], ['lamp', 37, 33], ['well', 27, 31], ['bench', 36, 33], ['oak', 30, 25], ['stock', 44, 21], ['lamp', 12, 30], ['stock', 50, 24]],
      woods: [[-15, -15, 79, 9, 0.45, TREES], [-15, 46, 79, 71, 0.45, TREES], [-15, 10, 8, 45, 0.35, TREES, 1], [58, 10, 79, 45, 0.45, TREES], [0, 0, 63, 55, 0.08, ['wild', 'sedge', 'fern'], 0.3]],
    },
  },
};
