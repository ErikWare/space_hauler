// cinder_land.js: Cinder as it is walked: the stairs beside the lava. Areas made by hand, each a step farther up the mountain, joined at their
// edges, and wild land without end behind them. Data only; what the fields mean: content/mira_land.js and the heads of game/land_areas.js and land_rig.js.
//
//   The journey: home between the lava river and the lava sea (today's map, today's tile numbers) · north over the iron bridge · the slag stair, up one
//   cliff beside a lava fall · Foundry Steps, two streets one above the other with the forge over its spring of lava, 45 to 60 s from the pad · above
//   it the kiln flats, with the lava tubes under the last kiln · from there down through the ember wood and home, or from the stair east to the glass
//   shore. Every ring closes. West of home lies a cooled flow one can buy and build on, and behind it the wilds.
{
  const TREES = ['ember_tree', 'ember_tree', 'thorn', 'char_spire', 'bush'], SPIRES = ['char_spire', 'char_spire', 'thorn', 'columns'], SLAG = ['columns', 'fire_rock', 'obsidian', 'boulder'], LOW = ['fern', 'sedge', 'pebbles', 'fern', 'wild'];
  const fruit = name => ({ kind: 1, find: { kind: 'node', node: 'berry', name } }), CACTUS = fruit('Fire cactus'), POD = fruit('Firepod');
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], ore = (x, y, kind) => node('ore', x, y, 'ore', 'Ore', kind), crystal = (x, y, kind) => node('crystals', x, y, 'crystal', 'Crystal', kind), rock = (piece, x, y, kind) => node(piece, x, y, 'rock', 'Rock', kind);
  const sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }], lamps = (...l) => l.map(([x, y]) => ['lamp', x, y]), CRUST = [0.12, ['reeds']];
  const back = (w, h) => [[-15, -15, w + 14, -1], [-15, 0, -1, h - 1]], front = (w, h) => [[-15, h, w + 14, h + 14], [w, 0, w + 14, h - 1]], grow = (rows, thick, trees = TREES, room = 1.1) => rows.map(r => [...r, thick, trees, room]);   // past the edges: the two far ones and the two near ones
  LANDS.cinder = {
    lay: 1, home: 'home', wilds: { seed: 6607, at: [-66, 60], from: { area: 'flow', way: 'north', x: 34 }, shut: [[1, 0, 3, 3]] },
    shots: {
      square: [['home', 62, 82, 'farmhouse', 'your house'], ['home', 61, 67, 'parapet', 'the iron bridge'], ['road', 31, 30, 'fall', 'the lava fall'], ['town', 29, 24, 'fall', 'the spring of the forge'], ['town', 30, 14, 'h6', 'the forge']],
      find: [['home', 62, 82, 'ship', 'your ship'], ['home', 48, 77, 'door_cave1', 'a cave'], ['kilns', 26, 13, 'lm_cinder_kiln', 'the last kiln'], ['kilns', 24, 21, 'tube', 'the open tube'], ['kilns', 12, 30, 'camp', 'a cold camp']],
    },
    areas: {
      // Today's map between two fires. The river is crossed by the iron bridge; the old village's ground is slag and thorns now.
      home: {
        name: 'Home', at: [0, 0], w: 168, h: 128, seed: 23, rim: 16, sight: [-12, -14, 174, 136], start: { x: 62, y: 82 },
        rects: [['^', 38, 67, 50, 70], ['=', 60, 61, 62, 67], ['=', 68, 63, 69, 68], ['=', 90, 49, 94, 51]], stairs: [],
        streams: [
          [1.9, [-20, 64.5], [10, 63.6], [28, 64.4], [46, 63.2], [58, 64], [66, 64], [84, 65.4], [104, 63], [124, 65], [146, 63.4], [190, 64.6]], [1.2, [84.5, -20], [84.5, 0], [87, 14], [91.6, 27], [93, 40], [92.4, 52], [95, 63]],
          [5.4, [104, 80], [114, 80]], [1.3, [114, 76], [118, 70], [120, 65]], [7, [-20, 131.6], [40, 130.4], [90, 132], [150, 130.6], [190, 131]], [7, [180, -20], [177.6, 40], [178.6, 90], [177, 140]],
        ],
        paths: [
          ['stone', 3.1, [58.6, 82], [60.6, 82]], ['stone', 1.05, [61.5, 80], [61.5, 60]], ['dirt', 1.1, [61.5, 61], [61, 50], [59.4, 36], [62, 22], [60.5, 8], [60.5, -16]], ['dirt', 0.8, [57.5, 77.6], [61.5, 77.4]], ['dirt', 0.8, [57.4, 69.5], [61.5, 70]], ['dirt', 0.7, [58.6, 55.5], [61, 55.6]],
          ['dirt', 0.9, [61.5, 79.6], [73, 79.6], [79.5, 78.4], [92.5, 81.8], [97, 89.6], [110, 90], [124, 85], [138, 89.6], [150, 91], [157, 94.6]], ['dirt', 1, [57, 83.4], [50, 84.6], [43, 88.8], [30, 88.8], [14, 84], [0, 82.5], [-16, 82.5]], ['dirt', 0.8, [50, 84.4], [46, 78], [45, 72]],
          ['dirt', 0.8, [58, 85.4], [55, 95], [54, 107], [55, 116]], ['dirt', 0.8, [54.4, 107.4], [64.5, 107.4], [78, 106.6]], ['dirt', 0.9, [60.9, 51], [78, 49], [90, 50.5], [97, 50.5], [112, 52.6], [124, 50], [136, 44.6], [146, 39], [150, 23]], ['dirt', 0.9, [59.8, 38], [46, 26], [33, 19], [24, 10], [22.5, 0], [22.5, -16]], ['dirt', 0.7, [81.5, 49], [82, 45]],
        ],
        ways: { north: { at: [59, 0, 61, 0], to: 'road', into: 'south', out: [60, 3] }, west: { at: [0, 81, 0, 83], to: 'flow', into: 'east', out: [3, 82] }, wood: { at: [21, 0, 23, 0], to: 'wood', into: 'south', out: [22, 3] } },
        bare: [[36, 59, 62, 72], [63, 59, 126, 72], [44, 73, 62, 80], [48, 81, 54, 96], [48, 86, 63, 96], [0, 76, 6, 88], [73, 73, 78, 77], [84, 46, 119, 62], [56, 0, 64, 58], [18, 0, 26, 10], [44, 81, 47, 90], [88, 48, 96, 52]],
        kept: [['farmhouse', 57, 76], ['h1', 57, 55, { piece: 'cottage_2', turn: 1 }], ['h5', 56, 69, { piece: 'cottage_3', turn: 1 }], ['h3', 50, 89, { piece: 'cottage_1', turn: 1 }], ['door_cave1', 44, 71], ['s_19_8', 15, 8], ['e47', 74, 78]],
        things: [
          ['bench', 59, 77], ['flowers', 55, 77], ['stock', 53, 75, { kind: 1 }], ['stock', 56, 86, { kind: 0 }], ['stock', 57, 87, { kind: 2 }], ['well', 73, 72], sign(63, 71, '↑ Iron bridge, Foundry Steps   ← Your pad   The cooled flow ↙'),
          ...lamps([59, 79], [63, 68], [59, 60], [63, 57], [59, 48], [62, 40], [57, 30], [64, 24], [59, 12], [62, 5], [52, 83], [40, 90], [26, 87], [12, 82], [74, 81], [88, 82]), ['parapet', 59, 66, { turn: 1 }], ['parapet', 63, 66, { turn: 1, kind: 1 }], ['parapet', 90, 48], ['parapet', 90, 52, { kind: 1 }],
          ['stock', 67, 70, { kind: 2 }], ['lamp', 70, 69], ['bench', 66, 69], ['fence', 55, 59], ['fence', 54, 59], ['fence', 53, 59], ['fence', 53, 58], ['fence', 53, 57], ['flowers', 58, 57], ['bench', 54, 119], ['lamp', 56, 118], ['camp', 47, 100], chest(45, 101), ['stump', 48, 102], ['stock', 44, 103, { kind: 2 }], ['bench', 98, 88],
        ],
        spots: { 0: [[59, 56], [62, 71], [60, 59]], 6: [[60, 79], [57, 85], [52, 88]], 8: [[69, 64], [58, 70], [67, 71]] },
        clear: [[64, 73, 71, 78], [59, 98, 68, 104], [31, 76, 40, 82], [77, 37, 86, 43], [46, 74, 62, 81], [54, 72, 62, 80], [53, 54, 60, 60], [54, 67, 60, 72], [48, 86, 58, 92], [43, 97, 50, 104], [50, 114, 58, 121], [64, 68, 74, 72], [38, 71, 50, 76]],
        woods: [
          ...grow(back(168, 128), 0.34, SPIRES), [4, 4, 56, 56, 0.05, TREES, 1.2], [64, 2, 165, 58, 0.045, TREES, 1.2], [6, 90, 52, 121, 0.06, TREES, 1.2], [76, 86, 165, 121, 0.05, TREES, 1.2], [0, 0, 167, 121, 0.012, SLAG, 1], [38, 67, 50, 70, 0.4, ['thorn', 'pebbles'], 0.4], [2, 2, 165, 121, 0.05, LOW, 0.3], [-15, -15, 182, 142, ...CRUST],
        ],
      },
      // A flow that ran out and went cold, columns standing in it. Whoever has its deed can clear it, power it from the fire below and build.
      flow: {
        name: 'The Cooled Flow', about: 'The ground is warm and black. A sign stands by the way.', at: [-44, 60], w: 44, h: 44, seed: 33, rim: 16, sight: [-10, -10, 54, 54], top: 1.3, crops: ['pepper', 'gourd', 'root'],
        rects: [['^', 17, 0, 43, 9]], stairs: [[31, 6, 33, 9]], streams: [[1.4, [5, -20], [4.6, 0], [5.6, 12], [4.2, 24], [6, 34], [5, 64]]],
        paths: [['dirt', 1, [60, 22.5], [40, 22.5], [33, 20.6], [24, 22], [14.6, 16], [12.5, 4], [12.5, -16]], ['dirt', 0.9, [32.5, 20.6], [32.5, 11]]],
        ways: { east: { at: [43, 21, 43, 23], to: 'home', into: 'west', out: [40, 22] }, north: { at: [11, 0, 13, 0], to: 'wild_0_0', into: 'south', out: [12, 3] } },
        sites: [{ piece: 'windmill', name: 'High slab', at: [25, 6] }, { piece: 'mill', name: 'Lava run', at: [9, 27] }, { piece: 'sun_house', name: 'Old vent', at: [36, 35] }],
        things: [['sign', 37, 25, { find: { kind: 'sign', deed: 1, name: 'The Cooled Flow' } }]], clear: [[34, 23, 40, 29]],
        woods: [[8, 11, 42, 42, 0.07, ['ember_tree', 'thorn', 'char_spire'], 1.2, 1], [18, 1, 42, 8, 0.1, ['char_spire', 'thorn'], 0.8, 1], [8, 11, 42, 42, 0.06, ['columns', 'fire_rock', 'boulder'], 1, 1], [20, 28, 33, 40, 0.16, ['columns', 'columns', 'obsidian'], 0.9, 1], [18, 1, 42, 8, 0.05, ['columns', 'obsidian'], 0.8, 1], [0, 0, 43, 43, 0.09, LOW, 0.3], [-10, -10, 54, 54, ...CRUST], ...grow(back(44, 44), 0.4, SPIRES), ...grow(front(44, 44), 0.3)],
      },
      // Up one cliff: past Ila's glasshouses, along the hot side of a lava fall, and by the stair beside it onto the slag above.
      road: {
        name: 'The Slag Stair', pave: [0], at: [40, -66], w: 56, h: 66, seed: 24, rim: 16, sight: [-12, -14, 66, 76], top: 1.8,
        rects: [['^', 0, 0, 55, 25], ['^', 0, 26, 9, 37], ['=', 30, 43, 32, 48]], stairs: [[29, 22, 31, 25]],
        peaks: [[-5, 6, 3.2, 6], [-6, 17, 3.6, 6], [-5, 28, 2.8, 5], [6, -5, 3.4, 6], [15, -6, 4, 6], [25, -5.5, 2.6, 5], [45, -6, 4.4, 6.5], [54, -5, 3.2, 6], [-9, -8, 6.5, 10], [12, -13, 6.5, 9], [48, -13, 7, 10], [-12, 22, 5.5, 8]], falls: [[22, 24, 26, 0, 1.8], [22.2, 23.8, -1.2, 1.8, 4]],
        streams: [[1, [23, -7], [22.4, 10], [23, 26.4]], [2, [23, 27.6], [23, 28.2]], [1.2, [23, 28], [22.4, 35], [25, 42], [31, 45.5], [39, 47.6], [45, 56], [44.5, 66], [44.5, 86]]],
        paths: [
          ['dirt', 1.1, [20.5, 82], [20.5, 63], [21, 55], [26, 51.6], [31.5, 50.4], [31.5, 40], [33.4, 35], [30.5, 29.4]], ['stone', 1.1, [30.5, 30], [30.5, 21]], ['dirt', 1.1, [30.5, 21.4], [33.4, 13], [34.5, 5], [34.5, -16]], ['dirt', 0.8, [21.4, 53], [10, 46.6], [-16, 46.5]], ['dirt', 0.9, [33, 36.4], [41, 35.5], [47, 35.5], [72, 35.5]],
          ['dirt', 0.7, [15.6, 57], [20.6, 57.4]], ['dirt', 0.7, [21, 60.6], [34.5, 58.6]], ['dirt', 0.6, [31, 18], [40, 16], [45, 17]],
        ],
        ways: { south: { at: [19, 65, 21, 65], to: 'home', into: 'north', out: [20, 62] }, north: { at: [33, 0, 35, 0], to: 'town', into: 'south', out: [34, 3] }, west: { at: [0, 45, 0, 47], to: 'wood', into: 'east', out: [3, 46] }, east: { at: [55, 34, 55, 36], to: 'shore', into: 'road', out: [52, 35] } },
        wayside: [[34, 56, 0]], clear: [[30, 52, 37, 59], [8, 49, 18, 62], [38, 36, 41, 41], [19, 26, 34, 36], [25, 40, 38, 52], [42, 11, 49, 18]], lot: 5, kept: [['relic_6', 47, 13], ['h4', 14, 57, { piece: 'cottage_1', turn: 1 }]], spots: { 7: [[16, 59], [11, 53], [18, 56]] },
        things: [
          ...lamps([18, 62], [23, 57], [19, 53], [28, 50], [34, 41], [36, 33], [28, 28], [33, 28], [28, 20], [31, 12], [37, 6], [8, 45], [48, 33]), sign(24, 49, '↑ Foundry Steps   ← Ember wood   Glass shore →   ↓ Home'), ['bench', 38, 40], ['parapet', 29, 46, { turn: 1 }], ['parapet', 33, 46, { turn: 1, kind: 1 }], ['flowers', 16, 60], ['stock', 12, 60, { kind: 2 }], ['well', 17, 53],
          ...[[9, 52], [12, 51]].flatMap(([x, y]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], kind) => ['dome', x + a, y + b, { kind }])), ['fire_cactus', 9, 52, CACTUS], ['fire_cactus', 12, 51, CACTUS], ['fire_cactus', 9, 61, CACTUS], ['fire_cactus', 11, 62, CACTUS], ['bench', 44, 15], ore(27, 14), ore(39, 9, 1), crystal(50, 9), chest(51, 60), ['stump', 50, 61], rock('obsidian', 52, 52), rock('columns', 14, 34, 0), rock('columns', 15, 36, 1), rock('columns', 13, 36, 2),
        ],
        woods: [...grow(back(56, 66), 0.34, SPIRES), ...grow(front(56, 66), 0.3), [0, 0, 26, 25, 0.16, SPIRES, 0.9], [36, 0, 55, 25, 0.16, SPIRES, 0.9], [11, 27, 24, 43, 0.14, TREES, 1.1], [24, 48, 42, 65, 0.1, TREES, 1.1], [48, 38, 55, 65, 0.2, TREES, 1], [0, 49, 18, 65, 0.12, TREES, 1.1], [0, 0, 55, 65, 0.08, LOW, 0.3], [47, 27, 55, 32, 0.3, SLAG, 0.8], [10, 27, 42, 65, 0.02, SLAG, 0.8], [-15, -15, 70, 80, ...CRUST]],
      },
      // Two streets, one above the other, each with its houses against the rock. The forge sits over the spring; what it does not need runs over the edge.
      town: {
        name: 'Foundry Steps', pave: [0], at: [36, -116], w: 60, h: 50, seed: 25, rim: 16, sight: [-12, -16, 70, 60], top: 1.8, outlook: [46, 13.5, 2.2, 0.72, 260],
        rects: [['^', 0, 0, 59, 17], ['^', 0, 18, 6, 27], ['=', 37, 33, 39, 38], ['=', 22, 23, 27, 25]], stairs: [[12, 14, 14, 17], [38, 14, 40, 17]],
        peaks: [[4, -4.5, 3.4, 6], [12, -6, 4, 6], [20, -5, 3.2, 5.5], [28, -6, 4.6, 6.5], [37, -5, 3.2, 6], [46, -6, 4, 7], [56, -5, 3.4, 6], [-5, 1, 3.4, 6], [-6, 22, 3, 5], [-8, -8, 6.5, 10], [6, -12, 6, 9], [22, -12.5, 7, 10], [40, -12, 6.5, 10], [56, -12, 6, 9], [-12, 24, 5, 8]], falls: [[24, 26, 18, 0, 1.8]],
        streams: [[1, [25, 14.4], [25, 18.4]], [2, [25, 19.6], [25, 20.2]], [1.2, [24.8, 20], [24.4, 25], [28, 32], [38, 35.4], [46, 39], [48.5, 50], [48.5, 70]]],
        paths: [
          ['dirt', 1.1, [38.5, 66], [38.5, 38]], ['stone', 1.15, [38.5, 39], [38.5, 32.6], [35.4, 29]], ['stone', 3.5, [32.6, 27], [34.6, 27]], ['stone', 1.05, [8, 23.8], [21, 24.4], [28, 24.4], [46, 23.6]], ['stone', 1, [39.5, 24], [39.5, 13]], ['stone', 1, [13.5, 24], [13.5, 13]], ['stone', 1.1, [13, 12.4], [48, 12.4]], ['dirt', 1, [13.4, 12.4], [6, 12.4], [-16, 12.4]],
          ['dirt', 0.9, [38.6, 43.6], [50, 43], [76, 42.5]], ['dirt', 0.8, [45, 23.8], [51, 28], [52, 34]], ['dirt', 0.7, [38, 45], [26, 43], [14, 41]],
        ],
        ways: { south: { at: [37, 49, 39, 49], to: 'road', into: 'north', out: [38, 46] }, west: { at: [0, 11, 0, 13], to: 'kilns', into: 'east', out: [3, 12] }, east: { at: [59, 41, 59, 43], to: 'shore', into: 'town', out: [56, 42] } },
        kept: [
          ['h6', 25, 10], ['hall', 33, 9], ['h2', 18, 10, { piece: 'cottage_1' }], ['guild', 31, 21], ['cantina', 44, 21], ['town_stall', 35, 22],
          ['town_lamps', 30, 30], ['town_lamps_1', 37, 30], ['town_lamps_2', 41, 26], ['town_lamps_3', 20, 22], ['town_lamps_4', 29, 14], ['town_lamps_5', 21, 14], ['town_lamps_6', 36, 14], ['town_lamps_7', 47, 26],
        ],
        spots: { 1: [[24, 12], [27, 12], [30, 24]], 2: [[31, 23], [33, 24]], 3: [[33, 11], [36, 12], [34, 28]], 4: [[34, 26], [28, 22], [41, 24], [16, 13], [36, 40]], 5: [[18, 12], [43, 23], [32, 28]] },
        things: [
          ['parapet', 36, 37, { turn: 1 }], ['parapet', 40, 37, { turn: 1, kind: 1 }], ['parapet', 22, 22], ['parapet', 22, 26, { kind: 1 }], ...lamps([36, 46], [40, 40], [41, 18], [37, 18], [11, 18], [16, 18], [5, 14], [9, 26], [53, 41]), sign(41, 45, '↑ Foundry Steps   Glass shore →   ↓ The slag stair', 'Town sign'), sign(36, 32, 'Guild ↑   Cantina ↗   Forge and Town Hall: up the stairs   ← Kiln flats'),
          ['well', 29, 28, { find: { kind: 'well', name: 'Plaza Well' } }], ['bench', 45, 12], ['bench', 46, 14, { turn: 1 }], ['bench', 31, 31], ['workbench', 28, 10], ['stock', 22, 10, { kind: 2 }], ['stock', 29, 9, { kind: 0 }], ['stock', 33, 20, { kind: 1 }], ['stock', 47, 22, { kind: 2 }], ['flowers', 30, 10], ['flowers', 36, 10], ['flowers', 16, 11], ['pickup', 50, 25], ['stock', 48, 27, { kind: 0 }],
          ['house_1', 10, 21], ['cottage_3', 17, 21], ['cottage_2', 41, 9], ['old_wreck', 14, 40], chest(13, 42), ['stump', 16, 43], ore(54, 33), ore(55, 35, 1), rock('columns', 53, 36, 0), rock('obsidian', 9, 34), ['bush', 20, 28, POD], ['bush', 11, 29, POD],
        ],
        clear: [[28, 22, 41, 32], [18, 11, 40, 17], [42, 10, 49, 16], [11, 38, 18, 44], [22, 18, 28, 27]],
        woods: [...grow(back(60, 50), 0.34, SPIRES), ...grow(front(60, 50), 0.3), [0, 0, 59, 7, 0.22, SPIRES, 0.7], [46, 0, 59, 17, 0.18, SPIRES, 0.9], [0, 18, 6, 27, 0.3, SPIRES, 0.6], [49, 22, 59, 49, 0.14, TREES, 1.2], [1, 29, 35, 49, 0.13, TREES, 1.2], [0, 18, 59, 49, 0.02, SLAG, 1], [0, 0, 59, 49, 0.07, LOW, 0.3], [-15, 18, 74, 64, ...CRUST]],
      },
      // The third step: the kiln that never went out, a bench from which all of it is seen, and the tubes that run under it.
      kilns: {
        name: 'Kiln Flats', about: 'The ground hums. Something under it still burns.', at: [-10, -116], w: 46, h: 52, seed: 26, rim: 16, sight: [-12, -16, 52, 60], top: 1.8, outlook: [26.5, 13.4, 2, 0.7, 280],
        rects: [['^', 0, 0, 45, 15], ['^', 0, 16, 6, 20]], stairs: [[33, 12, 35, 15]],
        peaks: [[4, -5, 3.4, 6], [13, -6, 4.4, 6], [23, -5, 3.2, 5.5], [32, -6, 4, 6.5], [42, -5, 3.4, 6], [-5, 5, 3.4, 6], [-6, 14, 4, 6], [-5, 22, 2.6, 5], [-8, -9, 6.5, 10], [8, -13, 7, 10], [28, -12, 6.5, 10], [44, -12, 6, 9], [-12, 14, 6, 9]], falls: [[11, 13, 16, 0, 1.8], [11.2, 12.8, -1.2, 1.8, 4]],
        streams: [[1, [12, -7], [12.2, 8], [12, 16.4]], [1.9, [12, 17.6], [12, 18]], [1.2, [12, 18], [11.4, 24], [6, 30], [2, 37], [-18, 41]], [2, [30, 33], [31.4, 32.6]], [1.5, [37, 40], [37.4, 40.6]]],
        paths: [['dirt', 1, [62, 12.4], [40, 12.4], [34.5, 9.6], [28, 11.4], [23.4, 11.6]], ['stone', 1, [34.5, 10.6], [34.5, 18]], ['dirt', 0.9, [34.5, 17.6], [32, 22], [22, 20.6], [19.5, 18.6]], ['dirt', 0.9, [27, 21.4], [24, 30], [18, 38], [16.5, 48], [16.5, 68]], ['dirt', 0.7, [21.6, 33.4], [13.4, 30.6]], ['dirt', 0.6, [24.4, 28.6], [34, 28.4], [40, 33]]],
        ways: { east: { at: [45, 11, 45, 13], to: 'town', into: 'west', out: [42, 12] }, south: { at: [15, 51, 17, 51], to: 'wood', into: 'north', out: [16, 48] }, tubes: { at: [18, 16, 19, 16], to: 'tubes', into: 'out', out: [18, 18] } },
        kept: [['lm_cinder_kiln', 19, 10], ['relic_4', 39, 5]], clear: [[14, 4, 30, 15], [16, 16, 24, 22], [10, 26, 17, 32]],
        things: [
          ['tube', 18, 16], ['bench', 26, 14], ...lamps([41, 14], [32, 9], [31, 17], [37, 17], [22, 18], [29, 24], [14, 45]), sign(30, 20, '↑ Foundry Steps   ← The tubes   ↓ Ember wood'), ['camp', 12, 28], ['stump', 11, 30], ['stock', 14, 27, { kind: 1 }], chest(41, 35), rock('fire_rock', 39, 36), rock('obsidian', 42, 37, 1), ore(41, 8), ore(23, 24), ore(40, 24, 1), crystal(43, 27), crystal(16, 13, 1), rock('columns', 27, 37, 0), rock('columns', 28, 39, 1), rock('columns', 26, 40, 2), ['fire_cactus', 18, 44, CACTUS], ['old_wreck', 35, 45],
        ],
        woods: [...grow(back(46, 52), 0.34, SPIRES), ...grow(front(46, 52), 0.3), [0, 0, 45, 5, 0.24, SPIRES, 0.7], [0, 6, 10, 22, 0.24, SPIRES, 0.6], [36, 0, 45, 9, 0.2, SPIRES, 0.8], [0, 36, 14, 51, 0.16, TREES, 1.1], [20, 42, 45, 51, 0.16, TREES, 1.1], [36, 18, 45, 32, 0.14, SLAG, 1], [8, 18, 45, 51, 0.03, SLAG, 1], [0, 0, 45, 51, 0.07, LOW, 0.3], [-15, 17, 60, 66, ...CRUST]],
      },
      // The cave under the kiln. Its rule: plates lie over the flow, sink into it and come up again, so one waits for the way; and a side vent burns by
      // day and is cool at night. Nobody is ever caught on a plate: it stays up until they are over.
      tubes: {
        name: 'The lava tubes', about: 'Red light from below. The floor moves: wait for it.', ikind: 'cave', earth: 'cinder_cave', cave: 1, fleeting: 1, at: [0, 0], top: 0, seed: 12, w: 31, h: 29, rim: 4, sight: [1, 1, 30, 29], stairs: [], paths: [], start: { x: 7.5, y: 24 },
        rows: [
          '###############################', '###############################', '###############......##########', '#############............######', '#############.............#####', '##############............#####', '##################==.==..######', '##################==.==..######', '#################......########',
          '######......#####.......#######', '#####........####........######', '#####............==.......#####', '#####............==.......#####', '#####........####.........#####', '######......#####........######', '#######....########...#########', '#######.==.#########..#########', '#######.==.#########..#########', '#######....########....########',
          '######......######.....########', '#####........#####.....########', '#####.........#####...#########', '#####.........#################', '#####........##################', '######.....####################', '######.....####################', '#######..######################', '###############################', '###############################',
        ],
        streams: [[0.95, [3, 17], [15, 17]], [0.95, [18, 9.4], [18, 14.6]], [0.95, [12, 7], [27, 7]]], kept: [['relic_2', 15, 3]], woods: [],
        things: [
          ['sill', 7, 26], ['torch', 5, 23], ['torch', 12, 21], ['fang', 13, 22, { kind: 0 }], ore(5, 20), ore(12, 19, 1), ['fang', 5, 10, { kind: 1 }], ore(6, 14), crystal(11, 9), ['stock', 7, 9, { kind: 1 }], ['torch', 12, 13], ['fang', 24, 10, { kind: 0 }], ore(25, 12, 1), crystal(24, 14, 1), ['torch', 17, 10], ['camp', 21, 10],
          chest(19, 20), crystal(22, 18), ['torch', 20, 3], ['fang', 25, 4, { kind: 1 }], chest(24, 3), ore(14, 5), crystal(17, 5), crystal(18, 5, 1),
        ],
        ways: { out: { at: [7, 26, 8, 26], to: 'kilns', into: 'tubes', out: [7, 24] } },
        // Each crossing: its tiles, and when in its round of `turn` seconds it begins to lie; `lies` seconds long, the last `soon` of them it already glows.
        rule: {
          turn: 7, lies: 4.2, soon: 1.1, vent: [[20, 16], [21, 16]],
          plates: [[0, [[8, 16], [9, 16], [8, 17], [9, 17]]], [2, [[17, 11], [18, 11], [17, 12], [18, 12]]], [0.5, [[18, 6], [19, 6], [18, 7], [19, 7]]], [4, [[21, 6], [22, 6], [21, 7], [22, 7]]]],
          tick({ R, t, hour, stand, mem, say, x, y }) {
            for (const [from, tiles] of R.plates) { const at = (t + R.turn - from) % R.turn, now = at > R.lies ? ['plate_sunk'] : ['plate', at > R.lies - R.soon ? 1 : 0]; for (const [a, b] of tiles) stand['plate' + a + '_' + b] = [now[0], a, b, { kind: now[1] || 0 }]; }
            const cool = hour >= 20 || hour < 6; R.vent.forEach(([a, b]) => { stand['vent' + a] = [cool ? 'vent' : 'vent_fire', a, b, {}]; });
            if (!cool && !mem.told && Math.hypot(x - 21, y - 14.5) < 2) { mem.told = 1; say('Too hot by day. At night it may cool.'); }
          },
        },
      },
      // Burnt trunks with the fire still in them, close together: those who stayed, walking into their pool, and the hall the ash came down on.
      wood: {
        name: 'The Ember Wood', about: 'It crackles, very quietly, on all sides.', at: [-10, -64], w: 50, h: 60, seed: 48, rim: 16, sight: [-12, -12, 60, 70], top: 1.4,
        rects: [['^', 22, 0, 49, 7], ['^', 0, 0, 5, 34], ['=', 19, 25, 23, 27]], stairs: [],
        streams: [[1.1, [21, 8.4], [20.6, 18], [21, 30], [18, 38]], [3, [13, 41], [17, 42]]], paths: [
          ['dirt', 0.9, [16.5, -16], [16.5, 8], [14, 18], [15, 26.5], [26, 26.5], [31, 34], [33, 46], [32.5, 76]], ['dirt', 0.9, [32, 43], [40, 44.5], [66, 44.5]], ['dirt', 0.8, [27, 27.6], [36, 21], [40.5, 13]], ['dirt', 0.8, [32.8, 47], [24, 48], [17, 47.6]], ['dirt', 0.6, [36, 21.4], [43, 27], [44, 32]],
        ],
        ways: { north: { at: [15, 0, 17, 0], to: 'kilns', into: 'south', out: [16, 3] }, east: { at: [49, 43, 49, 45], to: 'road', into: 'west', out: [46, 44] }, south: { at: [31, 59, 33, 59], to: 'home', into: 'wood', out: [32, 56] } },
        kept: [['lm_cinder_statue', 15, 37], ['door_ruin1', 40, 11], ['relic_7', 9, 22]], clear: [[10, 32, 20, 48], [37, 8, 44, 15], [40, 30, 47, 37], [7, 19, 11, 24]],
        things: [
          ...lamps([18, 6], [30, 54], [35, 42], [18, 24], [46, 42], [38, 14]), sign(35, 48, '↑ Kiln flats   Foundry Steps →   ↓ Home'), ['parapet', 19, 24], ['parapet', 19, 28, { kind: 1 }], ['bench', 20, 46], ['camp', 43, 33], chest(45, 34), ['stump', 42, 35], ['stump', 26, 40], ['fire_cactus', 26, 18, CACTUS], ['bush', 11, 27, POD], ['bush', 12, 29, POD], ore(9, 12), ore(47, 11, 1), rock('columns', 10, 9, 0), rock('columns', 11, 11, 2), chest(6, 53), ['stock', 8, 54, { kind: 2 }],
        ],
        woods: [...grow([...back(50, 60), ...front(50, 60)], 0.44), [0, 0, 5, 34, 0.4, SPIRES, 0.6], [22, 0, 49, 7, 0.36, SPIRES, 0.6], [6, 1, 49, 59, 0.24, ['ember_tree', 'ember_tree', 'ember_tree', 'thorn', 'char_spire'], 1.1], [6, 1, 49, 59, 0.16, ['fern', 'fern', 'sedge', 'wild'], 0.3], [6, 8, 26, 50, ...CRUST]],
      },
      // The lake that cooled to glass at its edges. The organ keeps the low note of its fall; the hauler lies where it came down, and at the far side,
      // between the smoking peak and the rock, the vault.
      shore: {
        name: 'The Glass Shore', about: 'Black glass, and a low note that never stops.', at: [96, -86], w: 60, h: 64, seed: 42, rim: 16, sight: [-12, -14, 70, 74], top: 1.7, outlook: [27, 47, 1.6, 0.75, 120],
        rects: [['^', 0, 0, 59, 5], ['^', 14, 6, 59, 8], ['=', 28, 16, 33, 18], ['=', 52, 40, 56, 45]], stairs: [],
        peaks: [[5, -5, 3.4, 6], [16, -6, 4, 6], [27, -5, 3.2, 5.5], [38, -6, 4.8, 6.5], [50, -5, 3.6, 6], [-5, 3, 3, 5], [-8, -9, 6.5, 10], [10, -12, 6, 9], [30, -12, 6.5, 10], [48, -12, 7.5, 11]], falls: [[29, 31, 9, 0, 1.7], [29.2, 30.8, -1.2, 1.7, 4]],
        streams: [[1, [30, -7], [30.2, 4], [30, 9.4]], [1.9, [30, 10.6], [30, 11]], [1.2, [30, 11], [31, 17], [30, 24]], [5.6, [26, 32], [36, 30]], [3.4, [38, 33], [43, 36]], [1.3, [43, 36], [48, 41], [58, 43.4], [74, 46]]],
        paths: [
          ['dirt', 0.9, [-16, 56.5], [8, 56.5], [18, 50], [27, 45], [38, 45.4], [40, 55]], ['dirt', 0.9, [-16, 12.5], [6, 12.6], [14, 17], [17, 25], [16, 36], [19, 49]], ['dirt', 0.8, [14, 17], [23.5, 14.4], [26.6, 14]], ['dirt', 0.8, [38, 45.4], [46, 50], [54, 48], [54.5, 37], [52, 26], [44, 19.6], [37.5, 17.5], [27, 17.5], [15.6, 19]], ['dirt', 0.8, [37.5, 17.5], [37.6, 12.6]], ['dirt', 0.6, [46.6, 20.6], [49.4, 18.4]],
        ],
        ways: { town: { at: [0, 11, 0, 13], to: 'town', into: 'east', out: [3, 12] }, road: { at: [0, 55, 0, 57], to: 'road', into: 'east', out: [3, 56] } },
        kept: [['lm_cinder_organ', 21, 11], ['lm_cinder_peak', 49, 16], ['door_wreck1', 40, 52], ['door_cave2', 37, 10], ['relic_5', 57, 57]], clear: [[16, 8, 28, 15], [34, 8, 41, 14], [44, 9, 54, 20], [36, 48, 44, 56], [24, 43, 30, 49]],
        things: [
          ...lamps([4, 10], [4, 54], [16, 47], [12, 14], [36, 47], [41, 16]), sign(20, 52, '← The slag stair   ↖ Foundry Steps   The wreck →'), ['parapet', 30, 15], ['parapet', 30, 19, { kind: 1 }], ['parapet', 51, 42, { turn: 1 }], ['parapet', 57, 42, { turn: 1, kind: 1 }], ['bench', 26, 48], ['stock', 36, 53, { kind: 2 }], ['stock', 44, 54, { kind: 0 }], crystal(10, 28), crystal(11, 30, 1), crystal(18, 40, 1), crystal(50, 34), rock('obsidian', 19, 22, 0), rock('obsidian', 20, 24, 1), rock('obsidian', 15, 42, 2), rock('obsidian', 46, 29, 0), rock('obsidian', 45, 27, 1), ore(56, 14), ore(56, 27, 1), chest(6, 33), chest(56, 60), ['old_wreck', 5, 36],
        ],
        woods: [...grow(back(60, 64), 0.34, SPIRES), ...grow(front(60, 64), 0.24), [0, 0, 59, 8, 0.3, SPIRES, 0.6], [1, 18, 13, 52, 0.14, TREES, 1.2], [8, 58, 36, 63, 0.24, TREES, 1.1], [44, 56, 59, 63, 0.2, TREES, 1.1], [6, 14, 59, 62, 0.05, ['obsidian', 'columns', 'boulder'], 1], [0, 6, 59, 63, 0.06, LOW, 0.3], [-15, 9, 74, 78, ...CRUST]],
      },
    },
  };
}
