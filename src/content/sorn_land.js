// sorn_land.js: Sorn as she is walked, and what else is hers alone. Data only; the fields are those of content/mira_land.js.
//
//   The journey: home with pad, farm and a small pool under palms (today's map, today's tile numbers) · the long wadi with the only bridge for a
//   mile · Sorn Town, a ring round its oasis, behind a clay wall. Green stands only at water. From town the red mesas with the Great Valve, south
//   of them the dunes where the fleet lies, then the bone flats, and from there the old caravan road back home; the wadi has a way to the dunes too.
//   North-east of home lies a shelf of dry land one can buy and build on, and behind it the wilds.
{
  const DRY = ['acacia', 'cactus', 'joshua', 'prickly', 'cactus'], STONES = ['banded', 'banded', 'prickly', 'cactus', 'joshua'], ROCK = ['banded'], OASIS = ['palm', 'palm', 'bush', 'fern'], LOW = ['sedge', 'pebbles', 'sedge'], LUSH = ['fern', 'wild', 'sedge', 'wild'], FRUIT = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Cactus fruit' } };
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }];
  const ore = (x, y, kind) => node('ore', x, y, 'ore', 'Ore', kind), rock = (x, y, kind) => node('banded', x, y, 'rock', 'Banded stone', kind), scrap = (x, y) => node('scrap', x, y, 'ore', 'Buried scrap'), sand = (x, y, kind) => node('drift', x, y, 'rubble', 'Sand', kind), dune = (x, y, kind, turn) => ['dune', x, y, { kind, turn }], low = (x, y, kind, turn) => ['dune_low', x, y, { kind, turn }];
  const around = (w, h, thick, pieces = STONES, room = 1.3) => [[-15, -15, w + 14, -1], [-15, h, w + 14, h + 14], [-15, 0, -1, h - 1], [w, 0, w + 14, h - 1]].map(r => [...r, thick, pieces, room]);
  // The mesas past the edges at the back: [x, y, height, radius, level it is cut off at]. Along y = 0 from x0 to x1, and along x = 0 from y0 to y1.
  const mesas = (x0, x1, y1) => [...Array.from({ length: Math.ceil((x1 - x0) / 11) }, (_, i) => [x0 + 4 + i * 11, [-8, -7, -9.5][i % 3], [7, 5.4, 9][i % 3], [7, 6, 8][i % 3], [4.6, 3.4, 5.6][i % 3]]), ...Array.from({ length: Math.ceil(y1 / 11) }, (_, i) => [[-8.5, -7, -9][i % 3], 3 + i * 11, [8, 5.6, 7][i % 3], [7.5, 6, 7][i % 3], [5.2, 3.2, 4.2][i % 3]])];
  LANDS.sorn = {
    lay: 1, home: 'home', wilds: { seed: 3307, at: [122, -44], from: { area: 'shelf', way: 'north', x: 31 }, shut: [[-3, 0, -1, 2]] },
    caves: { cave: { grows: [['pebbles', 'prickly'], 0.07] } },
    shots: {
      square: [['home', 110, 78, 'farmhouse', 'your house'], ['wadi', 12, 41, 'parapet', 'the bridge'], ['town', 32, 47, 'town_gate', 'the town gate'], ['town', 32, 38, 'palm', 'the oasis'], ['town', 36, 23, 'hall', 'the Town Hall']],
      find: [['home', 113, 79, 'ship', 'your ship'], ['home', 112, 87, 'camp', 'an old camp'], ['home', 103, 94, 'f_home_100_92', 'the chest there'], ['home', 92, 95, 's_88_94', 'a capsule'], ['home', 88, 94, 'door_cave1', 'a cave']],
    },
    pastimes: {   // one thing more to do at each landmark: game/land_marks.js
      lm_sorn_ship: { do: 'climb', ask: 'Climb the rope to the engines', verb: 'climb', hint: 'Tap to come down', done: 'From up here the dunes have rows. Every one of them is a ship.', gives: { ore: 3 }, view: [0.6, 40], way: [[46, -8], [62, -26], [80, -94], [84, -150], [94, -166]] },
      lm_sorn_valve: { do: 'light', ask: 'Turn the great wheel', verb: 'turn', hint: 'Tap: every turn lets out more water', done: 'It runs over, cold and clear, and will until morning. The palms get a rinse.', gives: { melon: 3 }, voice: 'stone', look: 'jet', turn: 1.4, col: '#bff0f8', lamps: [[18, -44, 0.6, -20], [-2, -76, 0.7, -46], [116, -14, 0.8, 34], [54, -132, 1.5]] },
      lm_sorn_arch: { do: 'pass', ask: 'Pass under it, for luck', verb: 'pass under', hint: '', done: 'The wind takes hold of the flags and lets go again. That is the luck, they say.', gives: { credits: 50 }, voice: 'bone', gate: [33, 34], to: [33, 32], wind: [30, -90], col: ['#f4e3bd', '#d8672f', '#4f9088', '#e8b83c'], lamps: [[-28, -30], [-40, -90], [-50, -150], [-30, -205], [30, -215], [90, -190], [100, -120], [98, -60], [92, 0]] },
      lm_sorn_bones: { do: 'play', ask: 'Knock on the ribs', verb: 'play', hint: 'Tap the ribs', done: 'Each rib has its own note. Whatever it was, it must have hummed when it walked.', gives: { stone: 4 }, n: 6, voice: 'bone', col: '#fff0cc', notes: [[19, -100], [72, -131], [122, -83], [44, -168], [104, -176], [154, -107]] },
    },
    areas: {
      // Today's map. Of the old village only the farm is left here, and Tarq by his pad; the road goes north, to the wadi.
      home: {
        name: 'Home', pave: [], at: [0, 0], w: 176, h: 128, seed: 21, rim: 16, sight: [-12, -14, 181, 134], start: { x: 110, y: 78 }, top: 1.5,
        rects: [['^', 82, 86, 93, 89], ['^', 84, 84, 90, 85], ['^', 0, 22, 5, 66], ['^', 0, 0, 28, 5], ['^', 46, 0, 136, 4]], stairs: [], peaks: mesas(-2, 26, 0).concat(mesas(48, 134, 0), mesas(0, 0, 44).map(([x, y, ...q]) => [x, y + 24, ...q])),
        streams: [[2.3, [85.4, 66.4], [89.4, 65.4]], [1.2, [89.4, 65.4], [91.6, 63.4]]],
        paths: [
          ['dirt', 3.4, [110, 78], [113, 78]], ['dirt', 0.95, [110, 76], [106.6, 73], [103.4, 72.6]], ['dirt', 1.1, [106.4, 73], [106.6, 66], [99, 60], [90, 50], [72, 45.6], [60, 30], [44, 14], [37.5, 4], [37.5, -16]], ['dirt', 0.8, [96.6, 72], [97, 66], [99, 60.4]],
          ['dirt', 0.9, [111.5, 80], [113, 87], [110, 92], [102, 95], [94, 95.4], [88, 93], [87, 91.4]], ['dirt', 0.8, [109, 92.6], [105, 98], [104.4, 106]], ['dirt', 0.9, [112, 76], [119, 66], [131, 48], [141, 24], [144.5, 0], [144.5, -16]], ['dirt', 0.7, [131, 48.4], [131.6, 62]],
          ['dirt', 0.9, [-16, 15.5], [6, 15.5], [22, 19], [40, 21], [52, 22]], ['dirt', 0.6, [97, 63.6], [92, 68.2], [87, 69.6]],
        ],
        ways: { north: { at: [36, 0, 38, 0], to: 'wadi', into: 'south', out: [37, 3] }, shelf: { at: [143, 0, 145, 0], to: 'shelf', into: 'south', out: [144, 3] }, west: { at: [0, 14, 0, 16], to: 'flats', into: 'home', out: [3, 15] } },
        bare: [[70, 45, 101, 70], [106, 82, 127, 98], [100, 62, 111, 77], [89, 71, 91, 77], [66, 90, 74, 97], [109, 44, 117, 52], [109, 79, 114, 79], [103, 77, 111, 81], [112, 79, 113, 81], [90, 44, 101, 62], [80, 82, 118, 97], [141, 0, 147, 30], [112, 60, 124, 74], [126, 40, 136, 52], [0, 0, 12, 22], [12, 6, 56, 26], [30, 0, 66, 38], [56, 24, 76, 50], [136, 66, 146, 74], [122, 102, 132, 110]],
        kept: [['farmhouse', 103, 71], ['barn', 111, 70], ['e0', 100, 69], ['e1', 107, 69], ['e2', 90, 73], ['e5', 104, 79], ['e6', 98, 68, { turn: 1 }], ['e33', 117, 83], ['s_88_94', 90, 94], ['door_cave1', 87, 90], ['h1', 92, 60, { piece: 'cottage_2', turn: 1 }], ['h3', 119, 75, { piece: 'cottage_1' }], ['relic_0', 103, 64], ['relic_3', 31, 10], ['s_20_15', 15, 12]],
        things: [
          ['bench', 105, 72, { find: { kind: 'thing', act: 'sit', name: 'The clay bench by your door', does: 'sit', text: 'The wall behind it keeps the wind off.' } }], ['flowers', 105, 70], ['jars', 101, 70], ['lamp', 110, 74], ['lamp', 105, 67], ['stock', 109, 70, { kind: 1 }], ['stock', 117, 77, { kind: 2 }], ['stock', 109, 81, { kind: 0 }], sign(105, 61, '↖ The long wadi, Sorn Town   ↗ The shelf   ↓ Old road'), ['lamp', 97, 62], ['lamp', 91, 47], ['lamp', 80, 50], ['lamp', 69, 40], ['lamp', 61, 27], ['lamp', 47, 20], ['lamp', 40, 5], ['bench', 66, 34, { turn: 1 }], ['jars', 56, 21], ['camp', 50, 27], ['palm', 40, 14, { kind: 0 }], ['palm', 43, 9, { kind: 1 }],
          ['palm', 83, 64, { kind: 0 }], ['palm', 87, 62, { kind: 1 }], ['palm', 92, 66, { kind: 0 }], ['palm', 82, 68, { kind: 1 }], ['bush', 85, 63], ['fern', 88, 69], ['wild', 84, 69], ['bench', 91, 68], ['jars', 94, 60], ['flowers', 94, 59], ['hay', 92, 57],
          ['camp', 114, 85], ['stump', 116, 86], chest(100, 92), scrap(97, 97), ['lamp', 89, 92], rock(84, 91, 1), low(118, 90, 1), dune(98, 88, 0), low(73, 88, 0), dune(126, 72, 1), dune(121, 50, 0), low(135, 36, 1), dune(150, 14, 0), dune(74, 26, 0), dune(96, 38, 1), low(58, 40, 1), dune(40, 34, 0), dune(20, 28, 1), low(28, 14, 0), dune(56, 12, 1), low(82, 56, 1), dune(134, 84, 0), dune(60, 74, 1), low(100, 110, 1), dune(120, 114, 0),
          sign(54, 25, '← The bone flats   ↑ The long wadi, Sorn Town   Home and pad ↘'),
          ['jump_gate', 103, 58, { find: { kind: 'gate', id: 'jump_gate', name: 'Jump gate', about: 'The sand has buried it nine times. The wind digs it out again.' } }],   // last: the dice of a thing hang on its place in the list
          ['sign', 95, 70, { find: { kind: 'sign', id: 'field_sign', field: 1, name: 'Your land' } }],
        ],
        spots: { 6: [[116, 81], [113, 74], [108, 80]] },
        clear: [[100, 62, 118, 84], [91, 71, 100, 78], [94, 55, 98, 64], [80, 61, 95, 71], [82, 90, 96, 98], [109, 82, 118, 91], [48, 18, 60, 30]],
        woods: [[70, 44, 101, 60, 0.05, DRY, 1.5], [80, 60, 95, 71, 0.4, LUSH, 0.2], [80, 60, 95, 71, 0.45, ['reeds']], [82, 84, 93, 89, 0.3, ['banded', 'cactus', 'prickly'], 0.4], [0, 0, 136, 4, 0.12, STONES, 0.8], [0, 22, 5, 66, 0.12, STONES, 0.8], ...around(176, 128, 0.14), [4, 4, 171, 124, 0.035, ['sedge', 'pebbles', 'sedge'], 0.4], [2, 8, 172, 124, 0.022, DRY, 1.6]],
      },
      // The long wadi: a dry river as wide as a street, a trickle left in the middle of it, and the bridge over both.
      wadi: {
        name: 'The long wadi', about: 'A river sleeps here. Mind the bridge.', at: [30, -90], w: 66, h: 90, seed: 22, rim: 16, sight: [-12, -14, 76, 100], top: 2,
        rects: [['^', 0, 0, 18, 20], ['^', 19, 0, 30, 9], ['^', 31, 0, 50, 4], ['=', 11, 35, 14, 41]], stairs: [], peaks: mesas(-4, 50, 22),
        streams: [[0.75, [7, 38], [13, 38.4], [24, 37], [38, 39.6], [52, 38], [66, 41], [82, 42]]],
        paths: [
          ['dirt', 1.1, [7.5, 106], [7.5, 86], [10, 72], [8, 58], [12.8, 45], [12.8, 34], [20, 30], [32, 24.6], [45, 12.4], [57, 5], [58.5, 2], [58.5, -16]], ['dirt', 3.2, [16.4, 38], [24, 37.2], [38, 39.6], [52, 38.2], [66, 41.2], [82, 42.2]], ['dirt', 0.9, [-16, 27.5], [4, 27.5], [10, 29.6], [13, 33]],
          ['dirt', 0.7, [26.5, 21.6], [27, 26.6]], ['dirt', 0.7, [33, 24.4], [44, 28], [51, 25]], ['dirt', 0.7, [38.5, 13.4], [38.5, 18.6]], ['dirt', 0.6, [9.6, 63], [20, 62], [27, 66]],
        ],
        ways: { south: { at: [6, 89, 8, 89], to: 'home', into: 'north', out: [7, 86] }, north: { at: [57, 0, 59, 0], to: 'town', into: 'south', out: [58, 3] }, west: { at: [0, 26, 0, 28], to: 'dunes', into: 'east', out: [3, 27] } },
        wayside: [[38, 11, 0]], lot: 5, clear: [[34, 7, 43, 16], [23, 17, 30, 25], [23, 60, 33, 70]],
        kept: [['h4', 26, 20, { piece: 'cottage_3' }], ['relic_1', 48, 31]], spots: { 7: [[29, 23], [38, 28], [24, 26]] },
        things: [
          ['parapet', 10, 40, { turn: 1 }], ['parapet', 15, 40, { turn: 1 }], ['lamp', 9, 45], ['lamp', 16, 33], ['lamp', 11, 56], ['lamp', 6, 68], ['lamp', 10, 81], ['lamp', 29, 28], ['lamp', 42, 13], ['lamp', 54, 9], sign(15, 46, '↑ Sorn Town, over the bridge   ↓ Home'), sign(9, 32, '← The shipgrave   Sorn Town →'),
          ...[[37, 25], [40, 25], [43, 25], [38, 30], [41, 30], [36, 28], [45, 31], [46, 26]].map(([x, y]) => ['prickly', x, y, FRUIT]), ['jars', 23, 20], ['flowers', 28, 22], ['bench', 23, 24], ['stock', 31, 20, { kind: 1 }],
          rock(54, 21, 0), rock(56, 24, 1), rock(53, 27, 0), ore(58, 21), ore(59, 25, 1), rock(60, 29, 1), chest(61, 23), ['palm', 9, 36, { kind: 0 }], ['palm', 18, 33, { kind: 1 }], ['palm', 27, 33, { kind: 1 }], ['palm', 44, 35, { kind: 0 }], ['palm', 20, 43, { kind: 0 }], ['palm', 34, 44, { kind: 1 }], ['palm', 5, 42, { kind: 1 }], ['stump', 40, 45], scrap(24, 41), scrap(47, 42),
          ['pit', 27, 65], ['camp', 25, 68], ['jars', 30, 67], chest(56, 80), dune(24, 54, 0), low(18, 78, 1), dune(40, 60, 1), low(17, 50, 0), dune(52, 52, 0), low(56, 14, 1), dune(38, 80, 0), low(32, 72, 1), dune(54, 70, 1), low(3, 74, 0),
        ],
        woods: [...around(66, 90, 0.16), [0, 0, 18, 20, 0.14, STONES, 0.8], [19, 0, 50, 9, 0.14, STONES, 0.8], [50, 18, 62, 31, 0.12, ['banded', 'banded', 'prickly'], 0.9], [16, 44, 65, 89, 0.04, DRY, 1.5], [0, 42, 16, 89, 0.03, DRY, 1.8], [5, 32, 65, 44, 0.35, ['reeds']], [5, 32, 65, 44, 0.12, LUSH, 0.3], [0, 5, 65, 89, 0.09, LOW, 0.4]],
      },
      // A ring round the only deep water for a day's ride, and everybody who lives by it. The spring falls out of the mesa and runs under the street.
      town: {
        name: 'Sorn Town', pave: [0, 1], at: [56, -158], w: 62, h: 68, seed: 23, rim: 16, sight: [-12, -16, 72, 78], top: 1.8, outlook: [21.5, 7, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 61, 7], ['^', 0, 8, 46, 11], ['^', 0, 12, 29, 13], ['^', 0, 14, 11, 24], ['^', 0, 25, 8, 33], ['=', 24, 20, 28, 24]], stairs: [[20, 10, 22, 13]],
        peaks: [...mesas(-2, 62, 34), [14, -13, 13, 11, 8], [38, -15, 12, 10, 7.4]], falls: [[25, 27, 14, 0, 1.8], [25.2, 26.8, -1.2, 1.8, 4]],
        streams: [[0.95, [26, -7], [26.3, 4], [26, 14.4]], [1.5, [26, 15.4], [26, 16]], [0.8, [26, 16], [26, 25], [29, 28.6]], [2.7, [29.6, 30.4], [32.6, 29.4]]],
        paths: [
          ['dirt', 1.3, [23, 22], [39.5, 22], [41, 24], [41, 36], [39.5, 38], [24.5, 38], [23, 36], [23, 22]], ['dirt', 1.1, [32.5, 38], [32.5, 51]], ['dirt', 1.1, [32.5, 51], [32.5, 84]], ['dirt', 1.1, [-16, 47.5], [12, 47.5], [20, 44], [24.6, 38]],
          ['stone', 1, [33.5, 21], [33.5, 18.6]], ['dirt', 0.9, [20.6, 29.5], [23, 29.5]], ['dirt', 0.9, [40, 21.6], [41.5, 18.6]], ['dirt', 0.9, [18.5, 36.6], [23, 36.6]], ['stone', 0.8, [23, 22], [21.5, 18], [21.5, 13]], ['dirt', 0.7, [21.5, 10.6], [21.5, 5.4]], ['dirt', 0.7, [27.6, 45.5], [32.5, 46]], ['dirt', 0.6, [15.5, 44.4], [15.5, 46.6]], ['dirt', 0.8, [41, 30], [46, 31]],
        ],
        ways: { south: { at: [31, 67, 33, 67], to: 'wadi', into: 'north', out: [32, 64] }, west: { at: [0, 46, 0, 48], to: 'mesas', into: 'east', out: [3, 47] } },
        kept: [
          ['hall', 33, 18], ['guild', 19, 30, { turn: 1 }], ['cantina', 41, 18], ['h6', 18, 35], ['h2', 15, 42, { piece: 'cottage_3' }], ['h5', 26, 46, { piece: 'cottage_1', turn: 1 }], ['town_stall', 45, 34], ['relic_4', 14, 10],
          ['town_lamps', 36, 40], ['town_lamps_1', 21, 40], ['town_lamps_2', 43, 26], ['town_lamps_3', 21, 25], ['town_lamps_4', 37, 24],
        ],
        spots: { 1: [[20, 37], [22, 34]], 2: [[22, 31], [21, 28]], 3: [[34, 20], [37, 21]], 4: [[27, 35], [36, 34], [31, 39], [30, 22]], 5: [[17, 45], [25, 41], [38, 37]], 8: [[29, 47], [40, 28], [30, 42]] },
        things: [
          ['lamp', 31, 36], ['lamp', 36, 35], ['lamp', 39, 30], ['lamp', 43, 29], ['lamp', 21, 33], ['lamp', 31, 20], ['lamp', 19, 42],   // light in the middle of the town
          ['parapet', 23, 23, { kind: 0 }], ['well', 38, 35, { find: { kind: 'well', name: 'Plaza Well' } }], ['slab', 26, 33, { find: { kind: 'chest', id: 'f_town_slab', name: 'A loose slab' } }],
          ['palm', 27, 26, { kind: 0 }], ['palm', 35, 26, { kind: 1 }], ['palm', 37, 29, { kind: 0 }], ['palm', 26, 30, { kind: 1 }], ['palm', 30, 35, { kind: 0 }], ['palm', 36, 32, { kind: 1 }], ['palm', 32, 25, { kind: 0 }], ['bush', 34, 34], ['bush', 28, 34], ['bench', 33, 35], ['bench', 37, 26, { turn: 1 }], ['flowers', 29, 25], ['flowers', 34, 33],
          ['town_gate', 32, 51, { kind: 0 }], ['town_gate', 11, 47, { kind: 1, turn: 1 }], ...[[27, 1], [22, 0], [17, 1], [37, 0], [42, 1], [47, 0]].map(([x, kind]) => ['town_wall', x, 51, { kind }]), ...[[41, 0], [36, 1]].map(([y, kind]) => ['town_wall', 11, y, { kind, turn: 1 }]), ...[[48, 0], [43, 1], [38, 0], [33, 1], [28, 0]].map(([y, kind]) => ['town_wall', 50, y, { kind, turn: 1 }]),
          ['lamp', 30, 53], ['lamp', 35, 48], ['lamp', 30, 41], ['lamp', 39, 40], ['lamp', 24, 26], ['lamp', 43, 21], ['lamp', 14, 46], ['lamp', 24, 11], ['bench', 19, 6, { turn: 1 }], sign(35, 54, '↑ Sorn Town   ↓ The wadi, home', 'Town sign'), sign(35, 41, 'Guild ↖   Town Hall ↑   Cantina ↗   ← The mesas'),
          ['jars', 21, 27], ['jars', 38, 18], ['jars', 28, 43], ['jars', 45, 18], ['stock', 21, 32, { kind: 1 }], ['stock', 38, 16, { kind: 2 }], ['workbench', 20, 39], ['stock', 15, 36, { kind: 0 }], ['van', 45, 38], ['pickup', 45, 46], ['palm', 37, 48, { kind: 0 }], ['palm', 28, 49, { kind: 1 }], ['stock', 35, 45, { kind: 2 }], ['jars', 30, 46], ['flowers', 35, 43], ['palm', 43, 41, { kind: 1 }], ['palm', 45, 27, { kind: 0 }], ['bench', 43, 33, { turn: 1 }], ['jars', 23, 40], ['hay', 47, 42], ['hay', 48, 43], ['flowers', 13, 44], ['flowers', 36, 18], ['stock', 42, 45, { kind: 1 }], low(42, 55, 1), low(22, 56, 0), dune(44, 64, 0), dune(20, 65, 1), ['lamp', 35, 60], ['lamp', 30, 65], ['palm', 27, 58, { kind: 1 }], ['palm', 37, 63, { kind: 0 }], dune(54, 40, 0, 1), chest(8, 8),
        ],
        clear: [[28, 16, 39, 21], [16, 26, 22, 40], [39, 15, 46, 21], [20, 15, 30, 21], [12, 39, 19, 47], [22, 42, 31, 50], [26, 52, 38, 67]],
        woods: [
          ...around(62, 68, 0.15), [0, 0, 61, 11, 0.14, STONES, 0.8], [0, 12, 8, 33, 0.18, STONES, 0.8], [25, 25, 38, 36, 0.5, LUSH, 0.2], [24, 14, 38, 36, 0.5, ['reeds']], [43, 21, 49, 49, 0.06, ['palm', 'bush', 'prickly'], 1.3], [13, 48, 30, 50, 0.1, ['bush', 'prickly'], 0.9],
          [51, 12, 61, 67, 0.06, DRY, 1.4], [1, 52, 61, 67, 0.05, DRY, 1.4], [23, 14, 29, 21, 0.3, LUSH, 0.2], [0, 8, 61, 67, 0.05, LOW, 0.4],
        ],
      },
      // Red rock in steps, the hall at its foot, and at the end of the road the valve that keeps the desert's last water, still being turned.
      mesas: {
        name: 'The red mesas', about: 'You can hear water, and no river.', at: [2, -150], w: 54, h: 52, seed: 5, rim: 16, sight: [-12, -16, 64, 62], top: 2.2, outlook: [16.5, 9, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 53, 6], ['^', 0, 7, 32, 9], ['^', 0, 10, 20, 13], ['^', 0, 14, 10, 25], ['^', 0, 26, 5, 33]], stairs: [[15, 10, 17, 13]], peaks: [...mesas(-3, 54, 34), [10, -14, 12, 10, 8], [44, -13, 11, 10, 7]],
        streams: [[2.1, [24.5, 26.4], [29, 25.6]], [0.7, [29, 26], [34, 29], [36, 33]]],
        paths: [['dirt', 0.9, [70, 39.5], [50, 39.5], [40, 37], [31, 35], [20, 41], [9.5, 47], [9.5, 68]], ['dirt', 0.9, [31, 35], [22, 32], [18.6, 24], [16.5, 17.6], [16.5, 13]], ['dirt', 0.6, [16.5, 10.6], [16.5, 6]], ['dirt', 0.8, [40, 37], [41.5, 28], [41.5, 13.6]], ['dirt', 0.7, [21, 30], [31, 30.4], [33, 33.4]]],
        ways: { east: { at: [53, 38, 53, 40], to: 'town', into: 'west', out: [50, 39] }, south: { at: [8, 51, 10, 51], to: 'dunes', into: 'north', out: [9, 48] } },
        kept: [['lm_sorn_valve', 27, 22], ['door_ruin1', 41, 12], ['relic_2', 12, 11]],
        things: [
          ['palm', 21, 26, { kind: 0 }], ['palm', 33, 25, { kind: 1 }], ['palm', 23, 29, { kind: 1 }], ['palm', 31, 28, { kind: 0 }], ['bush', 21, 24], ['bush', 33, 28], ['bench', 26, 31], ['bench', 14, 7, { turn: 1 }], ['lamp', 19, 27], ['lamp', 43, 36], ['lamp', 43, 16], ['lamp', 14, 12], sign(33, 38, 'Sorn Town →   ↖ The valve   ↓ The dunes'),
          ore(47, 10), ore(49, 12, 1), rock(46, 14, 1), rock(36, 12, 0), rock(8, 36, 1), rock(10, 38, 0), node('crystals', 50, 8, 'crystal', 'Crystal'), chest(48, 45), chest(27, 4), ['stump', 38, 44], ['old_wreck', 45, 27], dune(28, 49, 0), low(37, 45, 1), low(48, 32, 0),
        ],
        clear: [[21, 18, 34, 31], [37, 10, 45, 17], [45, 43, 51, 47]],
        woods: [...around(54, 52, 0.16), [0, 0, 53, 9, 0.15, STONES, 0.8], [0, 10, 10, 33, 0.18, STONES, 0.8], [20, 22, 35, 31, 0.5, LUSH, 0.2], [19, 21, 38, 35, 0.5, ['reeds']], [36, 7, 53, 34, 0.07, STONES, 1.2], [2, 34, 53, 51, 0.06, DRY, 1.4], [0, 7, 53, 51, 0.05, LOW, 0.4]],
      },
      // Sand, and out of it fins. The hull whose stern stands open can be walked into.
      dunes: {
        name: 'The shipgrave', about: 'Every dune here has a ship in it.', at: [-28, -98], w: 58, h: 58, seed: 47, rim: 16, sight: [-12, -14, 68, 68], top: 1.6, outlook: [12.5, 4, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 18, 7], ['^', 0, 8, 8, 16], ['^', 47, 0, 57, 4]], stairs: [[11, 4, 13, 7]], peaks: mesas(-3, 18, 18).concat(mesas(48, 58, 0)), streams: [],
        paths: [['dirt', 0.9, [74, 35.5], [54, 35.5], [44, 39], [33, 38], [22, 45], [17.5, 52], [17.5, 74]], ['dirt', 0.9, [39.5, -16], [39.5, 6], [37, 14], [37, 27], [33, 38]], ['dirt', 0.8, [37, 27], [44.8, 26.6], [44.8, 24]], ['dirt', 0.7, [38.6, 10], [22, 12], [12.5, 11], [12.5, 7]], ['dirt', 0.7, [26, 42], [17, 37], [16, 33]], ['dirt', 0.7, [36.6, 22], [30, 22.6]]],
        ways: { east: { at: [57, 34, 57, 36], to: 'wadi', into: 'west', out: [54, 35] }, north: { at: [38, 0, 40, 0], to: 'mesas', into: 'south', out: [39, 3] }, south: { at: [16, 57, 18, 57], to: 'flats', into: 'north', out: [17, 54] }, hold: { at: [44, 23, 45, 23], to: 'hold', into: 'out', out: [44, 24] } },
        kept: [['lm_sorn_ship', 28, 20], ['door_wreck1', 15, 32], ['relic_5', 48, 52]],
        things: [
          ['hull_rib', 36, 7, { kind: 0 }], ['hull_rib', 42, 6, { kind: 1 }], ['hull_rib', 35, 10, { kind: 1 }], ['hull_rib', 40, 15, { kind: 0 }], ['hull_rib', 31, 41, { kind: 1 }], ['hull_rib', 28, 39, { kind: 0 }], ['hull_rib', 29, 44, { kind: 1 }], ['hull_rib', 26, 41, { kind: 0 }], ['hull_rib', 24, 43, { kind: 1 }], ['hull_rib', 20, 41, { kind: 0 }], ['hull_rib', 35, 28, { kind: 0 }], ['hull_rib', 39, 33, { kind: 1 }], ['hull_rib', 51, 33, { kind: 0 }], ['hull_rib', 47, 34, { kind: 1 }], ['hull_rib', 14, 54, { kind: 1 }], ['hull_rib', 20, 55, { kind: 0 }], ['hull_rib', 30, 14, { kind: 1 }], ['hull_rib', 24, 14, { kind: 0 }], ['hull_rib', 26, 10, { kind: 1 }], ['hull_rib', 16, 42, { kind: 1 }], ['ship_fin', 34, 4, { kind: 0 }], ['ship_fin', 43, 38, { kind: 0 }], ['ship_fin', 22, 9, { kind: 1 }], ['ship_fin', 23, 50, { kind: 1 }], ['old_wreck', 37, 41], ['old_wreck', 41, 4], ['old_wreck', 14, 52], ['stock', 31, 36, { kind: 2 }], ['stock', 24, 40, { kind: 0 }], ['jars', 34, 25], ['jars', 52, 38], low(33, 31, 1),   // along the roads
          ['hull_mouth', 44, 23], ['ship_fin', 22, 31, { kind: 0 }], ['ship_fin', 51, 44, { kind: 1 }], ['ship_fin', 9, 24, { kind: 1 }], ['ship_fin', 41, 52, { kind: 0 }], ['ship_fin', 50, 11, { kind: 0, turn: 1 }], dune(20, 17, 0), dune(43, 33, 1), dune(28, 54, 0), dune(9, 44, 1), dune(50, 31, 0), dune(50, 17, 1), dune(8, 30, 0), dune(33, 49, 1), low(26, 26, 0), ['ship_fin', 32, 45, { kind: 0 }], ['ship_fin', 26, 38, { kind: 1 }], ['ship_fin', 52, 23, { kind: 1 }], ['ship_fin', 14, 48, { kind: 0 }], ['ship_fin', 29, 5, { kind: 1 }], ['old_wreck', 40, 45], ['old_wreck', 21, 23], ['hull_rib', 33, 16, { kind: 1 }], ['hull_rib', 35, 18, { kind: 0 }], ['hull_rib', 41, 36, { kind: 1 }], ['hull_rib', 24, 49, { kind: 0 }], ['hull_rib', 48, 38, { kind: 0 }], ['hull_rib', 12, 40, { kind: 1 }], ['camp', 47, 41], ['stock', 40, 42, { kind: 1 }], low(10, 53, 1), low(26, 9, 1), low(46, 9, 0),
          ['lamp', 39, 29], ['lamp', 47, 26], ['lamp', 41, 11], ['lamp', 52, 38], ['lamp', 20, 52], ['lamp', 14, 9], ['bench', 10, 2, { turn: 1 }], sign(36, 41, '↑ The waiting ship   ↗ The open hull   ↙ The bone flats   The wadi →'), scrap(41, 26), scrap(49, 25), scrap(30, 28), scrap(13, 35), scrap(27, 49), chest(53, 11), ['stock', 42, 25, { kind: 2 }],
        ],
        clear: [[24, 17, 34, 23], [39, 20, 49, 28], [11, 28, 19, 36], [45, 50, 51, 54]],
        woods: [...around(58, 58, 0.1, ['banded', 'cactus', 'joshua']), [0, 0, 18, 7, 0.12, STONES, 0.8], [0, 8, 8, 16, 0.14, STONES, 0.8], [42, 0, 57, 4, 0.14, STONES, 0.8], [1, 9, 56, 56, 0.02, ['cactus', 'joshua', 'banded', 'prickly'], 1.4], [1, 9, 56, 56, 0.08, LOW, 0.4]],
      },
      // The hold of a Warden ship that lies on her side and nose down. Its rule: the deck slopes to the bow, sand has to be dug out of every
      // door, and the sun wanders over the holes above: only where it stands is it bright.
      hold: {
        name: 'The buried ship', about: 'She lies aslant. Light comes in where her deck is broken.', ikind: 'cave', below: { name: 'The buried ship', enter: 'The deck slopes down to the bow. Dig the sand out of her doors, and follow the light.', tint: [12, 8, 16, 0.42] }, earth: 'sorn_cave', walls: 'plates', cave: 1, fleeting: 1, at: [0, 0], top: 0, seed: 9, w: 44, h: 25, rim: 4, sight: [1, 1, 43, 25], stairs: [], start: { x: 9.5, y: 21 },
        rows: [
          '############################################', '############################################', '############################################', '############################################',
          '############################################', '#####################.......##......########', '##########........##.......##......##.....##', '##########........##.......##......##.....##',
          '#########........##...............##.....###', '#########........##...............##.....###', '########........##.......##......##.....####', '########.................##.............####',
          '########.................##.............####', '#######........##.......##......##.....#####', '#######........##.......##......############', '######........##.......##......#############',
          '######........##.......#####################', '#####.........#####.########################', '########....#######.########################', '########....#####......#####################',
          '#######......####......#####################', '#######......####......#####################', '#######.....################################', '#########..#################################',
          '############################################',
        ],
        streams: [], paths: [['stone', 0.9, [9, 24], [10, 19], [13, 12], [22, 11.5], [30, 10.5], [38, 8]]], woods: [], kept: [['relic_6', 39, 6]],
        things: [
          ['sill', 9, 23], ['deck_light', 8, 20], ['deck_light', 11, 18], ['stock', 7, 21, { kind: 1 }], sand(17, 11, 0), sand(17, 12, 1), sand(26, 8, 1), sand(26, 9, 0), sand(34, 11, 0), sand(34, 12, 1), sand(19, 18, 1),
          ['hull_rib', 6, 16, { kind: 0 }], ['hull_rib', 8, 12, { kind: 0 }], ['hull_rib', 10, 7, { kind: 1 }], ['hull_rib', 16, 15, { kind: 0 }], ['hull_rib', 20, 5, { kind: 1 }], ['hull_rib', 25, 14, { kind: 0 }], ['hull_rib', 29, 5, { kind: 1 }], ['hull_rib', 35, 10, { kind: 0 }],
          sand(13, 7, 0), sand(16, 8, 1), scrap(11, 15), sand(21, 15, 0), scrap(23, 6), scrap(18, 13), sand(32, 6, 1), scrap(32, 13), sand(27, 15, 0), scrap(39, 11), node('crystals', 40, 7, 'crystal', 'Crystal', 1), node('crystals', 17, 21, 'crystal', 'Crystal'), chest(21, 20), chest(40, 9), ['stock', 22, 19, { kind: 2 }],
          ['deck_light', 15, 10], ['deck_light', 23, 13], ['deck_light', 31, 9], ['deck_light', 37, 12],
        ],
        ways: { out: { at: [9, 23, 10, 23], to: 'dunes', into: 'hold', out: [9, 21] } },
        rule: {
          up: 0.8, down: 1.1,   // she lies nose down: towards the stern it is uphill
          holes: [[11, 11, 5, 9.5, 'Morning light. Someone scratched the days into the deck here: they waited a long time.'], [20, 9, 9.5, 13, 'The noon sun stands right over you. The dust in it never settles.'], [30, 8, 13, 17, 'Afternoon light on a row of bunks. Every blanket is folded.'], [38, 8, 17, 21.5, 'The last light reaches the bow. A ring is cut there, with a gap at the top.']],
          tick({ R, hour, x, y, go, stand, mem, say }) { go[0] *= go[0] < 0 ? R.up : R.down; R.holes.forEach(([a, b, from, to, text], i) => { const sun = hour >= from && hour < to; stand[i] = [sun ? 'daylight' : 'moonlight', a, b, {}]; if (sun && !mem[i] && Math.hypot(a + 0.5 - x, b + 0.5 - y) < 0.9) { mem[i] = 1; say(text); } }); },
        },
      },
      // Flat as a table, white with old salt. The caravans still go through the gate, for luck.
      flats: {
        name: 'The bone flats', about: 'Something enormous grazed here once.', at: [-56, -40], w: 56, h: 64, seed: 41, rim: 16, sight: [-12, -14, 66, 74], top: 1.6,
        rects: [['^', 0, 0, 38, 5], ['^', 0, 6, 24, 8], ['^', 0, 9, 6, 26]], stairs: [], peaks: mesas(-3, 38, 28), streams: [],
        paths: [['dirt', 0.9, [45.5, -16], [45.5, 6], [40, 18], [33.5, 30], [33.5, 42], [40, 52], [48, 55.5], [72, 55.5]], ['dirt', 0.8, [33.5, 38], [24, 39], [15, 32], [13.5, 14]], ['dirt', 0.7, [23, 39], [16, 46], [18, 54]]],
        ways: { north: { at: [44, 0, 46, 0], to: 'dunes', into: 'south', out: [45, 3] }, home: { at: [55, 54, 55, 56], to: 'home', into: 'west', out: [52, 55] } },
        kept: [['lm_sorn_arch', 33, 34], ['lm_sorn_bones', 23, 34], ['door_cave2', 13, 12], ['relic_7', 48, 24]],
        things: [
          ['lamp', 48, 4], ['lamp', 37, 26], ['lamp', 31, 45], ['lamp', 16, 16], ['lamp', 47, 58], ['camp', 18, 56], chest(21, 57), ['stump', 16, 57], sign(33, 47, '↑ The windgate, the shipgrave   ↘ The old road home   ← The long bones'), ['bench', 27, 41],
          rock(44, 22, 0), rock(47, 19, 1), ore(51, 19), ore(52, 22, 1), scrap(8, 46), scrap(44, 60), node('crystals', 9, 30, 'crystal', 'Crystal'), chest(53, 12), ['bones', 39, 25, { kind: 1 }], ['bones', 29, 45, { kind: 0 }], ['bones', 37, 38, { kind: 1 }], ['bones', 19, 24, { kind: 0 }], ['bones', 43, 56, { kind: 0 }], ['bones', 49, 10, { kind: 0 }], ['bones', 21, 47, { kind: 1 }], ['bones', 11, 22, { kind: 1 }], ['bones', 49, 36, { kind: 0 }], ['bones', 35, 58, { kind: 1 }], ['cactus', 38, 45, { kind: 0 }], ['joshua', 43, 49], ['prickly', 31, 41], ['cactus', 29, 22, { kind: 1 }], low(46, 34, 0), dune(10, 54, 1), low(30, 54, 1), dune(48, 46, 0), low(31, 18, 1), low(22, 50, 0), dune(22, 20, 0),
        ],
        clear: [[17, 26, 28, 37], [9, 10, 17, 18], [15, 52, 23, 60], [45, 21, 51, 27], [29, 30, 38, 39]],
        woods: [...around(56, 64, 0.14), [0, 0, 38, 8, 0.14, STONES, 0.8], [0, 9, 6, 26, 0.16, STONES, 0.8], [2, 9, 54, 62, 0.034, ['joshua', 'cactus', 'banded', 'prickly'], 1.3], [0, 6, 55, 63, 0.09, ['pebbles', 'sedge', 'sedge'], 0.4]],
      },
      // A shelf of dry land beside home, with a thread of water at its side: whoever has its deed can clear it, power it and build.
      shelf: {
        name: 'Acacia Shelf', about: 'Dry land, and a good wind. A sign stands by the path.', at: [122, -44], w: 46, h: 44, seed: 31, rim: 16, sight: [-10, -10, 56, 54], top: 1.4, crops: ['melon', 'bean', 'pear'],
        rects: [['^', 0, 0, 19, 12], ['^', 20, 0, 26, 8]], stairs: [[8, 9, 10, 12]], streams: [[1.2, [41.6, -20], [41.8, 0], [40.6, 12], [41.4, 24], [40, 30], [37.6, 33]]],
        paths: [['dirt', 1, [22.5, 60], [22.5, 40], [21, 32], [23, 25], [16, 19], [9.5, 15]], ['dirt', 0.9, [23, 25], [30, 18], [32.5, 8], [32.5, -16]]],
        ways: { south: { at: [21, 43, 23, 43], to: 'home', into: 'shelf', out: [22, 40] }, north: { at: [31, 0, 33, 0], to: 'wild_0_0', into: 'south', out: [32, 3] } },
        sites: [{ piece: 'windmill', name: 'Hill', at: [13, 7] }, { piece: 'sun_house', name: 'Sunny shelf', at: [30, 27] }, { piece: 'mill', name: 'Stream', at: [37, 20] }],
        things: [['sign', 25, 37, { find: { kind: 'sign', deed: 1, name: 'Acacia Shelf' } }]], clear: [[24, 34, 30, 41]],
        woods: [[1, 14, 38, 41, 0.1, ['acacia', 'cactus', 'joshua', 'acacia'], 1.3, 1], [1, 1, 25, 11, 0.11, ['cactus', 'joshua'], 0.9, 1], [1, 14, 38, 41, 0.024, ROCK, 1, 1], [25, 9, 38, 19, 0.09, ROCK, 0.9, 1], [1, 1, 25, 11, 0.03, ROCK, 0.8, 1], [35, 26, 43, 38, 0.2, ['palm', 'palm', 'bush'], 0.9, 1], [34, -10, 45, 40, 0.4, ['reeds']], [0, 0, 45, 43, 0.06, LOW, 0.3], ...around(46, 44, 0.15)],
      },
    },
  };
}
