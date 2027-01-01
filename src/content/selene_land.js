// selene_land.js: Selene as it is walked: a white base on grey ground under a black sky. Areas made by hand, joined at their edges, and wild land
// without end behind them. Data only; what the fields mean: content/mira_land.js and the heads of game/land_areas.js and land_rig.js.
//
//   The journey: home under the crater wall (today's map, today's tile numbers), dust falling over its rim, and tracks beside the pad that are not
//   yours · west and along the lamp road, the only lights there are, past the glasshouse · the domes, joined by tubes of glass, 45 to 60 s from the
//   pad · east of them the quiet basin with the ear, and over the rim home again · beside it the first landing, with the eye above it · south of the
//   road the crystal grove. Every ring closes. Under the wall lie the footings, older than the base. East of home a small crater one can buy and
//   build in, and behind it the wilds. What runs and falls here is dust, fine as water.
{
  const TREES = ['bone_tree', 'bone_tree', 'moon_crystal', 'bush'], ROCKS = ['moonrock', 'moonrock', 'boulder', 'meteor'], WALL = ['moonrock', 'moonrock', 'boulder', 'moon_crystal'], LOW = ['lichen', 'pebbles', 'dimple', 'dimple', 'lichen'], PITS = [0.014, ['crater'], 1.6];
  const SLIDE = LANDS.dusk.wilds.ice;   // ice is ice: Dusk's rule
  const JAR = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Bell jar' } };
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], ore = (x, y, kind) => node('ore', x, y, 'ore', 'Ore', kind), crystal = (x, y, kind) => node('crystals', x, y, 'crystal', 'Crystal', kind), rock = (x, y, kind, piece = 'moonrock') => node(piece, x, y, 'rock', 'Rock', kind);
  const sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }], all = (piece, ...l) => l.map(([x, y, turn, kind]) => [piece, x, y, { turn, kind }]), lamps = (...l) => l.map(([x, y]) => ['lamp', x, y]), tube = (x0, y0, x1, y1) => Array.from({ length: x1 - x0 + y1 - y0 + 1 }, (_, i) => ['glass_tube', y0 === y1 ? x0 + i : x0, y0 === y1 ? y0 : y0 + i, { kind: y0 === y1 ? 0 : 1 }]);
  const back = (w, h) => [[-15, -15, w + 14, -1], [-15, 0, -1, h - 1]], front = (w, h) => [[-15, h, w + 14, h + 14], [w, 0, w + 14, h - 1]], grow = (rows, thick, trees = ROCKS, room = 1.2) => rows.map(r => [...r, thick, trees, room]);   // past the edges: the two far ones and the two near ones
  LANDS.selene = {
    lay: 1, home: 'home', wilds: { seed: 5309, at: [150, 50], from: { area: 'flat', way: 'north', x: 34 }, shut: [[-4, 0, -1, 3]] },
    shots: {
      square: [['home', 62, 48, 'ship', 'your ship'], ['home', 58, 43, 'fall', 'the dust fall'], ['road', 46, 57, 'lamp', 'the lamp road'], ['road', 48, 29, 'h4', 'the glasshouse'], ['town', 37, 27, 'hall', 'the control tower']],
      find: [['home', 62, 48, 'prints', 'tracks that are not yours'], ['home', 37, 43, 'footing', 'a door in the wall'], ['basin', 35, 23, 'lm_selene_ear', 'the far ear'], ['landing', 42, 37, 'lm_selene_rocket', 'the first rocket'], ['landing', 28, 40, 'tent', 'the first camp']],
    },
    pastimes: {   // one thing more to do at each landmark: game/land_marks.js
      lm_selene_ear: { do: 'call', ask: 'Listen in to the six worlds', verb: 'listen', hint: 'Tap the dish: one world after another', done: 'Six voices, one song. It has been on the air all this time.', gives: { credits: 60 }, n: 6, voice: 'star', look: 'song', col: ['#8fe06a', '#ff8a3c', '#ffd98a', '#9fc4ff', '#c08aff', '#e8f0ff'], at: [30, -140, 140, 96], notes: [[24, -148]] },
      lm_selene_rocket: { do: 'climb', ask: 'Climb the ladder to the hatch', verb: 'climb', hint: 'Tap to come down', done: 'Eleven people came down this ladder. From here you see what they saw first.', gives: { tuber: 3 }, view: [0.6, 40], way: [[26, 0], [33, -8], [39, -88]] },
      lm_selene_wall: { do: 'light', ask: 'Set a few stars of your own', verb: 'chart', hint: 'Tap the wall, star by star', done: 'A ring with a gap. It shines on the wall until morning.', gives: { crystal: 2 }, voice: 'star', look: 'star', col: '#a8dcff', lamps: [[-6, -128], [-20, -132], [-33, -122], [-35, -106], [-24, -94], [-9, -97]] },
      lm_selene_eye: { do: 'look', ask: 'Look through the eye', verb: 'look through', hint: 'Tap for the next', done: 'It blinks. Just once, and only for you.', gives: { domeberry: 2 }, voice: 'stone', from: [22, 10], spots: [[38, 33, 'The First Lander'], [24, 35, 'The first camp'], [59, 43, 'The freighter'], [10, 51, 'An old wreck, still blinking']] },
    },
    areas: {
      // Today's map under the crater wall. Dust comes over the rim beside the pad; the old village's ground is a field of small craters now.
      home: {
        name: 'Home', at: [0, 0], w: 150, h: 128, seed: 53, rim: 16, sight: [-12, -14, 156, 136], start: { x: 62, y: 47 }, top: 1.8,
        rects: [['^', 0, 0, 56, 38], ['^', 98, 54, 110, 59], ['^', 98, 60, 101, 62], ['^', 108, 60, 110, 61]], stairs: [[43, 35, 45, 38]],
        peaks: [[8, -5, 3.4, 6], [20, -6, 4, 6], [33, -5, 3.2, 6], [-5, 8, 3.4, 6], [-6, 22, 4, 6], [-8, -9, 6.5, 10], [26, -13, 6.5, 10], [-12, 34, 6, 8]], falls: [[52, 54, 39, 0, 1.8]],
        streams: [[1.6, [52, 27], [53, 29]], [1, [53, 29], [52.6, 33], [53, 39.4]], [2, [53, 40.6], [53, 41]], [1.4, [97, 52.7], [103, 52.6], [110, 52.7]]],
        paths: [
          ['stone', 2.6, [58.6, 48.6], [62.4, 48.6]], ['dirt', 1.1, [58, 49], [50, 50], [36, 51.4], [20, 50], [0, 50], [-16, 50]], ['dirt', 1, [48, 50], [44.6, 45], [44.5, 33], [46, 20], [50, 9], [50, -16]], ['dirt', 0.6, [44, 45.6], [36, 44.6], [35, 41]],
          ['dirt', 1.1, [61, 50], [64.6, 56], [64.6, 67.6], [66, 71], [80, 71.6], [92, 71], [118, 72], [134, 71], [150, 71], [166, 71]], ['dirt', 0.8, [64.6, 67.4], [59, 67.6], [50, 67.4]], ['dirt', 0.8, [64.6, 62.6], [73, 62.6]],
          ['dirt', 0.9, [64, 49], [76, 44], [88, 36], [100, 22], [111, 10], [112, 0], [112, -16]], ['dirt', 0.9, [50, 67.4], [46, 79], [44.6, 90], [34, 97], [18, 100], [0, 100], [-16, 100]], ['dirt', 0.8, [66, 71], [66, 84], [77, 87], [91, 86]], ['dirt', 0.8, [104.6, 71], [104.6, 62]], ['dirt', 0.8, [80, 71.4], [82, 57.6]],
        ],
        ways: { west: { at: [0, 49, 0, 51], to: 'road', into: 'east', out: [3, 50] }, north: { at: [49, 0, 51, 0], to: 'basin', into: 'south', out: [50, 3] }, landing: { at: [111, 0, 113, 0], to: 'landing', into: 'south', out: [112, 3] }, east: { at: [149, 70, 149, 72], to: 'flat', into: 'west', out: [146, 71] }, grove: { at: [0, 99, 0, 101], to: 'grove', into: 'east', out: [3, 100] }, footings: { at: [34, 39, 35, 39], to: 'footings', into: 'out', out: [34, 41] } },
        bare: [[40, 34, 55, 53], [56, 34, 68, 41], [56, 50, 68, 53], [65, 42, 68, 49], [62, 42, 64, 47], [57, 47, 64, 49], [30, 36, 58, 48], [0, 47, 58, 53], [44, 60, 68, 69], [60, 52, 92, 69], [64, 69, 69, 74], [96, 52, 112, 64], [82, 74, 98, 92], [47, 0, 53, 10], [109, 0, 115, 8], [0, 97, 8, 103], [142, 68, 149, 74], [76, 69, 86, 77], [40, 0, 50, 36], [50, 25, 56, 38]],
        kept: [['farmhouse', 57, 65], ['e1', 55, 66], ['h1', 68, 60, { piece: 'cottage_1' }], ['h3', 73, 60, { piece: 'cottage_3' }], ['h5', 83, 55, { piece: 'cottage_2' }], ['door_cave1', 104, 60], ['s_41_31', 28, 30], ['s_50_35', 72, 40], ['relic_2', 93, 87]],
        things: [
          ...all('prints', [57, 51, 1, 1], [55, 50, 1, 1], [53, 49, 1, 1], [51, 48, 1, 1], [49, 47, 1, 1], [47, 46, 1, 1], [42, 44, 1, 1], [40, 43, 1, 1], [38, 43, 1, 1], [36, 42, 1, 1], [59, 52, 1, 1]), ['footing', 34, 39], ...all('prints', [61, 51], [63, 53], [64, 55]), ['bench', 55, 45], ['bench', 53, 66, { find: { kind: 'thing', act: 'sit', name: 'The white bench by your door', does: 'sit', text: 'From here you see the whole sky.' } }], ['flowers', 60, 66], ['stock', 52, 65, { kind: 1 }], ['stock', 66, 44, { kind: 0 }], ['stock', 67, 46, { kind: 2 }], ['mast', 48, 36], ['sun_table', 61, 63], ['sun_table', 49, 64],
          sign(56, 53, '↖ The lamp road, to the domes   ↙ Your quarters   ↗ Up the wall: the basin'), sign(67, 50, '↗ First landing   ↙ Your quarters'), sign(68, 73, '↘ The small crater   ↙ The coolant pool'), ...lamps([57, 48], [50, 48], [41, 53], [32, 50], [23, 52], [14, 48], [5, 52], [66, 54], [62, 58], [66, 66], [47, 42], [42, 34], [48, 22], [52, 10], [52, 68], [78, 73], [92, 73], [110, 73], [128, 73], [142, 73], [70, 86], [48, 78], [40, 92], [24, 98], [8, 98], [78, 41], [92, 30], [106, 13]),
          ['coolant', 90, 82], ['bench', 87, 84], ['bench', 95, 82, { turn: 1 }], ['flowers', 70, 62], ['flowers', 75, 62], ['stock', 76, 60, { kind: 2 }], ['flowers', 85, 56], ['stock', 80, 54, { kind: 1 }], ...[[100, 80], [102, 84], [98, 88], [104, 88], [101, 92], [107, 83], [95, 91]].map(([x, y]) => node('bone_tree', x, y, 'tree', 'Bone tree')), rock(94, 78), rock(97, 80, 2), rock(97, 78, 4), rock(86, 79, 1, 'meteor'), ['camp', 113, 60], ['stump', 114, 61], chest(112, 62),
          ...all('crater', [76, 50, 0, 1], [72, 66], [88, 62, 0, 1], [44, 57], [32, 56, 0, 1], [18, 56], [76, 80, 0, 1], [92, 46]),
          ['jump_gate', 43, 47, { find: { kind: 'gate', id: 'jump_gate', name: 'Jump gate', about: 'It stood here before the first dome did.' } }],   // last: the dice of a thing hang on its place in the list
          ['sign', 58, 68, { find: { kind: 'sign', id: 'field_sign', field: 1, name: 'Your land' } }],
        ],
        spots: { 0: [[64, 62], [65, 70], [67, 63]], 6: [[64, 47], [71, 63], [75, 64]], 8: [[84, 58], [80, 60], [102, 63]] },
        clear: [[34, 38, 70, 54], [46, 62, 76, 80], [62, 56, 88, 64], [82, 74, 98, 90], [96, 60, 112, 66], [40, 32, 50, 46], [20, 72, 34, 82], [46, 90, 60, 101], [70, 30, 82, 40]],
        woods: [...grow(back(150, 128), 0.24), [1, 1, 38, 34, 0.05, WALL, 1.2], [58, 2, 147, 48, 0.03, ROCKS, 1.4], [2, 104, 147, 126, 0.05, TREES, 1.4], [98, 76, 124, 100, 0.12, ['bone_tree'], 1.4], [2, 2, 147, 126, 0.05, LOW, 0.4], [2, 40, 147, 126, ...PITS], [-15, -15, 164, 142, 0.02, LOW, 0.6]],
      },
      // The small crater: level inside, stones along its rim. Whoever has its deed can clear it, power it and build.
      flat: {
        name: 'The Small Crater', about: 'Level ground in a ring of rock. A sign stands by the way.', at: [150, 50], w: 46, h: 44, seed: 63, rim: 16, sight: [-10, -10, 56, 54], top: 1.4, crops: ['sprout', 'tuber', 'domeberry'],
        rects: [['^', 0, 0, 25, 9]], stairs: [[18, 6, 20, 9]], streams: [[1.4, [44.6, -20], [44.2, 0], [43.6, 12], [44.4, 24], [43.4, 34], [44.6, 64]]],
        paths: [['dirt', 1, [-16, 21], [8, 21], [19.5, 21], [27, 18], [34, 10], [34, -16]], ['dirt', 0.9, [19.5, 21], [19.5, 11]]],
        ways: { west: { at: [0, 20, 0, 22], to: 'home', into: 'east', out: [3, 21] }, north: { at: [33, 0, 35, 0], to: 'wild_0_0', into: 'south', out: [34, 3] } },
        sites: [{ piece: 'windmill', name: 'High rim', at: [11, 5] }, { piece: 'mill', name: 'Dust run', at: [39, 26] }, { piece: 'sun_house', name: 'Sun shelf', at: [9, 35] }],
        things: [['sign', 7, 24, { find: { kind: 'sign', deed: 1, name: 'The Small Crater' } }]], clear: [[4, 22, 10, 28]],
        woods: [[1, 11, 41, 42, 0.1, ['bone_tree', 'bone_tree', 'moon_crystal'], 1.2, 1], [1, 1, 24, 8, 0.08, ['moon_crystal', 'moon_crystal', 'bone_tree'], 0.8, 1], [1, 11, 41, 42, 0.0245, ['moonrock', 'boulder', 'meteor'], 1, 1], [20, 28, 33, 40, 0.06, ['moonrock', 'meteor'], 0.9, 1], [0, 0, 45, 43, 0.09, LOW, 0.4], ...grow(back(46, 44), 0.34), ...grow(front(46, 44), 0.24)],
      },
      // The way of the lamps: west, round the frost bowl, and up past the glasshouse. Between two lamps it is as dark as anywhere.
      road: {
        name: 'The Lamp Road', pave: [0], at: [-60, -8], w: 60, h: 64, seed: 54, rim: 16, sight: [-12, -14, 70, 74], top: 1.8, rects: [['^', 0, 0, 24, 22], ['^', 25, 18, 52, 21], ['^', 0, 23, 2, 36], ['^', 11, 39, 59, 42], ['^', 11, 43, 23, 51]], stairs: [],
        peaks: [[4, -5, 3.4, 6], [15, -6, 4.4, 6], [-5, 5, 3.4, 6], [-6, 18, 4.4, 6], [-5, 31, 3, 6], [-8, -8, 6.5, 10], [8, -13, 7, 10], [-13, 26, 6, 9]], streams: [[1.2, [9.5, 49.6], [9.2, 44], [9.6, 38], [11, 36.8], [16, 37], [24, 37]]], ice: [[3.2, [32, 48.6], [37, 49]]], rule: SLIDE,
        paths: [['dirt', 1.1, [76, 58], [52, 57.4], [34, 58.6], [20.5, 56.4], [9, 55], [6, 48], [6, 38], [9.4, 34.4], [12, 34.2], [36, 34.6], [50, 33], [55.6, 27], [55.8, 19], [50, 14.6], [40, 13.4], [32, 12], [30, 5], [30, -16]], ['dirt', 0.9, [20.5, 56], [20, 64], [20, 80]], ['dirt', 0.8, [54.6, 28.6], [42, 28.6]], ['dirt', 0.6, [27, 57.6], [29, 53]]],
        ways: { east: { at: [59, 57, 59, 59], to: 'home', into: 'west', out: [56, 58] }, north: { at: [29, 0, 31, 0], to: 'town', into: 'south', out: [30, 3] }, south: { at: [19, 63, 21, 63], to: 'grove', into: 'north', out: [20, 60] } },
        wayside: [[49, 49, 0]], clear: [[45, 44, 54, 54], [24, 43, 44, 54], [34, 21, 49, 33]], lot: 5, kept: [['h4', 42, 26, { piece: 'cottage_1' }], ['relic_0', 55, 9]], spots: { 7: [[43, 29], [38, 29], [45, 30]] },
        things: [
          ...lamps([55, 55], [45, 60], [41, 55], [33, 61], [24, 58], [16, 59], [7, 52], [3, 49], [4, 42], [5, 35], [15, 32], [24, 37], [32, 32], [40, 37], [48, 35], [53, 30], [53, 24], [58, 21], [49, 12], [39, 15], [34, 10], [28, 10], [33, 5]), sign(17, 53, '↗ The domes   ↘ Home   ↙ Crystal grove'), sign(35, 14, '↗ The domes   ↙ Home'), ['bench', 26, 54], ['bench', 47, 31, { turn: 1 }], ['bench', 43, 11],
          ...rocksRound(34.5, 48.8, 7.4, 4.8, [[1.7, 2.5], [-0.35, 0.3]]), ['flowers', 40, 28], ['flowers', 44, 28], ['stock', 46, 25, { kind: 2 }], ['sun_table', 37, 24], ['sun_table', 37, 22], ...[[35, 27], [35, 29], [37, 27], [37, 31], [39, 31], [41, 31]].map(([x, y], i) => ['bell_jar', x, y, i % 2 ? JAR : undefined]), ['orbs', 35, 31], ['orbs', 39, 24],
          ore(28, 25), ore(57, 31, 1), crystal(26, 30), crystal(5, 57, 1), rock(55, 46, 3), rock(54, 48, 5), rock(3, 43, 1, 'meteor'), chest(56, 5), ...all('crater', [40, 10], [56, 52, 0, 1], [27, 29], [7, 60, 0, 1]), ['old_wreck', 57, 34],
        ],
        woods: [...grow(back(60, 64), 0.3), ...grow(front(60, 64), 0.22), [0, 0, 24, 22, 0.14, WALL, 1], [0, 23, 2, 36, 0.24, WALL, 0.8], [11, 39, 59, 42, 0.12, WALL, 1], [11, 43, 23, 51, 0.12, WALL, 1], [25, 18, 52, 21, 0.12, WALL, 1], [30, 0, 59, 12, 0.05, TREES, 1.4], [44, 40, 59, 56, 0.07, TREES, 1.4], [1, 42, 18, 63, 0.07, TREES, 1.4], [6, 1, 59, 62, 0.02, ROCKS, 1.2], [0, 0, 59, 63, 0.06, LOW, 0.4], [6, 1, 59, 62, ...PITS]],
      },
      // The base: domes and halls in a half ring, open to the south, with tubes of glass between them, so that nobody needs to go out.
      town: {
        name: 'The Domes', pave: [0, 5], at: [-66, -70], w: 62, h: 62, seed: 55, rim: 16, sight: [-12, -16, 72, 72], top: 1.9, outlook: [33, 7, 2.4, 0.7, 250], rects: [['^', 0, 0, 61, 12], ['^', 0, 13, 6, 26]], stairs: [[12, 9, 14, 12], [54, 9, 56, 12]],
        peaks: [[4, -5, 3.4, 6], [14, -6, 4.6, 6], [25, -5, 3, 5.5], [36, -6, 4, 6], [47, -5, 3.4, 6], [58, -6, 4.4, 6.5], [-5, 4, 3.4, 6], [-6, 18, 4, 6], [-8, -8, 6.5, 10], [8, -13, 6, 9], [30, -13, 7, 10], [50, -13, 6.5, 10], [-13, 24, 6, 9]], falls: [[48, 50, 13, 0, 1.9]],
        streams: [[1.3, [47.6, 9.6], [48.8, 9.9]], [1, [48.8, 9.9], [49, 13.4]], [1.9, [49, 14.6], [49, 15]]],
        paths: [
          ['stone', 1.15, [36, 78], [36, 62], [37, 50], [35, 40], [34, 33]], ['stone', 3.6, [31.6, 29], [35.4, 29]], ['stone', 1, [33.5, 26], [33.5, 23]], ['stone', 0.9, [30, 28], [25, 30], [24, 38]], ['stone', 0.9, [37, 27], [42.6, 24.6], [48.4, 28.6], [38, 30]], ['dirt', 1, [36, 36], [46, 38], [54, 41], [78, 41]],
          ['dirt', 0.9, [28, 27], [20, 24.6], [13.5, 18], [13.5, 7]], ['stone', 1, [13, 7], [32, 6.6], [55, 6.6], [55.5, 8]], ['dirt', 0.9, [55.5, 7], [55.5, 18], [50, 27.6]], ['dirt', 0.7, [36.6, 48], [44, 47.6]],
        ],
        ways: { south: { at: [35, 61, 37, 61], to: 'road', into: 'north', out: [36, 58] }, east: { at: [61, 40, 61, 42], to: 'basin', into: 'west', out: [58, 41] } },
        kept: [
          ['hall', 33, 22], ['h6', 42, 22], ['cantina', 48, 26], ['guild', 23, 30, { turn: 1 }], ['h2', 23, 38, { piece: 'cottage_2', turn: 1 }], ['e35', 33, 30], ['town_stall', 39, 26],
          ['town_lamps', 29, 33], ['town_lamps_1', 38, 33], ['town_lamps_2', 29, 25], ['town_lamps_3', 38, 24], ['town_lamps_4', 33, 41], ['town_lamps_5', 26, 35], ['town_lamps_6', 45, 25], ['town_lamps_7', 46, 40],
        ],
        spots: { 1: [[41, 24], [43, 25], [37, 27]], 2: [[25, 30], [26, 32]], 3: [[33, 24], [36, 25], [31, 27]], 4: [[30, 30], [28, 38], [34, 36], [20, 25], [38, 46]], 5: [[25, 38], [47, 28], [31, 32]] },
        things: [
          ['glass_dome', 25, 21], ...tube(28, 21, 30, 21), ...tube(36, 21, 40, 21), ...tube(22, 32, 22, 35), ...tube(44, 21, 45, 21), sign(39, 36, '↘ The quiet basin   ↙ The lamp road', 'Town sign'), sign(29, 24, '↙ Depot   ↗ Control Tower   ↘ Mess Hall   ↖ Up to the rim'),
          ...lamps([29, 29], [37, 30], [33, 33], [38, 58], [34, 52], [39, 46], [16, 20], [11, 14], [11, 8], [22, 8], [44, 8], [53, 14], [53, 22], [57, 43], [51, 39]), ['bench', 30, 5], ['bench', 36, 5], ['bench', 30, 35], ['bench', 39, 29, { turn: 1 }], ['workbench', 44, 24], ['stock', 40, 24, { kind: 0 }], ['stock', 25, 33, { kind: 1 }], ['stock', 24, 27, { kind: 2 }], ['stock', 46, 28, { kind: 2 }], ['flowers', 31, 24], ['flowers', 36, 23], ['flowers', 25, 40], ['flowers', 51, 27], ['bell_jar', 28, 23], ['orbs', 21, 23], ['van', 40, 56], ['pickup', 52, 31], ['rover', 29, 44],
          ...all('sun_table', [44, 44], [47, 44], [50, 44], [44, 47], [47, 47], [50, 47], [44, 50], [47, 50], [50, 50]), ['mast', 17, 4], ['mast', 58, 5], ['parapet', 26, 11, { kind: 0 }], ['parapet', 34, 11, { kind: 0 }], ['parapet', 40, 11, { kind: 0 }], ...all('crater', [12, 36], [16, 48, 0, 1], [54, 34], [28, 52], [55, 55, 0, 1]), chest(5, 56), ore(10, 28), crystal(58, 20, 1), rock(8, 40, 2), rock(9, 42, 5), rock(57, 27, 0, 'meteor'), ['old_wreck', 9, 54], ['camp', 20, 55],
        ],
        clear: [[18, 14, 52, 42], [24, 2, 42, 12], [42, 42, 53, 52], [10, 6, 18, 20], [50, 12, 58, 24]],
        woods: [...grow(back(62, 62), 0.3), ...grow(front(62, 62), 0.22), [0, 0, 61, 4, 0.12, WALL, 1], [0, 13, 6, 26, 0.24, WALL, 0.8], [2, 28, 18, 60, 0.08, TREES, 1.4], [40, 52, 60, 60, 0.08, TREES, 1.4], [1, 14, 60, 60, 0.02, ROCKS, 1.2], [0, 0, 61, 61, 0.05, LOW, 0.4], [1, 28, 60, 60, ...PITS]],
      },
      // Behind the crater wall nothing is heard from the base. That is why the ear stands here.
      basin: {
        name: 'The Quiet Basin', about: 'No motor, no radio. You hear your own breath.', at: [-4, -66], w: 64, h: 66, seed: 56, rim: 16, sight: [-12, -16, 74, 76], top: 1.9, outlook: [35, 23, 2, 0.72, 160], rects: [['^', 0, 0, 63, 9], ['^', 0, 10, 8, 26]], stairs: [],
        peaks: [[5, -5, 3.4, 6], [17, -6, 4.8, 6.5], [30, -5, 3.2, 6], [43, -6, 4.4, 6], [56, -5, 3.4, 6], [-5, 5, 3.4, 6], [-6, 18, 4.4, 6], [-8, -8, 6.5, 10], [10, -13, 7, 10], [36, -13, 6.5, 10], [58, -13, 6.5, 10], [-13, 26, 6, 9]], falls: [[52, 54, 10, 0, 1.9]],
        streams: [[1, [53, -4], [53, 10.4]], [2, [53, 11.6], [53, 12]]], ice: [[2.6, [13, 15], [19, 13.6]], [1.6, [23, 12.6], [26, 12.4]]], rule: SLIDE,
        paths: [['dirt', 1, [-16, 37], [8, 37], [22, 33], [31, 28], [35, 24], [32.4, 20]], ['dirt', 1, [33, 26.4], [42, 37], [50, 43], [54, 52], [54, 82]], ['dirt', 0.9, [49.6, 43], [64, 45], [80, 45]], ['dirt', 0.6, [28, 29.4], [21, 21], [17, 18]], ['dirt', 0.6, [22, 33.4], [18, 44], [22, 52]]],
        ways: { west: { at: [0, 36, 0, 38], to: 'town', into: 'east', out: [3, 37] }, south: { at: [53, 65, 55, 65], to: 'home', into: 'north', out: [54, 62] }, east: { at: [63, 44, 63, 46], to: 'landing', into: 'west', out: [60, 45] } },
        kept: [['lm_selene_ear', 31, 18], ['relic_3', 42, 13], ['relic_7', 23, 54]],
        things: [
          ...lamps([5, 34], [14, 38], [24, 30], [36, 34], [46, 38], [52, 48], [56, 57], [58, 42]), sign(47, 45, '↙ Over the wall, home   ↘ First landing   ↖ The domes'), sign(26, 34, 'Please walk softly. She is listening.', 'Notice'), ['bench', 37, 25], ['bench', 27, 25, { turn: 1 }], ...all('small_ear', [22, 26], [25, 23, 1, 1], [38, 23], [41, 26, 1, 1], [44, 30], [20, 30, 1, 1], [36, 20], [46, 34, 1, 1]), ['stock', 35, 17, { kind: 1 }], ['mast', 24, 6], ['bench', 20, 17],
          ...all('crater', [10, 46], [38, 46, 0, 1], [30, 58], [44, 56], [12, 56, 0, 1], [58, 22, 0, 1], [48, 20]), crystal(15, 11), crystal(25, 17, 1), crystal(11, 18), ore(50, 28), ore(60, 32, 1), rock(47, 24, 1), rock(49, 25, 4), rock(34, 50, 0, 'meteor'), chest(5, 61), ['prints', 8, 59, { kind: 1 }], ['prints', 10, 57, { kind: 1 }], ['prints', 7, 61, { kind: 1 }], ['camp', 25, 53], ['stump', 27, 54],
        ],
        clear: [[24, 10, 40, 28], [20, 50, 30, 57], [10, 11, 28, 20], [46, 11, 57, 17]],
        woods: [...grow(back(64, 66), 0.3), ...grow(front(64, 66), 0.22), [0, 0, 63, 8, 0.14, WALL, 1], [0, 10, 8, 26, 0.2, WALL, 0.8], [9, 40, 62, 64, 0.05, TREES, 1.5], [44, 14, 62, 40, 0.05, ROCKS, 1.3], [9, 11, 62, 64, 0.02, ROCKS, 1.2], [0, 0, 63, 65, 0.05, LOW, 0.4], [9, 28, 62, 64, ...PITS]],
      },
      // Where eleven people came down, before there was a base. Nobody has moved a thing. Above it, on its shelf, the eye.
      landing: {
        name: 'First Landing', about: 'Old bootprints. Nothing here ever blows them away.', at: [60, -60], w: 70, h: 60, seed: 57, rim: 16, sight: [-12, -16, 80, 70], top: 1.9, outlook: [24, 13, 2, 0.72, 240], rects: [['^', 0, 0, 69, 15]], stairs: [[31, 12, 33, 15]],
        peaks: [[5, -6, 4, 6], [18, -5, 3, 6], [32, -6, 4.4, 6], [46, -5, 3.2, 6], [60, -6, 4.8, 6.5], [-5, 6, 3.4, 6], [-8, -8, 6.5, 10], [12, -13, 6.5, 10], [40, -13, 7, 10], [64, -13, 6.5, 10]], streams: [],
        paths: [['dirt', 1, [-16, 39], [10, 39], [24, 40], [34, 41], [46, 43], [52, 50], [52, 76]], ['dirt', 0.9, [42, 41.6], [43, 31], [38, 25], [33, 21], [32.5, 11], [28, 11.6], [23, 11.4]], ['dirt', 0.9, [32.4, 11.4], [44, 11.6], [51, 11.4]], ['dirt', 0.7, [51, 46.6], [58, 46]]],
        ways: { west: { at: [0, 38, 0, 40], to: 'basin', into: 'east', out: [3, 39] }, south: { at: [51, 59, 53, 59], to: 'home', into: 'landing', out: [52, 56] } },
        kept: [['lm_selene_rocket', 38, 33], ['lm_selene_eye', 22, 9], ['door_cave2', 51, 9], ['door_wreck1', 59, 44], ['relic_4', 63, 12]],
        things: [
          ...lamps([5, 41], [14, 37], [24, 42], [40, 43], [54, 52], [36, 22], [30, 18], [35, 18], [46, 13], [28, 14]), sign(47, 46, '↖ The basin   ↙ Home   ↗ The eye, up the stairs'), sign(34, 37, 'Eleven came down here. They stayed.', 'Plate'), ['tent', 26, 35, { kind: 0 }], ['tent', 22, 34, { kind: 1 }], ['drill', 30, 32], ['camp', 26, 38], ['stock', 20, 37, { kind: 1 }], ['stock', 32, 34, { kind: 0 }], ['bench', 26, 13], ['sun_table', 17, 36], ['rover', 46, 37], ['parapet', 19, 14, { kind: 0 }], ['parapet', 25, 14, { kind: 0 }],
          ...all('prints', [36, 35], [35, 36, 1], [33, 36, 1], [31, 36, 1], [29, 37, 1], [40, 38], [40, 40], [39, 42], [38, 44], [37, 46], [36, 48], [35, 50]), ...all('crater', [12, 46], [42, 48, 0, 1], [16, 24, 0, 1], [54, 26], [62, 32, 0, 1], [28, 50], [46, 22]), chest(34, 53), ['stock', 62, 48, { kind: 2 }], ['stock', 56, 48, { kind: 0 }], ore(10, 20), ore(64, 24, 1), crystal(58, 20), rock(44, 27, 3), rock(12, 30, 0, 'meteor'), rock(64, 40, 5), ['old_wreck', 7, 52],
        ],
        clear: [[16, 6, 30, 15], [30, 8, 36, 24], [44, 7, 56, 14], [16, 30, 46, 42], [54, 40, 64, 50], [30, 48, 38, 56]],
        woods: [...grow(back(70, 60), 0.3), ...grow(front(70, 60), 0.22), [0, 0, 69, 6, 0.12, WALL, 1], [58, 0, 69, 15, 0.12, WALL, 1], [2, 44, 48, 58, 0.05, TREES, 1.5], [46, 18, 68, 38, 0.06, ROCKS, 1.3], [2, 17, 68, 58, 0.02, ROCKS, 1.2], [0, 0, 69, 59, 0.05, LOW, 0.4], [2, 17, 68, 58, ...PITS]],
      },
      // Crystals as tall as trees and pale trees that never had a leaf. Someone cut a wall smooth here and drew the sky on it.
      grove: {
        name: 'The Crystal Grove', about: 'They ring, very softly, when you walk by.', at: [-56, 56], w: 56, h: 62, seed: 58, rim: 16, sight: [-12, -14, 66, 72], top: 1.7, rects: [['^', 24, 0, 55, 9], ['^', 0, 0, 5, 40], ['=', 22, 32, 26, 34]], stairs: [],
        peaks: [[30, -6, 3.6, 6], [44, -5, 3, 6], [-5, 6, 3, 6], [-6, 22, 3.6, 6], [38, -13, 6, 9], [-13, 14, 6, 9]], streams: [[1.1, [24, 11], [23.6, 22], [24.4, 33], [22, 44], [23, 52]], [2.2, [23, 53], [26, 54]]],
        paths: [['dirt', 0.9, [16.5, -16], [16.5, 8], [14, 20], [16, 33.5], [28, 33.5], [36, 40], [44, 45], [72, 45]], ['dirt', 0.8, [28, 33.4], [34, 26], [35.6, 18]], ['dirt', 0.7, [15.6, 34], [12, 44], [12, 50]], ['dirt', 0.6, [36, 40.4], [36, 50], [40, 54]]],
        ways: { north: { at: [15, 0, 17, 0], to: 'road', into: 'south', out: [16, 3] }, east: { at: [55, 44, 55, 46], to: 'home', into: 'grove', out: [52, 45] } },
        kept: [['lm_selene_wall', 36, 15], ['door_ruin1', 12, 47], ['relic_5', 48, 13]], clear: [[31, 12, 42, 22], [8, 42, 17, 53], [36, 51, 45, 58], [45, 11, 51, 17]],
        things: [
          ...lamps([18, 6], [12, 26], [31, 36], [47, 47], [33, 21], [14, 41]), sign(38, 43, '↘ Home   ↖ The lamp road   ↗ The star wall'), ['parapet', 24, 31], ['parapet', 24, 35, { kind: 1 }], ['bench', 39, 18], ['camp', 41, 54], ['stump', 43, 55], chest(43, 53), chest(8, 57), ['bench', 9, 50], ...all('crater', [46, 30, 0, 1], [32, 56]), crystal(20, 14), crystal(29, 24, 1), crystal(43, 36), crystal(10, 33, 1), ore(50, 24), ore(28, 45, 1), rock(47, 19, 1), rock(20, 54, 2), ['orbs', 26, 38], ['orbs', 19, 22], ['orbs', 41, 25],
        ],
        woods: [...grow([...back(56, 62), ...front(56, 62)], 0.36, ['moon_crystal', 'moonrock', 'bone_tree']), [0, 0, 5, 40, 0.3, WALL, 0.7], [24, 0, 55, 9, 0.24, WALL, 0.8], [6, 1, 55, 61, 0.2, ['moon_crystal', 'moon_crystal', 'moon_crystal', 'bone_tree', 'orbs'], 1.2], [6, 1, 55, 61, 0.12, ['lichen', 'pebbles', 'lichen', 'dimple'], 0.4]],
      },
      // The footings: straight halls the Wardens set the crater wall on, black as nothing else is. A plate in the floor wakes the lamps of its hall for as
      // long as somebody is there; the door at the end sinks when both side halls are awake. No door ever shuts again, so nobody is caught.
      footings: {
        name: 'The footings', about: 'Straight walls, and no light at all.', ikind: 'cave', earth: 'selene_footings', walls: 'slabs', below: { name: 'The footings', enter: 'Black, and very straight. There are plates in the floor. Step on one.', tint: [6, 10, 20, 0.45], dark: ['rgba(1,2,6,0.93)', 92] }, cave: 1, fleeting: 1, at: [0, 0], top: 0, seed: 17, w: 30, h: 33, rim: 4, sight: [1, 1, 29, 33], stairs: [], streams: [], start: { x: 15, y: 28 },
        rects: [['.', 10, 3, 19, 8], ['.', 13, 9, 16, 16], ['.', 13, 17, 16, 17], ['.', 4, 18, 25, 21], ['.', 4, 5, 7, 17], ['.', 22, 5, 25, 17], ['.', 13, 22, 16, 30], ['#', 0, 0, 29, 32]],
        paths: [['stone', 2.2, [15, 31], [15, 4]], ['stone', 2.2, [4, 20], [26, 20]], ['stone', 2.2, [6, 20], [6, 5]], ['stone', 2.2, [24, 20], [24, 5]], ['stone', 3, [12, 6], [18, 6]]],
        kept: [['relic_6', 15, 4]], woods: [], things: [['sill', 14, 30], chest(18, 4), ['camp', 12, 6], ['bench', 11, 4], ['stock', 11, 7, { kind: 1 }], crystal(4, 5), crystal(25, 5, 1), ['rubble', 4, 17], ['rubble', 25, 14, { kind: 1 }], ['prints', 15, 9, { kind: 1 }], ['prints', 15, 11, { kind: 1 }]],
        ways: { out: { at: [14, 30, 15, 30], to: 'home', into: 'footings', out: [14, 28] } },
        rule: {
          halls: { near: { plate: [15, 25], lamps: [[13, 28], [16, 28], [13, 24]] }, cross: { plate: [15, 19], lamps: [[10, 18], [19, 18], [10, 21], [19, 21]] }, west: { plate: [6, 7], lamps: [[4, 14], [7, 11], [4, 8], [7, 16]] }, east: { plate: [23, 7], lamps: [[25, 11], [22, 9], [25, 17], [22, 14]] }, end: { plate: [15, 7], lamps: [[10, 3], [19, 3], [13, 12], [16, 14], [10, 8], [19, 8]] } },
          gates: [{ row: [13, 16, 22], by: ['near'] }, { row: [13, 16, 17], by: ['west', 'east'], says: 'Far off, stone goes down into stone.' }],
          tick({ R, x, y, stand, mem, say }) {
            for (const h in R.halls) { const { plate: [a, b], lamps } = R.halls[h]; if (!mem[h] && Math.abs(x - a - 0.5) < 0.7 && Math.abs(y - b - 0.5) < 0.7) { mem[h] = 1; const g = R.gates.find(g => g.says && g.by.includes(h) && g.by.every(q => mem[q])); if (g) say(g.says); else if (h === 'near') say('The plate gives. One by one, the lamps wake.'); } stand['plate_' + h] = [mem[h] ? 'ward_plate_lit' : 'ward_plate', a, b, {}]; lamps.forEach(([p, q], i) => { stand['lamp_' + h + i] = [mem[h] ? 'ward_lamp_lit' : 'ward_lamp', p, q, {}]; }); }
            R.gates.forEach(({ row: [a, b, y], by }, i) => { const open = by.every(q => mem[q]); for (let p = a; p <= b; p++) stand['gate_' + i + p] = [open ? 'ward_open' : 'ward_gate', p, y, {}]; });
          },
        },
      },
    },
  };
  // Stones in a ring round x, y, with gaps where a way goes in: [from, to] in radians.
  function rocksRound(x, y, a, b, gaps) { const l = []; for (let i = 0; i < 22; i++) { const q = i / 22 * Math.PI * 2 - 0.6; if (!gaps.some(([u, v]) => q > u && q < v)) l.push([i % 5 === 3 ? 'boulder' : 'moonrock', Math.round(x + Math.cos(q) * a), Math.round(y + Math.sin(q) * b), { kind: i % 3 }]); } return l; }
}
