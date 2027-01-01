// mira_land.js: Mira as she is walked: seven areas made by hand, joined at their edges, and wild land without end behind them. Data only.
// What the fields mean: the heads of game/land_areas.js and game/land_rig.js. The next world is a file like this one with its own row in LANDS.
//
//   The journey: home with pad and farm (today's map, today's tile numbers) · the bridge · the orchard road · the town under its bluff, 45 to 60 s
//   from the pad · from there the falls with the old digging, the long lake and the oak wood, each joined to its neighbours, so no way ends blind.
//   North of home lies a wood one can buy and build on, and behind it the wilds.
//   The first of an area's ways is the one a walk by the map takes where two are as good: so the road leads to town, and the falls are the way round.
//   shots: what must be seen on the way (tools/world_demo/check_shots.js): [area, x, y of the hero, a thing there, what it is to the player]
const LANDS = {};
{
  const TREES = ['oak', 'pine', 'birch', 'bush', 'fern'], PINES = ['pine', 'pine', 'pine', 'bush', 'oak'], LOW = ['wild', 'sedge', 'fern'], FRUIT = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Berry bush' } };
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }];
  const around = (w, h, thick, trees = TREES, room = 1.1) => [[-15, -15, w + 14, -1], [-15, h, w + 14, h + 14], [-15, 0, -1, h - 1], [w, 0, w + 14, h - 1]].map(r => [...r, thick, trees, room]);   // the woods past the edges
  LANDS.mira = {
    lay: 1, home: 'home', wilds: { seed: 4711, at: [35, -40], from: { area: 'north', way: 'north', x: 34 }, shut: [[1, 0, 3, 0]] },
    shots: {
      square: [['home', 59, 75, 'farmhouse', 'your house'], ['home', 85, 61, 'parapet', 'the bridge'], ['town', 36, 41, 'well', 'the well'], ['town', 27, 30, 'fall', 'the fall'], ['town', 28, 26, 'hall', 'the Town Hall']],
      find: [['home', 57, 76, 'ship', 'your ship'], ['home', 54, 82, 'camp', 'an old camp'], ['home', 55, 86, 'f_home_58_87', 'the chest there'], ['home', 56, 88, 's_58_90', 'an escape pod'], ['home', 66, 95, 'door_cave1', 'a cave']],
    },
    pastimes: {   // one thing more to do at each landmark: game/land_marks.js
      lm_mira_windmill: { do: 'climb', ask: 'Climb up to the gallery', verb: 'climb', hint: 'Tap to come down', done: 'The town, the brook, your own field behind the trees: all of it at once.', gives: { grain: 3 }, view: [0.62, 60], way: [[4, -8], [66, -100, 0], [96, -92]] },
      lm_mira_relay: { do: 'light', ask: 'Wake it up, lamp by lamp', verb: 'light', hint: 'Tap the rings, from the box to the beacon', done: 'The beacon burns red over the whole valley until morning.', gives: { credits: 60 }, voice: 'star', col: ['#7dffb0', '#ffd98a', '#ffd98a', '#ffb070', '#ff5a48'], lamps: [[42, -24, 0.8], [42, -120, 0.9], [-10, -196, 1.1], [50, -240, 1], [50, -278, 2]] },
      lm_mira_ring: { do: 'pass', ask: 'Step through the ring', verb: 'step through', hint: '', done: 'One after another the old stones hum, and are still again.', gives: { crystal: 2 }, voice: 'stone', gate: [32, 10], to: [32, 8], wind: [30, -90], col: ['#8ff0d8', '#ffd0e0', '#c8f0a0'], lamps: [[45, 5], [0, -30], [-38, -70], [-60, -110], [-60, -150], [-42, -185], [-16, -205], [18, -210], [50, -195], [106, -110], [110, -55], [98, -10]] },
      lm_mira_oak: { do: 'swing', ask: 'Get on the swing', verb: 'swing', hint: 'Tap to push off · tap far away to get down', done: 'High enough to see over the ferns. An acorn cup falls out of the branches.', gives: { berry: 6 }, n: 3, piece: 'great_oak' },
    },
    areas: {
      // Today's map. The old village's ground is Mara's meadow now; the street goes on over the bridge.
      home: {
        name: 'Home', pave: [1, 2], at: [0, 0], w: 150, h: 120, seed: 21, rim: 16, sight: [-12, -14, 155, 126], start: { x: 59, y: 75 },
        rects: [['^', 62, 89, 70, 91], ['=', 84, 58, 90, 61]], stairs: [],
        streams: [[1.6, [1, -20], [2.4, 5], [1.6, 20], [1.2, 35], [2.4, 50], [1.2, 60], [2, 80], [1.2, 98], [2, 115], [1, 140]], [1.25, [87, -20], [87.6, 0], [88.6, 6], [87.6, 15], [88.8, 22], [86.8, 30], [86.6, 47], [86.9, 60], [86.4, 65], [87.8, 72], [88.4, 79], [87, 86], [87.3, 95], [85.8, 102], [87.8, 111], [88, 140]], [1.7, [44.5, 78.5], [46.8, 79.6], [47.4, 82]]],
        paths: [
          ['dirt', 3.4, [55, 76], [57, 76]], ['dirt', 0.95, [57.5, 74], [59, 72], [59.2, 63], [60.5, 60]], ['dirt', 1.1, [25, 60], [46, 60.6], [60.5, 60], [74, 59.4], [92, 59.6], [97, 64.5], [166, 64.5]],
          ['dirt', 0.8, [65.8, 60], [65.8, 67]], ['dirt', 0.8, [71.5, 60], [71.5, 74]], ['dirt', 0.8, [71.5, 73.5], [77, 73]], ['dirt', 1, [60.5, 60], [57.4, 50], [56.6, 38], [58, 18], [57.5, -16]],
          ['dirt', 0.9, [91.5, 60], [93.4, 49], [100.6, 38], [109, 22], [112.5, 8], [112.5, -16]], ['dirt', 0.8, [55.6, 78], [54, 82], [55, 86.6], [56, 91], [58, 93.8], [62, 95.2], [68, 95]],
        ],
        ways: { east: { at: [149, 63, 149, 65], to: 'road', into: 'west', out: [146, 64] }, north: { at: [56, 0, 58, 0], to: 'north', into: 'south', out: [57, 3] }, falls: { at: [111, 0, 113, 0], to: 'falls', into: 'south', out: [112, 3] } },
        bare: [[62, 44, 90, 65], [91, 62, 149, 66], [54, 58, 61, 62], [55, 0, 60, 57], [48, 61, 60, 67], [55, 68, 59, 72], [41, 75, 51, 83], [48, 76, 60, 96], [61, 88, 71, 96], [91, 48, 97, 60], [98, 34, 104, 42], [107, 0, 115, 24], [91, 60, 93, 61], [109, 67, 111, 69], [146, 67, 149, 68], [60, 22, 62, 30], [97, 46, 98, 48]],
        kept: [['farmhouse', 57, 70, { turn: 1 }], ['relic_0', 60, 8], ['relic_3', 78, 47], ['s_58_90', 58, 90], ['e25', 74, 74], ['door_cave1', 65, 92], ['h1', 70, 57, { piece: 'cottage_2' }], ['h3', 50, 78, { piece: 'cottage_1', turn: 1 }]],
        things: [
          ['bench', 58, 67, { turn: 1, find: { kind: 'thing', act: 'sit', name: 'The bench by your door', does: 'sit', text: 'The boards creak in a friendly way.' } }], ['flowers', 58, 72], ['lamp', 61, 62], sign(61, 58, '← Your pad and farm   ↑ North Wood   Mira Town →'), ['stock', 49, 74, { kind: 1 }], ['lamp', 52, 76], ['stock', 51, 80, { kind: 1 }],
          ['lamp', 74, 58], ['fence', 66, 57], ['fence', 66, 56], ['fence', 66, 55], ['fence', 66, 54], ['fence', 67, 54], ['fence', 73, 57], ['fence', 73, 56], ['fence', 73, 55], ['fence', 73, 54], ['flowers', 67, 57], ['flowers', 72, 57], ['hay', 72, 55], ['bench', 77, 57], ['well', 76, 54],
          ['parapet', 85, 57], ['parapet', 85, 62], ['lamp', 83, 57], ['lamp', 92, 58], ['lamp', 100, 63], ['lamp', 112, 66], ['lamp', 124, 63], ['lamp', 136, 66], ['lamp', 147, 62],
          ['camp', 57, 85], ['stump', 59, 84], chest(58, 87), ['stock', 60, 86, { kind: 2 }], ['lamp', 63, 93], ['bench', 47, 76],
          ['jump_gate', 56, 63, { find: { kind: 'gate', id: 'jump_gate', name: 'Jump gate', about: 'Older than the town, and cold for longer than anyone remembers.' } }],   // last: the dice of a thing hang on its place in the list
          ['sign', 64, 66, { find: { kind: 'sign', id: 'field_sign', field: 1, name: 'Your land' } }],
        ],
        spots: { 6: [[58, 77], [56, 79], [59, 73]] },
        clear: [[48, 61, 58, 66], [54, 72, 61, 79], [56, 92, 68, 97], [53, 80, 60, 91]],
        woods: [[62, 44, 83, 52, 0.12, ['oak', 'birch', 'birch', 'bush'], 1.4], [62, 44, 90, 66, 0.3, ['wild', 'wild', 'sedge', 'fern'], 0.2], [40, 74, 52, 95, 0.22, ['oak', 'birch', 'bush', 'pine', 'fern'], 0.9], [61, 89, 71, 91, 0.4, ['bush', 'pine', 'fern'], 0.3], [92, 1, 111, 40, 0.1, TREES, 1.1], ...around(150, 120, 0.5), [6, 4, 145, 116, 0.06, LOW, 0.3], [40, 74, 95, 119, 0.4, ['reeds']], [80, 0, 95, 73, 0.4, ['reeds']], [38, 40, 55, 57, 0.08, ['birch', 'oak', 'bush', 'boulder'], 1.4]],   // a new row goes last: the dice of a row hang on its place in the list
      },
      // A wild wood beside home, with a hill at its back and a stream along its side: whoever has its deed can clear it, power it and build.
      north: {
        name: 'North Wood', about: 'Wild land. A sign stands by the path.', at: [35, -40], w: 44, h: 40, seed: 31, rim: 16, sight: [-10, -10, 54, 50], top: 1.2, crops: ['carrot', 'grain', 'tomato'],
        rects: [['^', 0, 0, 23, 11], ['^', 24, 0, 29, 7]], stairs: [[12, 8, 14, 11]], streams: [[1.4, [40.4, -20], [40.2, 0], [41, 9], [40.3, 18], [40.4, 27], [41.4, 36], [40.8, 60]]],
        paths: [['dirt', 1, [22.5, 56], [22.5, 39], [21.6, 31], [22.4, 24], [18, 17.5], [13.5, 13.5]], ['dirt', 0.9, [22.4, 24], [30, 19], [34.5, 9], [34.5, -16]]],
        ways: { south: { at: [21, 39, 23, 39], to: 'home', into: 'north', out: [22, 36] }, north: { at: [33, 0, 35, 0], to: 'wild_0_0', into: 'south', out: [34, 3] } },
        sites: [{ piece: 'windmill', name: 'Hill', at: [7, 7] }, { piece: 'mill', name: 'Stream', at: [37, 22] }, { piece: 'sun_house', name: 'Rock shelf', at: [29, 12] }],
        things: [['sign', 25, 33, { find: { kind: 'sign', deed: 1, name: 'North Wood' } }]], clear: [[24, 31, 30, 38]],
        woods: [[2, 13, 37, 37, 0.115, ['oak', 'pine', 'birch'], 1.2, 1], [1, 1, 28, 9, 0.12, ['pine', 'oak'], 0.8, 1], [24, 9, 37, 18, 0.26, ['boulder'], 0.8, 1], [1, 13, 37, 37, 0.018, ['boulder'], 1, 1], [27, 22, 36, 34, 0.09, ['boulder'], 1, 1], [1, 1, 27, 9, 0.03, ['boulder'], 0.8, 1], [0, 0, 43, 39, 0.10, LOW, 0.3], [36, -10, 44, 50, 0.4, ['reeds']], ...around(44, 40, 0.5)],
      },
      // Up through Lina's orchard, over the brook and round the tarn, between home and town.
      road: {
        name: 'The orchard road', pave: [0], at: [150, 1], w: 64, h: 72, seed: 22, rim: 16, sight: [-12, -12, 74, 82], top: 1.4,
        rects: [['^', 0, 0, 12, 27], ['^', 13, 0, 17, 18], ['^', 0, 28, 7, 38], ['=', 54, 43, 57, 48]], stairs: [],
        streams: [[1.1, [-20, 41], [6, 45.5], [18, 42.6], [30, 45], [44, 44.6], [57, 45.8], [62, 51], [64, 64], [68, 92]], [3.8, [28.6, 23.6], [40, 21.4], [50, 23], [60, 21.4], [84, 23]]],
        paths: [['dirt', 1.1, [-16, 62.5], [8, 62.5], [20, 59.6], [34, 56.4], [48, 53], [55.8, 48], [55.8, 43], [51, 37.4], [39, 34.6], [26, 34], [18, 29.4], [17.6, 23], [20.6, 14], [24.5, 8], [24.5, -16]], ['dirt', 0.8, [54.6, 41], [60, 42.2], [80, 42.5]], ['dirt', 0.7, [27, 57.8], [22.5, 49]], ['dirt', 0.7, [34.5, 34.4], [34.5, 32]]],
        ways: { west: { at: [0, 61, 0, 63], to: 'home', into: 'east', out: [3, 62] }, north: { at: [23, 0, 25, 0], to: 'town', into: 'south', out: [24, 3] }, east: { at: [63, 41, 63, 43], to: 'wood', into: 'west', out: [60, 42] } },
        wayside: [[34, 30, 0]], clear: [[30, 27, 38, 33], [14, 47, 24, 57]], lot: 5,
        kept: [['h4', 21, 48, { piece: 'cottage_3', turn: 1 }]], spots: { 7: [[23, 52], [17, 54], [24, 48]] },
        things: [
          ['lamp', 6, 60], ['lamp', 19, 62], ['lamp', 24, 46], ['lamp', 36, 58], ['lamp', 53, 50], ['lamp', 49, 34], ['lamp', 28, 36], ['lamp', 15, 25], ['lamp', 27, 9], sign(58, 39, '↖ Mira Town   ↙ Home   Oak wood →'), ['bench', 21, 26, { turn: 1 }], ['flowers', 22, 46], ['stock', 19, 45, { kind: 2 }], ['flowers', 26, 32],
          ['parapet', 53, 47, { turn: 1 }], ['parapet', 58, 47, { turn: 1 }], ...[[14, 51], [16, 51], [18, 51], [14, 53], [16, 53], [18, 53], [14, 55], [16, 55]].map(([x, y]) => ['bramble', x, y, FRUIT]), chest(58, 13), ['stump', 57, 15], node('ore', 14, 21, 'ore', 'Ore'), node('ore', 19, 12, 'ore', 'Ore', 1),
        ],
        woods: [[-15, -15, 78, -1, 0.5, TREES], ...around(64, 72, 0.5).slice(1), [0, 0, 17, 37, 0.4, PINES, 0.8], [27, 1, 63, 16, 0.2, ['birch', 'oak', 'birch', 'bush'], 1.2], [38, 50, 63, 71, 0.24, TREES, 1.1], [1, 64, 40, 71, 0.3, TREES, 1.1], [9, 32, 48, 41, 0.12, ['birch', 'bush', 'oak'], 1.4], [0, 46, 12, 58, 0.2, TREES, 1.1], [0, 0, 63, 71, 0.11, LOW, 0.3], [0, 14, 63, 71, 0.4, ['reeds']]],
      },
      // The market town under the bluff: over the brook, up the street to the well; stairs climb beside the fall, and the Town Hall closes the view.
      town: {
        name: 'Mira Town', pave: [0], at: [132, -57], w: 58, h: 58, seed: 23, rim: 16, sight: [-12, -16, 68, 68], top: 1.7, outlook: [34.5, 18.5, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 57, 8], ['^', 0, 9, 44, 13], ['^', 0, 14, 37, 19], ['^', 0, 20, 31, 25], ['^', 0, 26, 13, 31], ['^', 0, 32, 8, 38], ['^', 0, 39, 4, 43], ['=', 38, 44, 40, 48]], stairs: [[28, 22, 30, 25]],
        peaks: [[5, -4.5, 3.2, 6], [12, -6, 3.7, 5.5], [20, -5, 3, 5.5], [28, -6, 4.2, 6.5], [37, -4.5, 3, 6], [46, -6, 3.6, 7], [55, -5, 3, 6], [-5, 5, 3.2, 6], [-6, 14, 3.6, 6], [-5, 24, 2.8, 5], [-5, 34, 2.4, 5], [-8, -8, 6.5, 10], [2, -12, 6, 9], [18, -12, 6.5, 10], [34, -12, 7, 10], [52, -12, 6, 9], [-12, 9, 6, 9], [-12, 22, 5, 8]],
        falls: [[18, 20, 26, 0, 1.7], [18.2, 19.8, -1.2, 1.7, 4]],
        streams: [[1, [19, -7], [19.4, 10], [19, 26.4]], [2, [19, 27.6], [19, 28.2]], [1.15, [18.6, 28], [17, 33], [18.4, 39], [24, 44], [32, 46], [44, 46], [50, 51], [54, 60], [55, 80]]],
        paths: [
          ['dirt', 1.1, [42.5, 74], [42.5, 55], [39.5, 50], [39.5, 48]], ['stone', 1.15, [39.5, 49], [39.5, 43], [36.4, 39.4], [33.4, 36]], ['stone', 3.7, [30, 32], [33, 30.6]], ['stone', 1, [29.5, 29], [29.5, 21.4]], ['stone', 0.9, [29.5, 21], [27, 21.2], [26.8, 24.8], [23.5, 24.9]], ['stone', 0.6, [29.4, 20.6], [30, 19.4], [32.4, 18]], ['dirt', 0.55, [32.4, 18.4], [34.6, 18.4]],
          ['dirt', 0.9, [39.5, 51], [30, 51.6], [15, 48.5], [-16, 48.5]], ['dirt', 0.9, [36, 31.4], [45, 33.6], [54, 39.5], [74, 39.5]], ['dirt', 0.6, [20.6, 31], [24, 32.4], [27, 33]],
        ],
        ways: { south: { at: [41, 57, 43, 57], to: 'road', into: 'north', out: [42, 54] }, west: { at: [0, 47, 0, 49], to: 'falls', into: 'east', out: [3, 48] }, east: { at: [57, 38, 57, 40], to: 'lake', into: 'west', out: [54, 39] } },
        kept: [
          ['hall', 23, 23], ['lm_mira_windmill', 32, 16], ['guild', 26, 33, { turn: 1 }], ['cantina', 35, 26], ['h6', 41, 37], ['h2', 31, 41, { piece: 'cottage_3', turn: 1 }], ['h5', 35, 54, { piece: 'cottage_1', turn: 1 }], ['town_stall', 39, 30],
          ['town_lamps', 43, 51], ['town_lamps_1', 37, 42], ['town_lamps_2', 35, 37], ['town_lamps_3', 27, 28], ['town_lamps_4', 36, 34],
        ],
        spots: { 1: [[41, 37], [38, 38]], 2: [[28, 34], [30, 33]], 3: [[24, 25], [29, 30]], 4: [[31, 32], [34, 30], [28, 29], [37, 40]], 5: [[33, 41], [35, 28], [30, 36]], 8: [[41, 50], [36, 49], [38, 54]] },
        things: [
          ['parapet', 37, 48, { turn: 1 }], ['parapet', 41, 48, { turn: 1 }], ['lamp', 40, 56], ['lamp', 42, 49], ['lamp', 45, 31], ['lamp', 53, 37], ['lamp', 33, 27], ['lamp', 28, 35], ['lamp', 31, 20], sign(45, 54, '↑ Mira Town   ↙ Home', 'Town sign'),
          ['well', 30, 35, { find: { kind: 'well', name: 'Plaza Well' } }], ['oak', 38, 27, { kind: 0 }], ['bench', 36, 29], ['bench', 34, 17], ['flowers', 21, 25], ['flowers', 26, 20], ['stock', 24, 34, { kind: 1 }], ['stock', 37, 25, { kind: 2 }], ['workbench', 44, 38], ['stock', 43, 36, { kind: 0 }],
          ['van', 44, 41], ['pickup', 46, 36], ['flowers', 32, 43], ['hay', 50, 34], ['hay', 51, 35], ['stock', 34, 57, { kind: 0 }], ['bush', 23, 30], sign(37, 36, 'Guild ←   Town Hall ↑   Cantina →   ↘ Long Lake'),
        ],
        clear: [[28, 28, 36, 35], [36, 28, 41, 32], [18, 27, 23, 31]],
        woods: [
          ...around(58, 58, 0.45).slice(1), [-15, -15, 72, 0, 0.42, PINES], [0, 1, 16, 23, 0.36, PINES, 0.6], [34, 1, 56, 8, 0.4, PINES, 0.8], [38, 9, 44, 13, 0.3, ['pine', 'oak'], 0.8], [22, 1, 33, 9, 0.24, ['pine', 'birch', 'bush'], 0.8], [0, 24, 12, 43, 0.34, PINES, 0.6],
          [46, 10, 57, 30, 0.24, ['oak', 'birch', 'birch', 'bush'], 1.3], [45, 42, 57, 57, 0.24, TREES, 1.1], [2, 51, 33, 57, 0.24, TREES, 1.2], [6, 40, 28, 47, 0.12, ['birch', 'bush'], 1.2], [0, 9, 57, 57, 0.12, LOW, 0.3], [0, 26, 57, 57, 0.4, ['reeds']],
        ],
      },
      // The brook's other side: the high falls, the old digging behind them, the relay on the bluff and three chests off every path.
      falls: {
        name: 'The high falls', about: 'Something hollow roars behind the water.', at: [92, -40], w: 40, h: 40, seed: 5, rim: 16, sight: [-12, -16, 44, 43], top: 1.7, outlook: [16.5, 7, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 39, 5], ['^', 0, 6, 18, 8], ['^', 0, 9, 8, 9], ['^', 0, 10, 7, 10], ['^', 0, 11, 5, 12], ['^', 0, 13, 4, 15], ['^', 0, 16, 3, 18], ['^', 0, 19, 2, 20], ['^', 0, 21, 1, 22], ['^', 0, 23, 0, 24], ['=', 19, 16, 21, 20]], stairs: [[19, 5, 21, 8]],
        peaks: [[5, -4.5, 3.2, 6], [10.5, -6, 3.7, 5.5], [18.5, -5, 3, 5.5], [25, -6, 4.2, 6.5], [33, -4.5, 3, 6], [41, -6, 3.6, 7], [-5, 5, 3.2, 6], [-6, 13, 3.6, 6], [-5, 20, 2.6, 5], [-8, -8, 6.5, 10], [0, -12, 6, 9], [15, -12, 6.5, 10], [30, -12, 7, 10], [46, -12, 6, 9], [-12, 9, 6, 9], [-12, 20, 5, 8]],
        falls: [[13, 15, 9, 0, 1.7], [13.2, 14.8, -1.2, 1.7, 4]],
        streams: [[1, [14, -7], [14, 9.4]], [1.9, [14, 10.5], [14, 10.9]], [1.15, [13.6, 11], [12.8, 14], [13.8, 16.6], [16.5, 17.9], [20.5, 18.4], [27, 19.2], [33, 21.6], [41, 22.4], [57, 21]]],
        paths: [
          ['dirt', 0.9, [20.5, 56], [20.5, 36], [18.6, 30], [20.5, 23.4], [20.5, 21]], ['dirt', 0.9, [19.4, 27], [28, 29], [56, 31.5]], ['stone', 1, [20.5, 21], [20.5, 9]], ['stone', 0.7, [20.5, 6], [20.5, 3.4]], ['dirt', 0.6, [20.5, 4], [25.5, 4.8]], ['dirt', 0.55, [20, 4], [17.4, 5.6]],
          ['dirt', 0.7, [19, 24.4], [13.4, 23.6], [11.4, 21.6], [9.4, 19], [8.7, 16.4], [9.8, 13], [11, 10.6]], ['dirt', 0.7, [20.5, 12.6], [27, 11], [33, 12]],
        ],
        ways: { south: { at: [19, 39, 21, 39], to: 'home', into: 'falls', out: [20, 36] }, east: { at: [39, 30, 39, 32], to: 'town', into: 'west', out: [36, 31] }, digging: { at: [10, 9, 11, 9], to: 'digging', into: 'out', out: [10, 10] } },
        clear: [[30, 9, 36, 15]], kept: [['lm_mira_relay', 26, 3], ['relic_4', 17, 5]],
        things: [
          ['lamp', 17, 4], ['bush', 23, 3], ['bench', 16, 7, { turn: 1 }], ['lamp', 22, 11], sign(22, 23, '↑ The falls   Mira Town ↘   ↙ Home'), ['parapet', 18, 20, { turn: 1, kind: 0 }], ['parapet', 22, 20, { turn: 1, kind: 1 }], ['lamp', 22, 21], ['mouth', 10, 9], ['boulder', 13, 12, { kind: 0 }],
          ['camp', 7, 15], chest(6, 17, 1), chest(17, 10), chest(36, 36), ['stump', 10, 17], ['stump', 34, 36], ['bench', 33, 10],
          ['bush', 11, 14, FRUIT], node('boulder', 9, 11, 'rock', 'Rock', 2), node('boulder', 28, 35, 'rock', 'Rock', 1), node('ore', 35, 8, 'ore', 'Ore'), node('ore', 37, 9, 'ore', 'Ore', 1), node('crystals', 36, 12, 'crystal', 'Crystal'),
        ],
        woods: [
          [-15, -15, 55, 0, 0.42, PINES], [-15, 1, -1, 23, 0.42, ['pine', 'pine', 'bush']], [-15, 24, -1, 55, 0.5, ['pine', 'oak', 'oak', 'bush'], 1], [40, 1, 55, 55, 0.5, ['pine', 'oak', 'oak', 'birch', 'bush'], 0.4], [0, 40, 39, 55, 0.45, ['oak', 'pine', 'bush']],
          [0, 1, 11, 7, 0.4, ['pine', 'oak', 'bush', 'fern'], 0.5], [28, 1, 39, 4, 0.5, ['pine', 'oak', 'bush'], 1], [3, 10, 8, 13, 0.5, ['oak', 'pine', 'birch', 'fern'], 0.7], [3, 14, 5, 19, 0.6, ['oak', 'pine', 'birch', 'fern'], 0.5], [3, 20, 9, 23, 0.34, ['oak', 'birch', 'bush', 'fern'], 0.7], [6, 13, 12, 19, 0.36, ['wild', 'sedge', 'fern', 'wild'], 0.2],
          [24, 14, 39, 19, 0.3, ['oak', 'birch', 'pine', 'bush', 'fern'], 1], [1, 24, 15, 38, 0.3, ['oak', 'pine', 'birch', 'bush'], 1], [24, 33, 39, 39, 0.34, ['oak', 'pine', 'bush', 'fern'], 1], [24, 23, 39, 28, 0.16, ['bush', 'boulder', 'birch'], 1],
          [0, 10, 55, 24, 0.5, ['reeds']], [11, 9, 17, 18, 0.34, ['fern', 'sedge', 'wild'], 0.1], [0, 5, 39, 39, 0.13, ['wild', 'sedge', 'fern', 'sedge'], 0.3],
        ],
      },
      // The cave behind the falls. Its rule: mushrooms wake where somebody walks and stay awake, so it gets lighter the more of it is seen.
      digging: {
        name: 'The old digging', about: 'Something glows further in.', ikind: 'cave', earth: 'mira_cave', cave: 1, fleeting: 1, at: [0, 0], top: 0, seed: 9, w: 28, h: 25, rim: 4, sight: [1, 1, 27, 25], stairs: [], paths: [], start: { x: 7.5, y: 21 },
        rows: [
          '############################', '############################', '################......######', '###############........#####', '##############.........#####', '##############..........####', '###############........#####', '################......######', '#################...########', '#################..#########',
          '################...#########', '#######....####....#########', '######...........==...######', '#####............==....#####', '#####............==.....####', '######...........==.....####', '#######................#####', '########...#####....########', '########..##################', '######.....#################',
          '#####.......################', '#####.......################', '######.....#################', '#######..###################', '############################',
        ],
        streams: [[1, [25, 13], [19, 14.4], [12, 13.6], [3, 14.6]]], kept: [['relic_5', 21, 4]], woods: [],
        things: [
          ['sill', 7, 23], ['torch', 5, 20], ['stock', 10, 20, { kind: 1 }], ['fang', 10, 21, { kind: 0 }], node('ore', 6, 19, 'ore', 'Ore'), ['fang', 7, 12, { kind: 1 }], ['fang', 22, 16, { kind: 0 }], ['fang', 12, 16, { kind: 1 }], node('ore', 8, 11, 'ore', 'Ore'), node('ore', 21, 12, 'ore', 'Ore', 1),
          node('crystals', 7, 16, 'crystal', 'Crystal'), node('crystals', 23, 14, 'crystal', 'Crystal', 1), ['torch', 15, 11], node('ore', 17, 9, 'ore', 'Ore'), node('ore', 18, 9, 'ore', 'Ore', 1), chest(18, 3), node('crystals', 16, 3, 'crystal', 'Crystal', 1), node('crystals', 15, 5, 'crystal', 'Crystal'), ['fang', 22, 6, { kind: 1 }],
        ],
        ways: { out: { at: [7, 23, 8, 23], to: 'falls', into: 'digging', out: [7, 21] } },
        rule: {
          near: 3.2, caps: [[8, 19], [9, 17], [6, 15], [8, 12], [10, 11], [12, 12], [13, 16], [15, 15], [19, 12], [20, 16], [16, 12], [23, 15], [18, 11], [16, 10], [18, 8], [19, 6], [16, 6], [20, 3], [17, 4], [21, 6]],
          tick({ R, x, y, stand, mem }) { R.caps.forEach(([a, b], i) => { if (Math.hypot(a + 0.5 - x, b + 0.5 - y) < R.near) mem[i] = 1; stand[i] = [mem[i] ? 'glowcap_lit' : 'glowcap', a, b, { kind: i % 2 }]; }); },
        },
      },
      // Wide water east of the town: a stone pier, the freighter that came down on its shore, the First Ring, and in the rock behind it the vault.
      lake: {
        name: 'Long Lake', about: 'The far shore keeps the oldest things.', at: [190, -47], w: 58, h: 48, seed: 41, rim: 16, sight: [-12, -14, 68, 58], top: 1.6,
        rects: [['^', 0, 0, 57, 5], ['^', 0, 6, 30, 7], ['^', 0, 8, 12, 12], ['^', 0, 13, 6, 18], ['=', 25, 24, 27, 33]], stairs: [],
        peaks: [[5, -5, 3.4, 6], [16, -6, 3.8, 6], [27, -5, 3, 5.5], [38, -6, 4.2, 6.5], [50, -5, 3.2, 6], [-5, 6, 3, 6], [-6, 16, 2.6, 5], [-8, -9, 6.5, 10], [10, -12, 6, 9], [30, -12, 6.5, 10], [50, -12, 6, 9]],
        streams: [[4.6, [20, 25], [28, 22.6], [38, 22]], [3.4, [36, 21], [45, 23], [50, 27]], [1.3, [51, 27], [58, 30], [74, 31]]],
        paths: [
          ['dirt', 0.9, [-16, 29.5], [8, 29.5], [12, 33], [22, 36], [35.4, 36.4], [35.4, 64]], ['dirt', 0.8, [9, 29.5], [11, 22], [16, 16], [25, 13.4], [34, 13], [43, 11.6]], ['dirt', 0.7, [35.4, 36.4], [44, 35.4], [49.6, 38]], ['stone', 0.8, [26.5, 36.4], [26.5, 33]],
        ],
        ways: { west: { at: [0, 28, 0, 30], to: 'town', into: 'east', out: [3, 29] }, south: { at: [34, 47, 36, 47], to: 'wood', into: 'north', out: [35, 44] } },
        kept: [['door_wreck1', 50, 37], ['lm_mira_ring', 32, 11], ['door_cave2', 44, 9], ['relic_2', 17, 14]],
        things: [['bench', 13, 31, { turn: 1 }], ['lamp', 6, 28], ['lamp', 24, 34], ['parapet', 24, 28, { turn: 1 }], ['parapet', 28, 28, { turn: 1, kind: 1 }], chest(26, 24), ['lamp', 33, 38], sign(37, 39, '← Mira Town   ↙ Oak wood   The wreck →'), ['stock', 47, 39, { kind: 2 }], ['stump', 15, 19], node('crystals', 54, 8, 'crystal', 'Crystal'), node('crystals', 55, 10, 'crystal', 'Crystal', 1), node('ore', 52, 7, 'ore', 'Ore'), node('boulder', 47, 15, 'rock', 'Rock', 1), chest(54, 16)],
        clear: [[28, 8, 36, 14], [41, 7, 47, 13], [46, 34, 53, 41], [14, 12, 19, 17]],
        woods: [[-15, -15, 72, 0, 0.42, PINES], ...around(58, 48, 0.46).slice(1), [0, 1, 57, 5, 0.34, PINES, 0.6], [0, 6, 12, 18, 0.34, PINES, 0.6], [1, 34, 30, 47, 0.24, ['birch', 'oak', 'birch', 'bush'], 1.2], [38, 40, 57, 47, 0.3, TREES, 1.1], [48, 8, 57, 24, 0.2, ['pine', 'birch', 'bush'], 1.1], [1, 19, 9, 27, 0.16, ['birch', 'bush'], 1.2], [0, 6, 57, 47, 0.13, ['sedge', 'wild', 'sedge', 'fern'], 0.3], [0, 14, 57, 40, 0.34, ['reeds']]],
      },
      // Old trees, close together: Grandmother Oak in her clearing, the hall the forest took back, a camp nobody has seen since.
      wood: {
        name: 'The oak wood', about: 'It is quiet in here, and green.', at: [214, 1], w: 52, h: 50, seed: 47, rim: 16, sight: [-12, -12, 62, 60], top: 1.4,
        rects: [['^', 0, 0, 6, 26], ['^', 16, 0, 51, 6], ['^', 34, 7, 51, 11], ['=', 27, 30, 32, 32]], stairs: [],
        streams: [[1.1, [34, 11.6], [33, 18], [30, 26], [29.6, 36], [33, 44], [34, 70]]],
        falls: [], paths: [['dirt', 0.9, [-16, 42.5], [6, 42.5], [14, 37], [22, 31.5], [27, 31.5]], ['dirt', 0.8, [11.5, -16], [11.5, 6], [13, 16], [17, 26], [21, 31.6]], ['dirt', 0.8, [32, 31.5], [40, 28], [42, 20], [41.5, 15.4]], ['dirt', 0.6, [40, 28], [45, 33], [44, 39]], ['dirt', 0.7, [14.4, 19.5], [22, 18]]],
        ways: { west: { at: [0, 41, 0, 43], to: 'road', into: 'east', out: [3, 42] }, north: { at: [10, 0, 12, 0], to: 'lake', into: 'south', out: [11, 3] } },
        kept: [['lm_mira_oak', 23, 16], ['door_ruin1', 41, 13], ['relic_6', 9, 30]],
        things: [['lamp', 5, 40], sign(16, 39, '↙ The road   ↑ Long Lake   The old hall →'), ['parapet', 30, 29], ['parapet', 30, 33], ['bench', 21, 20], ['camp', 43, 41], chest(45, 42), ['stump', 42, 43], ['stump', 26, 34], ['lamp', 39, 16], ['bramble', 12, 28, FRUIT], ['bramble', 13, 29, FRUIT], ['bush', 24, 25, FRUIT], chest(48, 15), node('boulder', 10, 24, 'rock', 'Rock', 2), node('ore', 9, 14, 'ore', 'Ore')],
        clear: [[19, 13, 29, 21], [38, 11, 45, 17], [40, 38, 47, 44], [7, 28, 11, 32]],
        woods: [...around(52, 50, 0.52), [0, 0, 6, 26, 0.5, PINES, 0.6], [16, 0, 51, 11, 0.46, PINES, 0.6], [7, 1, 51, 49, 0.27, ['oak', 'oak', 'oak', 'birch', 'pine', 'bush'], 1.1], [7, 1, 51, 49, 0.2, ['fern', 'fern', 'sedge', 'wild'], 0.3], [24, 10, 40, 49, 0.4, ['reeds']]],
      },
    },
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = LANDS;
