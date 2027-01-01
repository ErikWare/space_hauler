// dusk_land.js: Dusk as she is walked: a row of lanterns along black water. Data only, on the pattern of mira_land.js.
//
//   The journey: home with pad and farm (today's map, today's tile numbers) · over the brook · the black shore, one lantern to the next · along the near
//   side of the lake, with the whole town and its lights across the water · up a few steps to the quay, 45 to 60 s from the pad. From there the street goes
//   on to the frozen falls and the hall under the ice, the way before the lake to the pines with the bell and the old seal; both lead to the still lake,
//   which one walks over. North of home lies a moor one can buy and build on, and behind it the wilds.
//   Two rules of its own: SLIDE, on smooth ice one glides on until something stops one · TRAIL, a light somebody has to wake shows a way nobody drew.
{
  const TREES = ['pine', 'pine', 'spire', 'pine', 'frost_oak'], DARK = ['pine', 'pine', 'spire', 'pine', 'spire'], PALE = ['frost_oak', 'frost_oak', 'pine', 'frost_bush'], LOW = ['sedge', 'sedge', 'wild', 'fern'], FRUIT = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Frost Berry' } };
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }];
  const around = (w, h, thick, trees = TREES, room = 1.1) => [[-15, -15, w + 14, -1], [-15, h, w + 14, h + 14], [-15, 0, -1, h - 1], [w, 0, w + 14, h - 1]].map(r => [...r, thick, trees, room]);   // the woods past the edges
  const row = (piece, list, o) => list.map(([x, y]) => [piece, x, y, ...(o ? [o] : [])]);
  // On ice: a step sends one along the tiles in one of four directions, down their middle, up to the next stone or to where snow lies.
  const SLIDE = { tick(q) {
    const { x, y, go, mem, free, ground } = q, u = Math.floor(x), v = Math.floor(y); q.glide = 0; if (ground(u, v) !== 'ice') { mem.on = null; return; }
    if (!mem.on) { const [a, b] = go, A = Math.abs(a), B = Math.abs(b); if (Math.max(A, B) < 0.3) return; const ways = [[Math.sign(a), 0, A], [0, Math.sign(b), B]].sort((p, r) => r[2] - p[2]), to = ways.find(([c, d, n]) => n > 0.3 * Math.max(A, B) && free(u + c, v + d)); if (!to) { q.go = [0, 0]; q.halt = 1; return; } mem.on = to; }
    const [c, d] = mem.on, past = (x - u - 0.5) * c + (y - v - 0.5) * d; if (!free(u + c, v + d) && past > -0.03) { mem.on = null; q.go = [0, 0]; q.halt = 1; return; }
    const mid = w => Math.max(-0.6, Math.min(0.6, w * 6)); q.glide = 1; q.go = c ? [c * 1.45, mid(v + 0.5 - y)] : [mid(u + 0.5 - x), d * 1.45];
  } };
  // A light that is out until somebody comes up to it, and then others beyond it, one after the other.
  const TRAIL = { tick({ R, t, x, y, stand, mem, say }) {
    if (mem.lit === undefined && Math.hypot(R.at[0] + 0.5 - x, R.at[1] + 0.5 - y) < R.near) { mem.lit = t; say(R.say); }
    if (R.lamp) stand.lamp = [mem.lit === undefined ? 'lamp_out' : 'lamp', ...R.lamp, {}]; if (mem.lit !== undefined) R.trail.forEach(([a, b], i) => { if (t - mem.lit > 0.5 + i * 0.45) stand['t' + i] = ['snow_light', a, b, {}]; });
  } };
  LANDS.dusk = {
    lay: 1, home: 'home', wilds: { seed: 7321, at: [86, -40], from: { area: 'moor', way: 'north', x: 34 }, shut: [], ice: SLIDE },
    shots: {
      square: [['home', 98, 88, 'farmhouse', 'your house'], ['home', 105, 95, 'parapet', 'the bridge'], ['town', 42, 35, 'guild', 'the lights over the water'], ['town', 56, 24, 'parapet', 'the quay'], ['town', 35, 12, 'hall', 'the Town Hall']],
      find: [['home', 103, 89, 'ship', 'your ship'], ['home', 102, 107, 'relic_7', 'a glyph stone'], ['home', 96, 112, 's_117_113', 'a crashed hauler'], ['home', 87, 119, 'door_cave1', 'a cave'], ['home', 78, 128, 'f_home_75_125', 'the chest there']],
    },
    pastimes: {   // one thing more to do at each landmark: game/land_marks.js
      lm_dusk_lantern: { do: 'light', ask: 'Trim the wicks and light it', verb: 'light', hint: 'Tap the rings, one lamp after the other', done: 'Two long beams go out over the black water. They will turn until morning.', gives: { frostberry: 2 }, voice: 'lamp', col: '#ffc864', beam: [68, -126], lamps: [[-22, -110, 0.6], [80, -58, 0.6], [36, -122, 1.1], [100, -124, 1.1], [68, -122, 1.7]] },
      lm_dusk_falls: { do: 'play', ask: 'Tap the icicles', verb: 'play', hint: 'Tap the ice', done: 'It rings like glass, and far behind it something rings back.', gives: { crystal: 2 }, n: 6, voice: 'ice', col: '#a8e4ff', notes: [[14, -110], [30, -150], [46, -104], [60, -162], [76, -120], [92, -150]] },
      lm_dusk_coil: { do: 'call', ask: 'Knock on the ice, softly', verb: 'knock', hint: 'Tap the ice: three knocks', done: 'It comes up to look, takes one slow turn under your feet, and is not angry at all.', gives: { crystal: 2 }, n: 3, voice: 'stone', look: 'eel', col: '#9fe0ff', at: [80, 112, 118, 48], notes: [[20, 80], [58, 108], [92, 140]] },
      lm_dusk_bell: { do: 'climb', ask: 'Climb up to the bell', verb: 'climb', hint: 'Tap the bell to ring it · tap elsewhere to come down', done: 'One stroke for the evening. Down in the row somebody looks up and waves.', gives: { credits: 60 }, view: [0.62, 40], voice: 'bell', col: '#ffd98a', way: [[-14, -14], [-6, -168], [16, -152]], notes: [[36, -196]] },
    },
    areas: {
      // Today's map. Where the village stood is Ingrid's acre now; the road goes the other way, down to the shore.
      home: {
        name: 'Home', pave: [1], at: [0, 0], w: 160, h: 136, seed: 44, rim: 16, sight: [-12, -14, 165, 142], start: { x: 98, y: 88 },
        rects: [['=', 103, 96, 106, 103]], stairs: [],
        streams: [[4.4, [64, 69.5], [68.5, 73]], [1.15, [66, 74], [61.5, 84], [60.5, 93], [68, 98.6], [84, 100.4], [98, 98.8], [112, 100.8], [130, 97], [146, 100.4], [184, 98]]],
        paths: [
          ['dirt', 3.4, [98.5, 88.5], [104, 88.5]], ['dirt', 1.1, [104.5, 89], [105.4, 94], [104.8, 102], [101, 108], [93, 115], [85, 122.4], [76, 129.6], [73.5, 136], [73.5, 152]], ['dirt', 0.95, [101, 86.8], [94, 86.4], [90.5, 85.6]], ['dirt', 0.8, [87.4, 119.6], [84.6, 116]],
          ['dirt', 1, [101.8, 86], [101.4, 74], [97.5, 64], [100, 52], [106, 38], [107, 20], [108.5, 3], [108.5, -16]], ['dirt', 0.8, [98.4, 67.4], [91, 66.6]], ['dirt', 0.8, [109.4, 82.6], [107.4, 86]], ['dirt', 0.8, [97.6, 65], [84, 58.6], [74, 60], [58, 58.4], [40, 61]],
        ],
        ways: { south: { at: [72, 135, 74, 135], to: 'shore', into: 'north', out: [73, 132] }, north: { at: [107, 0, 109, 0], to: 'moor', into: 'south', out: [108, 3] } },
        bare: [[62, 50, 73, 78], [74, 50, 104, 70], [97, 0, 112, 78], [97, 84, 99, 91], [100, 84, 102, 86], [100, 90, 102, 91], [103, 84, 114, 91], [97, 92, 110, 108], [92, 104, 106, 120], [83, 111, 98, 125], [76, 117, 90, 132], [68, 124, 84, 135], [105, 78, 114, 84], [58, 70, 72, 79], [58, 80, 65, 102], [99, 79, 104, 84], [92, 86, 96, 92], [36, 58, 61, 62]],
        kept: [['relic_7', 99, 104], ['door_cave1', 84, 114], ['s_117_113', 100, 117], ['h1', 91, 65, { piece: 'cottage_2' }], ['h3', 109, 81, { piece: 'cottage_1' }]],
        things: [
          ['bench', 98, 84, { turn: 1 }], ['bench', 93, 85, { find: { kind: 'thing', act: 'sit', name: 'The bench by your door', does: 'sit', text: 'Somebody has laid a fur over it.' } }], ['flowers', 95, 85], ['flowers', 91, 85], sign(107, 91, '← Lantern Row   ↗ The moor'), ['stock', 106, 84, { kind: 0 }], ['stock', 112, 82, { kind: 2 }],
          ...row('lamp', [[96, 88], [102, 93], [108, 94], [107, 104], [104, 109], [94, 111], [92, 119], [81, 121], [82, 129], [70, 131], [103, 80], [99, 71]]), ['parapet', 102, 100, { turn: 1 }], ['parapet', 107, 100, { turn: 1, kind: 1 }],
          ...row('fence', [[85, 60], [86, 60], [87, 60], [85, 61], [85, 62], [85, 63], [95, 60], [94, 60], [95, 61]]), ['hay', 87, 62], ['hay', 88, 61], ['well', 95, 64], ['bench', 87, 67], ['flowers', 93, 66], ['snow_light', 90, 66], ['snow_light', 92, 66], ['snow_light', 108, 83],
          ['camp', 77, 122], chest(75, 125), ['stump', 74, 122], ['bench', 72, 68, { turn: 1 }],
          ['jump_gate', 108, 88, { find: { kind: 'gate', id: 'jump_gate', name: 'Jump gate', about: 'Snow never settles inside the ring. Nobody knows why.' } }],   // last: the dice of a thing hang on its place in the list
          ['sign', 83, 78, { find: { kind: 'sign', id: 'field_sign', field: 1, name: 'Your land' } }],
        ],
        spots: { 6: [[98, 91], [104, 85], [108, 84]] },
        clear: [[89, 85, 109, 94], [88, 84, 96, 88], [96, 102, 106, 111], [82, 113, 90, 122], [72, 119, 80, 130], [94, 112, 103, 120]], glade: [[75, 128, 81, 141], [92, 110, 108, 123]],
        woods: [[74, 50, 84, 57, 0.12, PALE, 1.4], [74, 50, 104, 70, 0.26, LOW, 0.2], [58, 62, 74, 80, 0.16, ['pine', 'spire', 'frost_bush'], 1.2], [97, 1, 112, 60, 0.12, TREES, 1.3], [84, 110, 122, 135, 0.12, DARK, 1.2], ...around(160, 136, 0.55), [6, 4, 155, 132, 0.05, LOW, 0.3], [58, 64, 160, 104, 0.4, ['reeds']], [66, 110, 84, 134, 0.1, ['pine', 'boulder', 'frost_bush'], 1.6]],   // a new row goes last: the dice of a row hang on its place in the list
      },
      // A moor beside home, a hill at its back and a brook along its side: whoever has its deed can clear it, power it and build.
      moor: {
        name: 'The moor', about: 'Nobody’s land. A sign stands by the path.', at: [86, -40], w: 44, h: 40, seed: 31, rim: 16, sight: [-10, -10, 54, 50], top: 1.2, crops: ['leek', 'turnip', 'frostberry'], saplings: ['pine', 'frost_oak', 'spire'],
        rects: [['^', 0, 0, 17, 9], ['^', 0, 10, 7, 21]], stairs: [[13, 6, 15, 9]], streams: [[1.4, [40.6, -20], [41.2, 3], [42.2, 13], [41, 24], [42.2, 34], [42.4, 60]]],
        paths: [['dirt', 1, [22.5, 56], [22.5, 39], [24, 30], [20.6, 21], [15, 12.6], [14.5, 11]], ['dirt', 0.9, [21.4, 23], [29, 17], [34.5, 8], [34.5, -16]]],
        ways: { south: { at: [21, 39, 23, 39], to: 'home', into: 'north', out: [22, 36] }, north: { at: [33, 0, 35, 0], to: 'wild_0_0', into: 'south', out: [34, 3] } },
        sites: [{ piece: 'windmill', name: 'Hill top', at: [6, 5] }, { piece: 'mill', name: 'Black brook', at: [37, 22] }, { piece: 'sun_house', name: 'High ledge', at: [27, 9] }],
        things: [['sign', 26, 33, { find: { kind: 'sign', deed: 1, name: 'The moor' } }]], clear: [[25, 30, 31, 37]], glade: [[24, 34, 30, 45]],
        woods: [[2, 11, 36, 37, 0.14, ['pine', 'frost_oak', 'spire', 'pine'], 1.2, 1], [1, 1, 16, 8, 0.12, ['pine', 'spire'], 0.8, 1], [22, 6, 35, 15, 0.2, ['ice_rock', 'boulder'], 0.8, 1], [1, 11, 36, 37, 0.02, ['ice_rock'], 1, 1], [1, 22, 14, 36, 0.18, ['boulder', 'ice_rock'], 1, 1], [0, 0, 43, 39, 0.1, LOW, 0.3], [33, -10, 44, 50, 0.4, ['reeds']], ...around(44, 40, 0.5)],
      },
      // One lantern to the next along the shore. One of them has gone out.
      shore: {
        name: 'The black shore', about: 'Lanterns, one after the other. One of them is out.', at: [56, 136], w: 104, h: 46, seed: 23, rim: 16, sight: [-12, -12, 114, 56], pave: [0],
        rects: [['p', 72, 1, 74, 5]], stairs: [], streams: [[5.2, [59.4, -0.5], [80, -1], [104, -2], [132, -3]]],
        paths: [['dirt', 1.1, [17.5, -16], [17.5, 4], [22, 11], [32, 15.6], [44, 15.2], [56, 12], [68, 9.6], [84, 10.4], [94, 8.8], [120, 8.5]], ['dirt', 0.7, [33.5, 11.4], [33.2, 15]], ['dirt', 0.7, [46.5, 10.4], [46.6, 14.4]], ['dirt', 0.8, [75, 29.4], [86, 33], [97, 32.8], [120, 33.5]]],
        ways: { north: { at: [16, 0, 18, 0], to: 'home', into: 'south', out: [17, 3] }, east: { at: [103, 7, 103, 9], to: 'town', into: 'west', out: [100, 8] }, pines: { at: [103, 32, 103, 34], to: 'pines', into: 'west', out: [100, 33] } },
        wayside: [[46, 9, 0]], lot: 5, clear: [[41, 5, 50, 12], [56, 8, 60, 10], [55, 13, 61, 19], [55, 19, 62, 26], [59, 25, 72, 30], [71, 24, 79, 32], [27, 8, 37, 13]], glade: [[92, 10, 110, 15], [92, 35, 110, 41], [56, 16, 66, 20]],
        kept: [['h4', 33, 10, { piece: 'cottage_3' }], ['relic_1', 76, 25]], spots: { 7: [[32, 12], [36, 12], [29, 13]] },
        things: [
          ...row('lamp', [[15, 5], [20, 6], [19, 12], [28, 17], [37, 13], [42, 18], [50, 11], [54, 15], [64, 13], [70, 7], [80, 13], [88, 8], [98, 11]]), sign(22, 7, '↗ Home   Lantern Row ↘'), ['bench', 63, 8], ['bench', 84, 7], ['pier', 72, 5], ['boat', 76, 3], ['boat', 67, 3], ['stock', 75, 7, { kind: 2 }], ['flowers', 31, 11], ['snow_light', 32, 11], ['snow_light', 35, 11], ['stock', 36, 9, { kind: 1 }],
          ...[[26, 8], [28, 8], [26, 10], [28, 10], [24, 9]].map(([x, y]) => ['frost_bush', x, y, FRUIT]), chest(77, 28), ['camp', 74, 27], ['stump', 76, 31], node('crystals', 72, 25, 'crystal', 'Crystal'), node('ore', 8, 9, 'ore', 'Ore'), node('ore', 60, 41, 'ore', 'Ore', 1), ['hay', 38, 8],
        ],
        rule: { ...TRAIL, at: [58, 11], near: 2.4, lamp: [58, 9], trail: [[56, 17], [59, 20], [57, 24], [62, 26], [66, 28], [70, 27]], say: 'You shield the wick and it takes. Further in, something answers.' },
        woods: [...around(104, 46, 0.55, DARK), [0, 0, 14, 45, 0.34, DARK, 1.1], [21, 0, 55, 7, 0.34, DARK, 1.2], [15, 20, 103, 45, 0.33, DARK, 1.1], [18, 17, 103, 20, 0.08, ['frost_bush', 'boulder'], 1], [0, 0, 103, 45, 0.1, LOW, 0.3], [50, -14, 103, 8, 0.4, ['reeds']]],
      },
      // One long row over the water. The road comes in on the near side of the lake, so all of it is seen before one is there.
      town: {
        name: 'Lantern Row', pave: [0], edge: 'stone', at: [160, 108], w: 64, h: 52, seed: 24, rim: 16, sight: [-12, -16, 74, 62], top: 1.3, outlook: [42, 35, 7, 0.62, 330],
        rects: [['^', 0, 0, 63, 20]], stairs: [[55, 17, 58, 20]],
        peaks: [[4, -4.5, 3.4, 6], [12, -6, 3.8, 5.5], [21, -4, 3.2, 5.5], [30, -4.6, 4.6, 6.5], [39, -4, 3.3, 6], [48, -6, 3.8, 7], [58, -5, 3.2, 6], [-5, 5, 3.2, 6], [-6, 14, 3.4, 6], [-8, -8, 6.5, 10], [4, -12, 6, 9], [20, -12, 6.8, 10], [38, -12, 7, 10], [56, -12, 6, 9], [-12, 9, 6, 9]],
        streams: [[5.4, [-20, 26.6], [10, 26.2], [46.4, 26.4]]],
        paths: [
          ['dirt', 1.1, [-16, 36.5], [6, 36.4], [20, 35.2], [34, 35.4], [46, 34.8], [53, 31], [56.6, 26], [57, 20.6]], ['dirt', 0.9, [32, 35.8], [32.5, 44], [32.5, 68]], ['stone', 3, [4.5, 17], [57, 17]], ['stone', 3.5, [30.4, 10.6], [30.4, 15]], ['stone', 1.4, [57, 15.5], [80, 15.5]],
        ],
        ways: { west: { at: [0, 35, 0, 37], to: 'shore', into: 'east', out: [3, 36] }, east: { at: [63, 14, 63, 16], to: 'falls', into: 'west', out: [60, 15] }, south: { at: [31, 51, 33, 51], to: 'pines', into: 'north', out: [32, 48] } },
        kept: [
          ['hall', 29, 6], ['lm_dusk_lantern', 7, 13], ['guild', 23, 13], ['cantina', 38, 13], ['h6', 45, 13], ['h2', 16, 13, { piece: 'cottage_3' }], ['h5', 52, 13, { piece: 'cottage_1' }], ['town_stall', 35, 17], ['relic_4', 56, 13],
          ['town_lamps', 27, 9], ['town_lamps_1', 34, 9], ['town_lamps_2', 20, 14], ['town_lamps_3', 42, 14], ['town_lamps_4', 60, 13],
        ],
        spots: { 1: [[45, 15], [40, 15]], 2: [[24, 15], [26, 17]], 3: [[30, 8], [31, 12]], 4: [[29, 14], [33, 16], [20, 16], [42, 17]], 5: [[17, 15], [18, 18], [13, 16]], 8: [[52, 15], [49, 17], [54, 14]] },
        things: [
          ...row('lamp', [[12, 19], [19, 19], [26, 19], [33, 19], [40, 19], [47, 19], [53, 18], [59, 20], [8, 38], [16, 37], [29, 38], [38, 37], [47, 37], [55, 32], [34, 45]]), ['parapet', 8, 20, { kind: 0 }], ['parapet', 21, 20, { kind: 0 }], ['parapet', 35, 20, { kind: 0 }], ['parapet', 48, 20, { kind: 0 }],
          ['well', 26, 11, { find: { kind: 'well', name: 'Plaza Well' } }], ['pine', 34, 7, { kind: 1 }], ['snow_light', 33, 7], ['snow_light', 35, 8], ['bench', 15, 19], ['bench', 29, 19], ['bench', 43, 19], ['bench', 40, 38], ['workbench', 48, 14], ['stock', 47, 13, { kind: 0 }], ['stock', 25, 13, { kind: 1 }], ['stock', 40, 13, { kind: 2 }], ['flowers', 14, 14], ['flowers', 54, 14], ['snow_light', 51, 14], ['snow_light', 53, 14], ['snow_light', 15, 14], ['snow_light', 17, 14],
          ['boat', 14, 22], ['boat', 30, 23], ['boat', 42, 22], ['van', 60, 18], sign(51, 34, '↑ Lantern Row   ← Home', 'Town sign'), sign(34, 38, '← Home   Lantern Row →   ↙ The pines'), sign(28, 13, 'Guild ←   Town Hall ↑   Cantina →   Falls ↘'), ['hay', 59, 12],
        ],
        clear: [[0, 32, 58, 41], [26, 7, 34, 14], [56, 20, 63, 34]], glade: [[34, 42, 40, 57]],
        woods: [
          ...around(64, 52, 0.5, DARK).slice(1), [-15, -15, 78, 0, 0.42, DARK], [0, 1, 25, 9, 0.34, DARK, 0.9], [36, 1, 63, 9, 0.34, DARK, 0.9], [0, 10, 3, 14, 0.4, DARK, 0.6], [11, 9, 13, 11, 0.4, ['pine', 'spire'], 0.6], [40, 9, 42, 11, 0.4, ['pine', 'spire'], 0.6],
          [0, 42, 63, 51, 0.36, DARK, 1.2], [58, 22, 63, 42, 0.36, DARK, 1.1], [0, 36, 63, 51, 0.12, LOW, 0.3], [0, 1, 63, 13, 0.1, LOW, 0.3], [0, 30, 56, 34, 0.45, ['reeds']], [2, 38, 56, 41, 0.07, ['boulder', 'frost_bush'], 0.6],
        ],
      },
      // The rock wall behind the town: water that stopped in the middle of its fall, a light behind it, and beside it the way in.
      falls: {
        name: 'Hush Falls', about: 'Something still glows behind the ice.', at: [224, 92], w: 44, h: 48, seed: 6, rim: 16, sight: [-12, -16, 54, 56], top: 1.8, outlook: [35.5, 4.5, 2, 0.72, 300],
        rects: [['^', 0, 0, 43, 10], ['^', 0, 11, 9, 14], ['^', 0, 15, 5, 20], ['^', 0, 21, 1, 24], ['=', 19, 24, 21, 30]], stairs: [[33, 7, 35, 10]],
        peaks: [[5, -4.5, 3.4, 6], [12, -6, 4, 5.5], [22, -4.5, 3.6, 5.5], [30, -6, 4.4, 6.5], [38, -4.5, 3.2, 6], [-5, 5, 3.4, 6], [-6, 13, 3.6, 6], [-5, 20, 2.6, 5], [-8, -8, 6.5, 10], [4, -12, 6, 9], [20, -12, 7, 10], [38, -12, 6.5, 10], [-12, 9, 6, 9], [-12, 20, 5, 8]],
        streams: [[1.1, [16.4, 15.6], [13.6, 20], [15.6, 25.6], [20.5, 27], [28, 26], [36, 28.6], [46, 28.4], [64, 27]]], ice: [[2.6, [33, 19.6], [37.4, 20.6]]],
        paths: [
          ['dirt', 0.9, [-16, 31.5], [6, 31.5], [14, 33.4], [22, 34], [22.5, 48], [22.5, 64]], ['dirt', 0.9, [20.6, 33.6], [20.5, 28], [20.5, 22], [22.4, 17], [22.5, 14.6]], ['dirt', 0.8, [22.6, 16.6], [28.4, 14.4], [29, 11.4]], ['dirt', 0.8, [28.6, 14.6], [34.5, 13.6], [34.5, 11]], ['stone', 0.6, [34.5, 7], [34.6, 4.6]],
        ],
        ways: { west: { at: [0, 30, 0, 32], to: 'town', into: 'east', out: [3, 31] }, south: { at: [21, 47, 23, 47], to: 'still', into: 'north', out: [22, 44] }, under: { at: [28, 11, 29, 11], to: 'under', into: 'out', out: [28, 13] } },
        kept: [['lm_dusk_falls', 22, 13], ['relic_6', 38, 4]], clear: [[17, 14, 31, 23], [30, 15, 40, 24]], glade: [[-4, 33, 10, 39], [24, 39, 30, 53], [20, 28, 30, 34]],
        things: [
          ['mouth', 28, 11], ...row('lamp', [[4, 29], [12, 35], [18, 23], [23, 24], [25, 18], [31, 12], [36, 12], [24, 38]]), ['parapet', 18, 27, { turn: 1 }], ['parapet', 22, 27, { turn: 1, kind: 1 }], ['bench', 26, 20], ['bench', 36, 3], sign(24, 32, '↑ The falls   ← Lantern Row   ↙ The still lake'), ['ice_hole', 34, 20], ['bench', 32, 23], ['snow_light', 27, 12], ['snow_light', 30, 13],
          chest(40, 14), node('crystals', 41, 12, 'crystal', 'Crystal'), node('ore', 39, 11, 'ore', 'Ore'), node('ore', 7, 24, 'ore', 'Ore', 1), chest(39, 41), ['camp', 37, 42], node('ice_rock', 10, 26, 'rock', 'Rock', 1), ['frost_bush', 8, 17, FRUIT], ['frost_bush', 10, 16, FRUIT],
        ],
        rule: SLIDE,
        woods: [
          [-15, -15, 58, 0, 0.42, DARK], ...around(44, 48, 0.5, DARK).slice(1), [0, 1, 30, 9, 0.36, DARK, 0.8], [36, 1, 43, 9, 0.24, ['pine', 'spire'], 1.2], [0, 11, 5, 20, 0.4, DARK, 0.6], [6, 16, 12, 28, 0.2, ['pine', 'frost_oak', 'frost_bush'], 1],
          [2, 36, 18, 47, 0.32, TREES, 1.1], [27, 31, 43, 47, 0.3, TREES, 1.1], [0, 11, 43, 47, 0.12, LOW, 0.3], [10, 14, 43, 32, 0.4, ['reeds']], [26, 25, 43, 32, 0.1, ['frost_bush', 'boulder'], 1],
        ],
      },
      // The hall under the ice: wide, bright and blue. One slides from stone to stone, and under the floor something long turns in its sleep.
      under: {
        name: 'Under the ice', about: 'It is light in there, and it is smooth.', ikind: 'cave', below: { name: 'Under the ice', enter: 'It is light in here, and very smooth. You slide to the next stone.', tint: [14, 30, 70, 0.1], dark: ['rgba(6,14,44,0.4)', 330] }, earth: 'under_ice', cave: 1, fleeting: 1, at: [0, 0], top: 0, seed: 12, w: 34, h: 25, rim: 4, sight: [1, 1, 33, 25], stairs: [], start: { x: 7.5, y: 21 },
        rows: [
          '##################################', '##################################', '##################################', '##############...##..#############', '#########..##.............########', '########..................#..#####', '#######......................#####', '#####........................#####',
          '#####..........................###', '####............................##', '####...........................###', '###............................###', '##..............................##', '###.............................##', '#####...........................##', '#####..........................###',
          '####...........................###', '######.......................#####', '######.......................#####', '######....#.............##########', '#####......####...###.############', '#####......#######################', '#####......#######################', '#######..#########################', '##################################',
        ],
        streams: [], ice: [[10, [4, 11], [30, 11]]], under: [[8, 13], [14, 9], [20, 8], [25, 11], [23, 15], [16, 16], [11, 14]],
        paths: [['dirt', 3.2, [8, 19.5], [8, 19.51]], ['dirt', 3, [27.5, 6.8], [27.5, 6.81]], ['dirt', 2, [6, 8.2], [6, 8.21]], ['dirt', 2, [28.6, 16.4], [28.6, 16.41]]],   // where snow lies: the way in, the far shore and two small ones
        kept: [['relic_5', 27, 5]], woods: [],
        things: [
          ['sill', 7, 23], ['ice_rock', 5, 20], ['torch', 10, 21], ['stock', 9, 22, { kind: 1 }], ...row('ice_rock', [[16, 15], [28, 11], [23, 18], [23, 8], [23, 5], [23, 11], [9, 11], [6, 11], [25, 16], [7, 12], [17, 8], [19, 17]]),
          chest(28, 6), node('crystals', 28, 8, 'crystal', 'Crystal'), ['torch', 25, 7], chest(5, 7), node('crystals', 5, 9, 'crystal', 'Crystal', 1), node('crystals', 29, 15, 'crystal', 'Crystal'), node('ore', 29, 17, 'ore', 'Ore'), ['torch', 27, 17],
        ],
        ways: { out: { at: [7, 23, 8, 23], to: 'falls', into: 'under', out: [7, 21] } },
        rule: SLIDE,
      },
      // A lake that froze and never thawed. A path of trodden snow leads over it, past what sleeps there, to the ship that did not get off again.
      still: {
        name: 'The still lake', about: 'Do not fish it. Do not light it.', at: [224, 140], w: 56, h: 56, seed: 42, rim: 16, sight: [-12, -14, 66, 66], top: 1.6,
        rects: [['^', 0, 0, 15, 6], ['^', 0, 7, 7, 14], ['^', 30, 0, 55, 5]], stairs: [],
        peaks: [[5, -5, 3.4, 6], [13, -5, 3, 4.5], [34, -5.4, 3.2, 5], [44, -6, 4.2, 6.5], [53, -5, 3.2, 6], [-5, 6, 3, 6], [-8, -9, 6.5, 10], [40, -12, 6.5, 10], [54, -12, 6, 9]],
        streams: [], ice: [[2.3, [5.5, 33.5], [16, 33]], [8.6, [25, 30], [35, 28]], [4, [17, 24], [24, 26]], [3.4, [38, 36], [40, 38]]], under: [[20, 34], [28, 24], [37, 26], [38, 33], [29, 35]],
        paths: [
          ['dirt', 0.9, [22.5, -16], [22.5, 6], [18, 13], [12.6, 19], [11.6, 28], [13, 38], [20, 44], [31, 47.4], [41.5, 46.4]], ['dirt', 0.9, [-16, 28.5], [11.6, 28.5]], ['dirt', 0.9, [12, 29], [20, 32], [31, 31.4]], ['dirt', 0.8, [22, 7.4], [32, 11], [42, 10.4]], ['dirt', 0.8, [42, 10.6], [48.6, 18], [49.4, 30], [47, 39], [41.6, 46]], ['dirt', 1.5, [36, 22.6], [36.4, 22.6]],
        ],
        ways: { west: { at: [0, 27, 0, 29], to: 'pines', into: 'east', out: [3, 28] }, north: { at: [21, 0, 23, 0], to: 'falls', into: 'south', out: [22, 3] } },
        kept: [['door_wreck1', 42, 44], ['lm_dusk_coil', 31, 29], ['door_ruin1', 42, 8], ['relic_2', 50, 16]],
        things: [
          ...row('lamp', [[20, 5], [24, 7], [14, 20], [9, 26], [14, 33], [23, 47], [38, 48], [34, 12], [46, 13], [51, 27]]), sign(14, 26, '↑ The falls   ← The pines   The coil →'), ['bench', 13, 24, { turn: 1 }], ['ice_hole', 21, 25], ['ice_hole', 26, 36], chest(36, 22), ['snow_light', 35, 21], ['stock', 39, 47, { kind: 2 }], ['camp', 45, 48], ['stump', 46, 46], node('ore', 53, 9, 'ore', 'Ore'), node('ore', 52, 7, 'ore', 'Ore', 1), node('crystals', 53, 44, 'crystal', 'Crystal'), chest(53, 47), ...row('ice_rock', [[19, 28], [40, 25], [25, 22], [33, 35], [42, 31], [22, 37]]),
        ],
        clear: [[39, 6, 46, 12], [38, 41, 46, 50], [27, 26, 35, 33], [48, 14, 52, 18]], glade: [[-4, 30, 12, 42], [42, 47, 53, 55]], rule: SLIDE,
        woods: [[-15, -15, 70, 0, 0.42, DARK], ...around(56, 56, 0.5, DARK).slice(1), [0, 1, 14, 13, 0.36, DARK, 0.8], [31, 1, 55, 4, 0.36, DARK, 0.8], [1, 32, 10, 55, 0.3, TREES, 1.2], [10, 46, 36, 55, 0.28, TREES, 1.2], [47, 34, 55, 55, 0.26, TREES, 1.2], [44, 16, 55, 34, 0.12, PALE, 1.2], [24, 12, 44, 18, 0.14, PALE, 1.2], [0, 0, 55, 55, 0.1, LOW, 0.3]],
      },
      // Old dark pines: the bell somebody used to ring, and in the rock the seal nobody opened.
      pines: {
        name: 'Warden Vale', about: 'A bell hangs in there. Nobody has heard three strokes.', at: [160, 160], w: 64, h: 48, seed: 48, rim: 16, sight: [-12, -12, 74, 58], top: 1.6,
        rects: [['^', 4, 0, 27, 5], ['^', 38, 0, 63, 4]], stairs: [], streams: [], ice: [[2.4, [52, 21], [55, 23]]],
        peaks: [[8, -5, 3.4, 5], [16, -6, 4.2, 6], [24, -5, 3.2, 4.6], [43, -5, 3.2, 5], [52, -6, 4, 6], [61, -5, 3, 5], [14, -12, 6.5, 9], [52, -12, 6.5, 10]],
        paths: [['dirt', 0.9, [-16, 9.5], [8, 10], [20, 11.8], [32, 11.6], [46, 10.4], [56, 8.6], [80, 8.5]], ['dirt', 0.9, [32.5, -16], [32.5, 11]], ['dirt', 0.8, [16.5, 8.4], [16.8, 11]], ['dirt', 0.9, [32.6, 12], [34, 20], [42, 28.6], [46, 29]], ['dirt', 0.8, [38, 25.6], [26, 27], [13, 23.6]]],
        ways: { north: { at: [31, 0, 33, 0], to: 'town', into: 'south', out: [32, 3] }, west: { at: [0, 8, 0, 10], to: 'shore', into: 'pines', out: [3, 9] }, east: { at: [63, 7, 63, 9], to: 'still', into: 'west', out: [60, 8] } },
        wayside: [[50, 7, 0]], lot: 3, kept: [['door_cave2', 16, 7], ['lm_dusk_bell', 44, 26], ['relic_3', 12, 22]],
        things: [
          ...row('lamp', [[5, 12], [14, 9], [19, 9], [29, 9], [35, 13], [30, 4], [47, 8], [59, 10], [36, 23], [41, 30]]), sign(35, 9, '↑ Lantern Row   ← The shore   The still lake →'), ['bench', 46, 31], ['bench', 20, 24], ['stump', 28, 24], ['stump', 23, 30], chest(18, 40), ['camp', 20, 39], ['ice_hole', 53, 22], chest(60, 42), node('ore', 6, 30, 'ore', 'Ore'), node('ore', 7, 31, 'ore', 'Ore', 1), node('crystals', 16, 41, 'crystal', 'Crystal'), node('ice_rock', 48, 36, 'rock', 'Rock'), ['frost_bush', 27, 20, FRUIT], ['frost_bush', 28, 21, FRUIT],
        ],
        rule: { tick(q) { TRAIL.tick(q); SLIDE.tick(q); }, at: [44, 28], near: 1.7, trail: [[41, 33], [37, 35], [33, 34], [29, 37], [25, 36], [21, 38]], say: 'You pull the rope. One stroke. Between the pines a light goes on, then another.' },
        clear: [[12, 6, 21, 10], [40, 23, 49, 32], [47, 5, 54, 10], [16, 37, 22, 42], [28, 33, 42, 36], [22, 35, 30, 38], [10, 20, 14, 24]], glade: [[-4, 11, 10, 17], [54, 10, 70, 16], [42, 29, 52, 38]],
        woods: [...around(64, 48, 0.55, DARK), [4, 1, 27, 5, 0.4, DARK, 0.6], [38, 1, 63, 4, 0.4, DARK, 0.6], [0, 11, 63, 47, 0.33, ['pine', 'pine', 'spire', 'pine', 'frost_oak'], 1.1], [0, 0, 63, 47, 0.12, LOW, 0.3], [28, 5, 60, 10, 0.14, DARK, 1.4]],
      },
    },
  };
}
