// vesper_land.js: Vesper as she is walked, and what else is hers alone. Data only; the fields are those of content/mira_land.js.
//
//   The journey: home with pad, farm and a stream (today's map, today's tile numbers) · the leaf path up through the wet wood, over the old bridge ·
//   The Decks, where everybody lives on boards round the trunks, a gorge with two falls in their middle. From there the Singing Grove, Capwood with its
//   black pools, Listener's Hollow, and so back to home from the other side; the leaf path has a way of its own to Capwood. In the oldest tree beside
//   the path one climbs, floor by floor, to a nest among the leaves. West of the path lies a terrace one can buy, and behind it the wilds.
//   What stands beside a way tells where it leads: leaf gates to the Decks and their road, crystal trees to the grove, glowing caps to Capwood, mossy
//   stones to the Hollow, felled ferns to the terrace, a fence with flowers home.
{
  const TREES = ['jungle', 'jungle', 'tree_fern', 'jungle', 'crystal_tree'], DEEP = ['jungle', 'jungle', 'jungle', 'tree_fern'], SONG = ['crystal_tree', 'jungle', 'crystal_tree', 'tree_fern'], LOW = ['fern', 'wild', 'sedge', 'fern'], LUSH = ['fern', 'fern', 'wild', 'glowcap'], BERRY = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Glow berries' } }, GRAPE = { kind: 1, find: { kind: 'node', node: 'berry', name: 'Vine grapes' } };
  const chest = (x, y, turn) => ['chest', x, y, { turn, find: { kind: 'chest', name: 'Chest' } }], node = (piece, x, y, node, name, kind = 0) => [piece, x, y, { kind, find: { kind: 'node', node, name } }], sign = (x, y, text, name = 'Signpost') => ['sign', x, y, { find: { kind: 'sign', name, text } }], row = (id, l) => l.map(([x, y, o]) => [id, x, y, o]);
  const ore = (x, y, kind) => node('ore', x, y, 'ore', 'Ore', kind), gem = (x, y) => node('gemrock', x, y, 'rock', 'Crystal rock'), rock = (x, y, kind) => node('mossrock', x, y, 'rock', 'Mossy rock', kind), crystal = (x, y, kind) => node('crystals', x, y, 'crystal', 'Crystal', kind);
  const around = (w, h, thick, pieces = TREES, room = 1.1) => [[-15, -15, w + 14, -1], [-15, h, w + 14, h + 14], [-15, 0, -1, h - 1], [w, 0, w + 14, h - 1]].map(r => [...r, thick, pieces, room]);
  // Round hills past the edges at the back, [x, y, height, radius]: along y = 0 from x0 to x1, and along x = 0 from y0 to y1.
  const hills = (x0, x1, y0, y1) => [...Array.from({ length: Math.ceil((x1 - x0) / 9) }, (_, i) => [x0 + 4 + i * 9, [-5, -8, -6][i % 3], [3.6, 6.4, 4.4][i % 3], [6, 9, 6.5][i % 3]]), ...Array.from({ length: Math.ceil((y1 - y0) / 9) }, (_, i) => [[-6, -8.5, -5][i % 3], y0 + 4 + i * 9, [4.4, 6.2, 3.4][i % 3], [6.5, 9, 6][i % 3]])];
  // The railing of a deck: a post on every tile of a line.
  const rail = (x0, y0, x1, y1) => Array.from({ length: Math.max(x1 - x0, y1 - y0) + 1 }, (_, i) => ['fence', x0 + (x1 > x0 ? i : 0), y0 + (y1 > y0 ? i : 0)]);
  // The floors of the tree: solid wood w by h, hollowed out in rounds [x, y, radius] and passages [x0, y0, x1, y1].
  const hollow = (w, h, rounds, passages) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => rounds.some(([a, b, r]) => Math.hypot(x + 0.5 - a, y + 0.5 - b) < r) || passages.some(([a, b, c, d]) => x >= a && y >= b && x <= c && y <= d) ? '.' : '#').join(''));
  // A stair down asks first: nobody falls back a floor by chance.
  const below = (x, y, id = 'down') => ['tree_stair', x, y, { kind: 1, find: { kind: 'door', id, name: 'Stair down', asks: 1, tells: 'It winds down through the wood. Warm air comes up, and a note, very soft.' } }];
  // The rule of the tree. Its crystals sing one after the other, from where one stands to the stair that goes on; those before a blind
  // passage keep still. song: [[x, y], ...] in turn; still: those that never sing; nooks: [x, y, text], what is said there, once.
  const sings = (song, still, nooks) => ({ song, still, nooks, tick({ R, t, x, y, stand, mem, say }) {
    const beat = Math.floor(t / 1.1) % (R.song.length + 2); R.song.forEach(([a, b], i) => { stand[i] = [i === beat ? 'song_lit' : 'song', a, b, {}]; }); R.still.forEach(([a, b], i) => { stand['s' + i] = ['song', a, b, {}]; });
    R.nooks.forEach(([a, b, text], i) => { if (!mem[i] && Math.hypot(a + 0.5 - x, b + 0.5 - y) < 1.8) { mem[i] = 1; say(text); } });
  } });
  const TREE = { ikind: 'cave', earth: 'vesper_hollow', walls: 'wood', cave: 1, fleeting: 1, at: [0, 0], top: 0, rim: 4, stairs: [], streams: [], paths: [], woods: [] }, inside = (name, enter) => ({ name, enter, tint: [16, 26, 30, 0.2] });
  LANDS.vesper = {
    lay: 1, home: 'home', wilds: { seed: 5113, at: [14, -44], from: { area: 'terrace', way: 'north', x: 31 }, shut: [[1, 0, 3, 2]] },
    caves: { cave: { grows: [['glowcap', 'glowcap', 'pebbles'], 0.09] } },
    shots: {
      square: [['home', 84, 87, 'farmhouse', 'your house'], ['path', 33, 30, 'parapet', 'the old bridge'], ['town', 48, 65, 'leaf_gate', 'the town gate'], ['town', 47, 30, 'well', 'the well'], ['town', 52, 22, 'hall', 'the Town Hall']],
      find: [['home', 62, 93, 'ship', 'your ship'], ['home', 58, 97, 'camp', 'an old camp'], ['home', 57, 101, 'f_home_56_103', 'the chest there'], ['home', 54, 92, 's_49_88', 'an old hauler'], ['home', 53, 89, 'door_cave1', 'a cave']],
    },
    pastimes: {   // one thing more to do at each landmark: game/land_marks.js
      lm_vesper_choir: { do: 'play', ask: 'Sing with the crystals', verb: 'sing', hint: 'Tap the crystals', done: 'They have kept your tune. You hear it once more as you turn away.', gives: { crystal: 2 }, n: 6, voice: 'choir', tune: [3, 0, 1, 2, 5, 4], col: ['#6ff0f0', '#b98aff', '#ff8af0', '#6ff0f0', '#b98aff', '#ff8af0'], notes: [[-34, -92], [2, -146], [48, -150], [106, -84], [48, -40], [126, -34]] },
      lm_vesper_steps: { do: 'climb', ask: 'Go up the stair', verb: 'climb', hint: 'Tap to come down', done: 'Mist, leaves, and the ring humming at your back. The stair does lead somewhere.', gives: { corn: 3 }, view: [0.6, 40], voice: 'choir', way: [[24, -6], [82, -186]] },
      lm_vesper_caps: { do: 'call', ask: 'Shake the caps a little', verb: 'call', hint: 'Tap the three caps', done: 'Out of every cap they come. For a while you are what they steer by.', gives: { glowfruit: 2 }, n: 3, per: 6, voice: 'lamp', look: 'moth', col: ['#d9c8ff', '#a8fff0', '#ffd0ea', '#fff0b0'], at: [10, -70, 150, 90], notes: [[-30, -140], [54, -170], [96, -48]] },
      lm_vesper_listener: { do: 'light', ask: 'Stand still and listen', verb: 'listen', hint: 'Tap the glyphs as they answer', done: 'The glyph says it over and over, and now you hear it as well. It glows until morning.', gives: { grape: 3 }, voice: 'choir', col: '#6ff4ea', lamps: [[38, -42, 0.9], [-2, -14, 0.6], [40, 12, 0.6], [26, -150, 0.7], [64, -104, 0.7], [62, -146, 1.5]] },
    },
    areas: {
      // Today's map. Of the old village only the farm is left, with Tamsin and Cal; the road goes north, up into the trees.
      home: {
        name: 'Home', pave: [], at: [0, 0], w: 168, h: 144, seed: 21, rim: 16, sight: [-12, -14, 173, 150], start: { x: 60, y: 92 }, top: 1.5,
        rects: [['^', 46, 78, 57, 82], ['^', 48, 83, 55, 84], ['^', 0, 0, 28, 5], ['^', 44, 0, 88, 4], ['^', 106, 0, 108, 4], ['^', 117, 0, 160, 4], ['^', 0, 6, 5, 40], ['=', 113, 65, 119, 68]], stairs: [], peaks: [...hills(-3, 28, 0, 40), ...hills(43, 88, 0, 0), ...hills(117, 160, 0, 0)],
        streams: [[1.5, [112, -20], [112.6, 4], [117, 20], [112, 36], [113.6, 52], [116, 66.8], [121, 80], [127, 98], [124, 118], [127, 160]], [2.2, [52, 116], [56, 118.4]]],
        paths: [
          ['dirt', 3.4, [60, 92], [63, 92.6]], ['dirt', 1, [62, 91.4], [72, 91.4], [80, 89.6], [84.6, 86.6]], ['dirt', 1.1, [84.6, 87], [86.2, 82.4], [85.6, 76], [84, 66.4], [89.6, 50], [94, 30], [97.4, 14], [97.4, -16]], ['dirt', 0.8, [88.4, 65.6], [84.6, 66.2]],
          ['dirt', 1, [84, 66.6], [100, 66.4], [116, 66.8], [130, 67.6], [146, 72], [184, 72.4]], ['dirt', 0.9, [59, 94], [57.4, 100], [54, 104.4]], ['dirt', 0.9, [58, 92.4], [54, 91.4], [52, 88.6], [52, 86.4]], ['dirt', 0.9, [85, 77], [72, 68], [66, 64], [54, 46], [42, 24], [36.4, 6], [36.4, -16]], ['dirt', 0.8, [84.6, 85.4], [82.4, 83.6]], ['dirt', 0.7, [85, 85.6], [89, 86], [90.6, 82.2], [97, 82.2]], ['dirt', 0.7, [72, 91.4], [71.6, 88.4]], ['dirt', 0.7, [97, 82.6], [104, 82.4]],
        ],
        ways: { north: { at: [96, 0, 98, 0], to: 'path', into: 'south', out: [97, 3] }, terrace: { at: [35, 0, 37, 0], to: 'terrace', into: 'south', out: [36, 3] }, east: { at: [167, 71, 167, 73], to: 'listen', into: 'west', out: [164, 72] } },
        bare: [[56, 56, 96, 75], [76, 75, 90, 88], [101, 82, 108, 89], [84, 44, 96, 56], [88, 20, 100, 44], [91, 0, 103, 22], [96, 62, 122, 70], [120, 64, 167, 76], [44, 74, 59, 91], [66, 90, 82, 94], [50, 92, 58, 107], [32, 0, 42, 16], [32, 14, 50, 34], [44, 30, 62, 50], [54, 44, 72, 60], [68, 84, 76, 90], [108, 0, 122, 60], [116, 70, 132, 143], [48, 112, 60, 122], [0, 0, 28, 6], [44, 0, 88, 5], [116, 0, 160, 5], [0, 6, 6, 40]],
        kept: [['farmhouse', 82, 82], ['e22', 87, 83], ['barn', 104, 80], ['door_cave1', 52, 85], ['h1', 88, 64, { piece: 'cottage_2' }], ['h3', 71, 86, { piece: 'cottage_1' }], ['s_49_88', 48, 89], ['s_141_64', 141, 62], ['s_71_119', 71, 119], ['relic_3', 134, 80], ['relic_5', 66, 104]],
        things: [
          ['tree_fern', 33, 3], ['tree_fern', 33, 6], ['tree_fern', 40, 3], ['tree_fern', 33, 12], ['tree_fern', 41, 10], ['felled', 34, 8], ['stump', 33, 9], ...row('mossy', [[161, 69], [163, 69], [165, 69], [161, 75], [163, 75], [165, 75]]),   // the ways: terrace, Listener's Hollow
          ['bench', 78, 82, { turn: 1, find: { kind: 'thing', act: 'sit', name: 'The cane bench by your door', does: 'sit', text: 'Something small hums under the seat.' } }], ['flowers', 80, 83], ['flowers', 80, 84], ['stock', 79, 80, { kind: 1 }], ['stock', 88, 81, { kind: 0 }], ['lamp', 87, 87], ['lamp', 77, 90], ['lamp', 66, 89], ['lamp', 83, 74], ['lamp', 87, 60], ['lamp', 92, 46], ['lamp', 93, 28], ['lamp', 100, 12], ['lamp', 100, 3], sign(82, 64, '↑ The leaf path, The Decks   → Listener\'s Hollow   ↖ Fern Terrace   ↓ Home'),
          ['flowers', 91, 65], ['fence', 91, 63], ['fence', 91, 62], ['fence', 91, 61], ['bench', 92, 66], ['stock', 84, 62, { kind: 2 }], ['flowers', 73, 87], ['bench', 68, 87], ['stock', 69, 84, { kind: 1 }],
          ['parapet', 116, 64], ['parapet', 116, 69], ['lamp', 111, 64], ['lamp', 121, 70], ['lamp', 134, 66], ['lamp', 146, 69], ['lamp', 160, 70], ['lamp', 58, 48], ['lamp', 46, 28], ['lamp', 39, 6],
          ['camp', 58, 99], ['stump', 60, 100], chest(56, 103), ['lamp', 54, 88], ['tangle', 47, 91, GRAPE], ['glowbush', 60, 103, BERRY], ['glowbush', 50, 101, BERRY], rock(45, 86, 0), gem(59, 86), ['great_tree', 68, 77], ['great_tree', 110, 38], ['great_tree', 144, 84], ['great_tree', 40, 60], ['great_tree', 92, 124], ['great_tree', 26, 96], ['leaf_gate', 97, 9],
          ...row('mossy', [[43, 88], [72, 78], [109, 61], [124, 64], [61, 58]]), ['bench', 110, 69],
          ['jump_gate', 63, 88, { find: { kind: 'gate', id: 'jump_gate', name: 'Jump gate', about: 'Vines climb everything here but this.' } }],   // last: the dice of a thing hang on its place in the list
          ['sign', 89, 82, { find: { kind: 'sign', id: 'field_sign', field: 1, name: 'Your land' } }],
        ],
        spots: { 0: [[90, 66], [81, 85], [87, 68]], 6: [[66, 92], [70, 90], [58, 91]] },
        clear: [[54, 86, 78, 94], [76, 74, 90, 90], [82, 58, 94, 68], [44, 84, 58, 94], [54, 94, 62, 106]],
        woods: [
          ...around(168, 144, 0.5), [57, 56, 96, 74, 0.1, TREES, 1.4], [44, 74, 58, 84, 0.42, ['jungle', 'tree_fern', 'mossrock', 'crystal_tree'], 0.5], [0, 0, 160, 5, 0.4, DEEP, 0.9], [0, 6, 5, 40, 0.42, DEEP, 0.8], [40, 92, 56, 110, 0.18, TREES, 1.1], [84, 5, 110, 56, 0.14, TREES, 1.3], [118, 5, 166, 62, 0.1, TREES, 1.3], [28, 5, 74, 56, 0.1, TREES, 1.4],
          [4, 4, 163, 140, 0.09, LOW, 0.3], [105, 0, 132, 143, 0.4, ['reeds']], [48, 112, 60, 122, 0.4, ['reeds']], [44, 74, 122, 122, 0.05, ['wild', 'glowcap'], 0.3], [120, 74, 164, 140, 0.07, TREES, 1.3], [6, 60, 44, 140, 0.07, TREES, 1.3],
        ],
      },
      // Up through the wet wood, under leaves as large as sails, over the old bridge. Beside it stands the oldest tree of all, and it is hollow.
      path: {
        name: 'The leaf path', earth: 'vesper_decks', about: 'It drips, and something hums along.', at: [76, -88], w: 66, h: 88, seed: 22, rim: 16, sight: [-12, -14, 76, 98], top: 2.1, outlook: [60.5, 37.6, 1.6, 0.66, 300],
        rects: [['^', 0, 0, 24, 9], ['^', 0, 10, 20, 14], ['^', 0, 15, 8, 32], ['^', 59, 0, 65, 4], ['d', 56, 33, 64, 41], ['=', 30, 27, 36, 31], ['p', 31, 17, 35, 19]], stairs: [], peaks: [...hills(-3, 25, 0, 32), [60, -5, 3.6, 6], [66, -7, 5, 8]], falls: [[14, 16, 15, 0, 2.1], [14.2, 15.8, -1.2, 2.1, 4.6]],
        streams: [[1, [15, -8], [15.2, 4], [15, 15.4]], [1.7, [15, 16.6], [15, 17]], [0.85, [15, 17], [21, 21], [33, 22.4]], [1.4, [38, -16], [39.4, 6], [32, 20], [33, 36], [38, 50], [50, 58.6], [64, 60], [84, 61]]],
        paths: [
          ['dirt', 1.1, [21.4, 104], [21.4, 80], [12, 70], [9.4, 58], [15, 49], [24, 42], [28.6, 30.4], [33, 29.4], [38.6, 29.4], [44, 22], [54.4, 14], [55, 8], [51.4, 3], [51.4, -16]], ['dirt', 0.9, [39, 30], [46, 38], [52, 47], [58.6, 48.8], [82, 48.8]], ['dirt', 0.7, [23, 43], [18, 38.6]], ['dirt', 0.7, [42.6, 25], [52.5, 28]], ['dirt', 0.6, [16, 74.6], [30, 71], [36.6, 74]], ['dirt', 0.6, [45.4, 20.6], [40, 18.5], [31, 18.5], [28, 14]],
        ],
        ways: { south: { at: [20, 87, 22, 87], to: 'home', into: 'north', out: [21, 84] }, north: { at: [50, 0, 52, 0], to: 'town', into: 'south', out: [51, 3] }, east: { at: [65, 47, 65, 49], to: 'caps', into: 'west', out: [62, 48] }, hollow: { at: [58, 45, 59, 45], to: 'roots', into: 'out', out: [58, 47] }, nest: { at: [60, 35, 61, 35], to: 'crown', into: 'nest', out: [60, 37], asks: 1 } },
        wayside: [[52, 26, 0]], lot: 5, clear: [[48, 19, 57, 28], [12, 32, 22, 42], [30, 68, 40, 78], [54, 43, 63, 50]],
        kept: [['h4', 16, 37, { piece: 'cottage_3' }], ['h5', 44, 17, { piece: 'cottage_1', turn: 1 }], ['relic_1', 37, 75]], spots: { 7: [[19, 40], [24, 37], [13, 41]], 8: [[41, 28], [47, 19], [48, 40]] },
        things: [
          ...row('fence', [[18, 86], [18, 85], [18, 84], [18, 83], [25, 86], [25, 85], [25, 84]]), ['flowers', 19, 84], ['flowers', 24, 86], ...row('glowcap_lit', [[61, 51], [64, 45]]), ...row('glowcap', [[60, 51], [62, 52], [63, 51], [64, 51]]),   // home, Capwood
          ['split_tree', 58, 46], below(60, 35, 'nest'), ...rail(64, 34, 64, 41), ...rail(56, 41, 63, 41), ['chest', 62, 39, { find: { kind: 'chest', id: 'f_path_nest', name: 'A nest full of things' } }], ['bench', 58, 35], ['lamp', 58, 39], ['flowers', 62, 35],
          ['leaf_gate', 51, 2], ['leaf_gate', 9, 62], ['pier', 35, 18, { turn: 1 }], ['parapet', 33, 26], ['parapet', 33, 32], ['lamp', 28, 33], ['lamp', 39, 27], ['lamp', 24, 82], ['lamp', 17, 72], ['lamp', 13, 57], ['lamp', 18, 52], ['lamp', 27, 43], ['lamp', 47, 24], ['lamp', 51, 14], ['lamp', 57, 6], ['lamp', 45, 40], ['lamp', 56, 51], ['lamp', 63, 46],
          sign(23, 46, '↑ The Decks, over the old bridge   ↓ Home'), sign(42, 32, '↑ The Decks   ↘ The hollow tree, Capwood   ← Home'), ['great_tree', 32, 64], ['great_tree', 5, 50], ['great_tree', 33, 8], ['great_tree', 48, 9], ['great_tree', 48, 72], ['great_tree', 6, 80], chest(28, 12),
          ...row('glowbush', [[42, 26, BERRY], [47, 27, BERRY], [41, 34, BERRY], [48, 34, BERRY], [40, 24, BERRY], [50, 31, BERRY], [47, 40, BERRY]]), gem(45, 31), gem(51, 29), gem(50, 42), gem(44, 45), gem(56, 28), gem(47, 45), rock(26, 53, 1), rock(30, 57, 0), rock(43, 50, 1), ore(61, 26), ore(62, 29, 1), chest(60, 55), chest(5, 40), crystal(63, 53),
          ...row('tangle', [[11, 35, GRAPE], [11, 38, GRAPE], [13, 43, GRAPE], [20, 34, GRAPE], [22, 39, GRAPE], [10, 41, GRAPE]]), ['stock', 19, 36, { kind: 1 }], ['flowers', 14, 38], ['bench', 20, 42], ['camp', 34, 72], ['stump', 32, 73], ['bench', 47, 15], ['stock', 42, 14, { kind: 2 }], ['tree_fern', 24, 20], ['tree_fern', 11, 20], ...row('mossy', [[27, 46], [37, 24], [18, 66], [46, 54]]),
        ],
        woods: [
          ...around(66, 88, 0.55), [0, 0, 24, 14, 0.42, DEEP, 0.8], [0, 15, 8, 32, 0.45, DEEP, 0.7], [56, 0, 65, 4, 0.45, DEEP, 0.8], [0, 44, 65, 87, 0.17, TREES, 1.3], [9, 16, 30, 40, 0.12, TREES, 1.4], [38, 5, 65, 32, 0.13, SONG, 1.3], [40, 34, 65, 58, 0.1, SONG, 1.4], [0, 15, 65, 87, 0.16, LUSH, 0.3], [10, 10, 65, 66, 0.4, ['reeds']], [20, 84, 23, 87, 0.3, LOW, 0.3],
        ],
      },
      // A village on boards. Two decks and the walk between them, high over the gorge the water has cut; the mountain stands right behind.
      town: {
        name: 'The Decks', earth: 'vesper_decks', pave: [0, 1], at: [80, -158], w: 70, h: 70, seed: 23, rim: 16, sight: [-12, -16, 80, 80], top: 2.2, outlook: [22.5, 6.6, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 69, 7], ['^', 0, 8, 62, 11], ['^', 0, 12, 5, 34], ['d', 6, 12, 26, 38], ['d', 27, 27, 35, 33], ['d', 36, 12, 62, 38], ['=', 27, 44, 34, 46]], stairs: [[45, 35, 48, 38]],
        peaks: [...hills(-3, 70, 0, 36), [29, -14, 11, 11], [48, -13, 9, 10], [10, -14, 9, 10]], falls: [[28, 31.4, 12, 0, 2.2], [32.6, 34, 12, 0, 2.2], [28.8, 30.6, -1.2, 2.2, 5.4]],
        streams: [[1.6, [29.7, -9], [29.7, 12.4]], [0.6, [33.3, 1], [33.3, 12.4]], [0.7, [30, 2.6], [33.3, 4]], [2.6, [31, 14.6], [31, 15.6]], [1.7, [31, 16], [30.6, 28], [31.4, 44], [29, 56], [34, 70], [36, 88]]],
        paths: [
          ['dirt', 1.2, [47, 86], [47, 39]], ['dirt', 1.1, [47, 44.6], [58, 45.4], [86, 44.4]], ['dirt', 0.8, [46.6, 45], [31, 45.6], [22, 47], [13, 57]], ['dirt', 0.7, [40, 45.8], [37.4, 53]], ['dirt', 0.7, [47, 58], [55, 60]], ['dirt', 0.7, [14.6, 11.4], [22.4, 6.6]],
        ],
        ways: { south: { at: [46, 69, 48, 69], to: 'path', into: 'north', out: [47, 66] }, east: { at: [69, 43, 69, 45], to: 'grove', into: 'west', out: [66, 44] } },
        kept: [
          ['hall', 47, 17], ['guild', 20, 17], ['cantina', 40, 23, { turn: 1 }], ['h6', 12, 16], ['h2', 11, 32, { piece: 'cottage_3', turn: 1 }], ['town_stall', 55, 19], ['relic_0', 14, 5],
          ['town_lamps', 43, 31], ['town_lamps_1', 51, 33], ['town_lamps_2', 38, 32], ['town_lamps_3', 24, 28], ['town_lamps_4', 15, 34],
        ],
        spots: { 1: [[13, 19], [17, 24]], 2: [[20, 20], [24, 22]], 3: [[47, 20], [51, 23]], 4: [[48, 27], [40, 30], [22, 31], [56, 30]], 5: [[15, 31], [19, 35], [38, 30]] },
        things: [
          ['crystal_tree', 65, 41], ['crystal_tree', 68, 41], ['crystal_tree', 68, 48], ...row('lamp', [[47, 28], [53, 26], [48, 35], [41, 26], [18, 24], [11, 25], [22, 33], [31, 30]]),   // the grove; and light in the middle of the decks
          ['well', 45, 26, { find: { kind: 'well', name: 'Plaza Well' } }], ['great_tree', 60, 14], ['great_tree', 8, 28], ['great_tree', 38, 14], ['parapet', 31, 43], ['parapet', 31, 47], ['lamp', 25, 45], ['great_tree', 15, 50], ['great_tree', 64, 60], ['great_tree', 24, 62],
          ...rail(62, 12, 62, 38), ...rail(49, 38, 61, 38), ...rail(37, 38, 44, 38), ...rail(36, 34, 36, 38), ...rail(27, 33, 35, 33), ...rail(26, 34, 26, 38), ...rail(6, 38, 25, 38), ...rail(26, 13, 26, 26), ...rail(27, 27, 35, 27), ...rail(36, 13, 36, 26),
          ['lamp', 44, 40], ['lamp', 49, 40], ['lamp', 44, 52], ['lamp', 50, 62], ['lamp', 56, 43], ['lamp', 66, 47], ['lamp', 43, 19], ['lamp', 51, 19], ['lamp', 23, 19], ['lamp', 15, 20], ['lamp', 24, 9], ['bench', 20, 5, { turn: 1 }], sign(50, 56, '↑ The Decks   ↓ The leaf path, home', 'Town sign'), sign(50, 34, 'Town Hall ↑   Cantina ↖   ← Guild, Forge   The Singing Grove ↘'), sign(52, 43, 'The Singing Grove →   ↑ The Decks'),
          ['bench', 50, 26], ['bench', 54, 29, { turn: 1 }], ['flowers', 49, 24], ['flowers', 55, 25], ['flowers', 44, 21], ['flowers', 50, 20], ['stock', 57, 20, { kind: 1 }], ['stock', 52, 17, { kind: 2 }], ['stock', 42, 28, { kind: 1 }], ['bench', 42, 30, { turn: 1 }], ['workbench', 10, 19], ['stock', 8, 20, { kind: 0 }], ['stock', 17, 16, { kind: 1 }], ['stock', 23, 16, { kind: 2 }], ['flowers', 13, 34], ['bench', 14, 33, { turn: 1 }], ['flowers', 22, 26], ['bench', 23, 35], ['flowers', 57, 35], ['bench', 59, 32, { turn: 1 }], ['stock', 40, 35, { kind: 2 }], ['flowers', 38, 36], ['flowers', 9, 36], ['stock', 24, 13, { kind: 0 }],
          ...row('glowcap_lit', [[7, 14], [25, 22], [7, 24], [37, 27], [61, 24], [58, 36], [53, 13], [44, 13]]), ...row('flowers', [[18, 21], [15, 26], [20, 31], [44, 34], [53, 32], [59, 22], [46, 30]]), ['bench', 17, 27], ['bench', 19, 26, { turn: 1 }], ['bench', 46, 32], ['bench', 57, 24, { turn: 1 }], ['jars', 24, 24], ['jars', 54, 21], ['jars', 38, 21], ['stock', 58, 28, { kind: 1 }], ['stock', 8, 34, { kind: 2 }], ['workbench', 58, 13], ['lamp', 41, 35], ['lamp', 58, 31], ['lamp', 19, 30],
          ['pickup', 53, 49], ['van', 42, 54], ['stock', 41, 47, { kind: 1 }], ['stock', 51, 50, { kind: 2 }], ['leaf_gate', 47, 63], ...row('glowbush', [[40, 44, BERRY], [56, 41, BERRY], [38, 56, BERRY]]), ['bench', 36, 54], chest(22, 44), chest(4, 9), gem(12, 58), gem(16, 62), rock(56, 64, 0), ...row('mossy', [[42, 41], [52, 41], [35, 58], [20, 48]]),
        ],
        clear: [[42, 39, 52, 48], [33, 48, 42, 58], [50, 57, 58, 62], [18, 2, 26, 11]],
        woods: [
          ...around(70, 70, 0.55), [0, 0, 69, 11, 0.4, DEEP, 0.9], [0, 12, 5, 34, 0.45, DEEP, 0.6], [0, 39, 43, 69, 0.2, TREES, 1.3], [50, 39, 69, 69, 0.18, TREES, 1.4], [63, 8, 69, 38, 0.3, DEEP, 1], [27, 13, 35, 26, 0.5, LUSH, 0.2], [24, 13, 40, 69, 0.45, ['reeds']], [0, 8, 69, 69, 0.14, LUSH, 0.3],
        ],
      },
      // Trees of crystal, and in the middle the Choir, which hums back. The Wardens built stairs here that lead to nothing one can see.
      grove: {
        name: 'The Singing Grove', about: 'Stand still a moment. It is not the wind.', at: [150, -150], w: 56, h: 90, seed: 41, rim: 16, sight: [-12, -16, 66, 100], top: 2, outlook: [10.5, 14, 1.9, 0.72, 300],
        rects: [['^', 0, 0, 55, 7], ['^', 0, 8, 28, 12], ['^', 0, 13, 13, 17], ['^', 0, 18, 6, 27]], stairs: [[15, 9, 17, 12]], peaks: [...hills(-3, 56, 0, 28), [30, -14, 10, 11], [8, -14, 9, 10]],
        streams: [[1.9, [10, 57], [14, 60], [18, 59]]],
        paths: [
          ['dirt', 0.9, [-16, 36.4], [8, 36.4], [20, 36], [28, 42], [27, 58], [31, 72], [28.4, 84], [28.4, 106]], ['dirt', 0.8, [28, 42], [35, 34], [36.4, 25]], ['dirt', 0.8, [18, 36], [16.4, 24], [16.4, 13]], ['dirt', 0.7, [16.4, 10], [10.6, 14]], ['dirt', 0.8, [27.6, 56], [40, 55], [43.4, 51]], ['dirt', 0.6, [31, 71], [40, 73], [46, 78]],
        ],
        ways: { west: { at: [0, 35, 0, 37], to: 'town', into: 'east', out: [3, 36] }, south: { at: [27, 89, 29, 89], to: 'caps', into: 'north', out: [28, 86] } },
        kept: [['lm_vesper_choir', 24, 32], ['lm_vesper_steps', 35, 23], ['door_ruin1', 43, 49], ['relic_4', 47, 79]],
        things: [
          ['leaf_gate', 8, 36, { turn: 1 }], ...row('glowcap_lit', [[25, 86], [32, 86]]), ...row('glowcap', [[24, 85], [25, 88], [24, 87], [32, 84], [33, 87], [32, 88]]),   // the Decks, Capwood
          ['bench', 21, 38], ['bench', 8, 12, { turn: 1 }], ['lamp', 12, 38], ['lamp', 28, 37], ['lamp', 19, 24], ['lamp', 38, 27], ['lamp', 30, 50], ['lamp', 40, 52], ['lamp', 34, 70], ['lamp', 25, 83], ['lamp', 14, 10], sign(30, 45, '← The Decks   ↗ The Green Steps   ↘ The old hall   ↓ Capwood'),
          ['chest', 47, 14, { find: { kind: 'chest', id: 'f_grove_glade', name: 'A chest under fern' } }], crystal(44, 13), crystal(49, 17, 1), gem(12, 44), gem(9, 47), gem(15, 46), gem(48, 40), gem(50, 43), gem(47, 60), ore(51, 48), ore(51, 52, 1), rock(38, 62, 0), rock(20, 70, 1), ...row('glowbush', [[21, 45, BERRY], [18, 48, BERRY], [34, 60, BERRY], [22, 64, BERRY]]),
          ['great_tree', 8, 70], ['great_tree', 48, 70], ['great_tree', 52, 34], ['bench', 20, 57], ...row('mossy', [[31, 27], [40, 21], [46, 51], [34, 66], [44, 80]]), chest(12, 80),
        ],
        clear: [[18, 27, 32, 38], [30, 18, 42, 28], [40, 45, 47, 54], [44, 12, 49, 16], [43, 76, 50, 81]],
        woods: [
          ...around(56, 90, 0.55, SONG), [0, 0, 55, 7, 0.42, DEEP, 0.9], [0, 8, 28, 12, 0.36, DEEP, 1], [0, 13, 13, 27, 0.36, DEEP, 1], [40, 8, 55, 22, 0.34, DEEP, 1], [0, 28, 55, 60, 0.13, SONG, 1.3], [0, 60, 55, 89, 0.2, SONG, 1.3], [14, 13, 55, 34, 0.12, SONG, 1.3], [0, 13, 55, 89, 0.16, LUSH, 0.3], [6, 52, 22, 64, 0.4, ['reeds']],
        ],
      },
      // The low wood: black water, boards over it, and caps as wide as houses that light the way by themselves.
      caps: {
        name: 'Capwood', about: 'Mind the boards. The water does not say how deep it is.', at: [142, -60], w: 60, h: 60, seed: 5, rim: 16, sight: [-12, -14, 70, 70], top: 1.6,
        rects: [['^', 0, 0, 30, 4], ['^', 0, 5, 10, 9], ['^', 0, 10, 4, 14], ['^', 42, 0, 59, 4], ['p', 29, 31, 31, 40], ['p', 46, 49, 48, 53]], stairs: [], peaks: [...hills(-3, 30, 0, 14), ...hills(43, 60, 0, 0)],
        streams: [[1.3, [-18, 32.6], [2, 33], [12, 34.6]], [2.9, [13, 35], [21, 37]], [2.4, [21, 37], [32, 36], [38, 39]], [1.1, [38, 39], [42, 42.6]], [1.1, [52, 46], [50.6, 49.4], [47, 51], [43.4, 49.4], [42, 46], [43.4, 42.6], [47, 41], [50.6, 42.6], [52, 46]], [1.2, [51, 48], [60, 50.6], [78, 51]], [1.8, [10, 50], [14, 52]]],
        paths: [
          ['dirt', 0.9, [36.4, -16], [36.4, 8], [33, 16], [31, 28], [30.5, 34], [30.5, 44], [38, 54.6], [40.4, 60], [40.4, 76]], ['dirt', 0.9, [-16, 20.4], [6, 20.4], [18, 24], [31, 27.4]], ['dirt', 0.8, [32, 24], [42, 24.6], [47.4, 25.4]],
        ],
        ways: { north: { at: [35, 0, 37, 0], to: 'grove', into: 'south', out: [36, 3] }, west: { at: [0, 19, 0, 21], to: 'path', into: 'east', out: [3, 20] }, south: { at: [39, 59, 41, 59], to: 'listen', into: 'north', out: [40, 56] } },
        kept: [['lm_vesper_caps', 23, 20], ['door_wreck1', 48, 23], ['relic_2', 9, 27]],
        things: [
          ['crystal_tree', 33, 3], ['crystal_tree', 33, 6], ['crystal_tree', 40, 3], ['leaf_gate', 8, 21, { turn: 1 }], ...row('mossy', [[37, 58], [37, 56], [37, 54], [44, 58], [44, 56]]),   // the grove, the leaf path, Listener's Hollow
          ['chest', 47, 46, { find: { kind: 'chest', id: 'f_caps_islet', name: 'A chest on the islet' } }], ['pier', 30, 35], ['pier', 30, 40], ['pier', 47, 53], ['lamp', 33, 30], ['lamp', 28, 43], ['lamp', 34, 13], ['lamp', 39, 5], ['lamp', 10, 24], ['lamp', 43, 53], ['lamp', 44, 27], ['bench', 26, 26], sign(34, 28, '↑ The Singing Grove   ← The leaf path   ↓ Listener\'s Hollow'),
          ['great_tree', 54, 38], ['great_tree', 8, 42], ['great_tree', 20, 54], ['great_tree', 50, 12], ['hull_rib', 52, 26, { kind: 0 }], ['hull_rib', 42, 19, { kind: 1 }], ['stock', 51, 27, { kind: 2 }], ['stock', 44, 21, { kind: 1 }], ['old_wreck', 55, 30], ore(54, 20), ore(56, 23, 1), rock(38, 32, 0), rock(12, 15, 1), gem(24, 46), gem(27, 49), ['camp', 24, 48], chest(56, 56), chest(6, 54), ['glowcap', 45, 47], ['glowcap', 48, 44], ['tree_fern', 45, 44], ['tree_fern', 49, 47],
          ...row('glowbush', [[14, 28, BERRY], [38, 20, BERRY], [36, 48, BERRY], [16, 46, BERRY]]), ...row('mossy', [[20, 28], [28, 22], [34, 47], [52, 33], [12, 24]]),
        ],
        clear: [[18, 15, 29, 27], [44, 19, 53, 28], [44, 44, 50, 48], [44, 50, 50, 56], [6, 24, 12, 29]],
        woods: [
          ...around(60, 60, 0.55, DEEP), [0, 0, 30, 9, 0.42, DEEP, 0.8], [0, 10, 4, 14, 0.42, DEEP, 0.8], [42, 0, 59, 4, 0.42, DEEP, 0.8], [0, 5, 59, 59, 0.15, DEEP, 1.4], [0, 5, 59, 59, 0.13, ['glowcap', 'glowcap', 'fern'], 0.2], [0, 28, 59, 56, 0.42, ['reeds']], [0, 5, 59, 59, 0.1, LOW, 0.3],
        ],
      },
      // It sits with its ear to the ground, as it has since before the trees. Whoever came to live here kept their distance, and swept its path.
      listen: {
        name: 'Listener\'s Hollow', about: 'Somebody is listening. You find yourself walking softly.', at: [168, 0], w: 52, h: 84, seed: 44, rim: 16, sight: [-12, -14, 62, 94], top: 1.7,
        rects: [['^', 0, 0, 8, 44], ['^', 20, 0, 51, 5], ['^', 26, 6, 48, 8]], stairs: [], peaks: [...hills(21, 52, 0, 0), ...hills(0, 0, 0, 44)], streams: [[2.6, [38, 56], [42, 60], [41, 64]], [0.8, [41, 64], [46, 72], [68, 75]]],
        paths: [['dirt', 0.9, [14.4, -16], [14.4, 8], [18, 22], [25, 34], [23, 50], [13, 64], [6, 72.4], [-16, 72.4]], ['dirt', 0.8, [17, 18], [28, 15], [36.4, 13]], ['dirt', 0.6, [24, 46], [34, 48], [43, 44]]],
        ways: { north: { at: [13, 0, 15, 0], to: 'caps', into: 'south', out: [14, 3] }, west: { at: [0, 71, 0, 73], to: 'home', into: 'east', out: [3, 72] } },
        kept: [['lm_vesper_listener', 27, 31], ['door_cave2', 36, 11], ['relic_6', 44, 43]],
        things: [
          ...row('glowcap_lit', [[11, 3], [18, 3]]), ...row('glowcap', [[11, 1], [10, 2], [11, 5], [18, 1], [19, 4], [18, 6]]), ...row('fence', [[1, 69], [2, 69], [3, 69], [4, 69], [1, 75], [2, 75], [3, 75], [4, 75]]), ['flowers', 5, 69], ['flowers', 5, 75],   // Capwood, home
          ['bench', 22, 38], ['lamp', 17, 10], ['lamp', 21, 27], ['lamp', 28, 38], ['lamp', 33, 15], ['lamp', 39, 14], ['lamp', 20, 56], ['lamp', 9, 69], sign(20, 24, '↑ Capwood   ↓ Home   The sealed door ↗'), ['bench', 36, 60, { turn: 1 }],
          ['great_tree', 48, 30], ['great_tree', 34, 72], ['great_tree', 12, 54], gem(44, 14), gem(47, 17), ore(43, 34), ore(46, 36, 1), rock(30, 66, 0), rock(14, 40, 1), crystal(48, 50), chest(48, 78), chest(12, 28), ['camp', 32, 57], ['stump', 34, 58], ...row('glowbush', [[31, 42, BERRY], [18, 44, BERRY], [36, 24, BERRY]]), ...row('mossy', [[33, 33], [22, 30], [30, 13], [42, 12], [16, 60]]),
        ],
        clear: [[19, 26, 34, 38], [32, 9, 41, 16], [40, 40, 47, 46], [30, 52, 42, 64]],
        woods: [...around(52, 84, 0.52), [0, 0, 8, 44, 0.42, DEEP, 0.8], [20, 0, 51, 8, 0.42, DEEP, 0.8], [9, 9, 51, 83, 0.12, TREES, 1.4], [38, 14, 51, 50, 0.16, SONG, 1.2], [9, 5, 51, 83, 0.15, LUSH, 0.3], [32, 50, 51, 76, 0.42, ['reeds']]],
      },
      // A terrace of ferns beside home, a stream along its side: whoever has its deed can clear it, power it and build.
      terrace: {
        salt: 12, name: 'Fern Terrace', about: 'Wild and wet. A sign stands by the path.', at: [14, -44], w: 46, h: 44, seed: 31, rim: 16, sight: [-10, -10, 56, 54], top: 1.4, crops: ['glowfruit', 'corn', 'grape'],
        rects: [['^', 0, 0, 19, 12], ['^', 20, 0, 25, 8]], stairs: [[8, 9, 10, 12]], streams: [[1.4, [41.4, -20], [41.6, 0], [40.4, 12], [41.2, 24], [40.4, 36], [41, 62]]],
        paths: [['dirt', 1, [22.5, 60], [22.5, 40], [21, 32], [23, 25], [16, 19], [9.5, 15]], ['dirt', 0.9, [23, 25], [30, 18], [32.5, 8], [32.5, -16]]],
        ways: { south: { at: [21, 43, 23, 43], to: 'home', into: 'terrace', out: [22, 40] }, north: { at: [31, 0, 33, 0], to: 'wild_0_0', into: 'south', out: [32, 3] } },
        sites: [{ piece: 'windmill', name: 'Hill', at: [13, 7] }, { piece: 'sun_house', name: 'Clearing', at: [30, 27] }, { piece: 'mill', name: 'Stream', at: [37, 20] }],
        things: [['sign', 25, 37, { find: { kind: 'sign', deed: 1, name: 'Fern Terrace' } }]], clear: [[24, 34, 30, 41]],
        woods: [[1, 14, 38, 41, 0.1, ['jungle', 'tree_fern', 'jungle', 'crystal_tree'], 1.2, 1], [1, 1, 25, 11, 0.11, ['jungle', 'tree_fern'], 0.8, 1], [1, 14, 38, 41, 0.036, ['mossrock'], 1, 1], [25, 9, 38, 19, 0.13, ['mossrock', 'gemrock'], 0.9, 1], [1, 1, 25, 11, 0.04, ['mossrock'], 0.8, 1], [36, -10, 45, 50, 0.4, ['reeds']], [0, 0, 45, 43, 0.12, LOW, 0.3], ...around(46, 44, 0.5)],
      },
      // The oldest tree, from inside: three floors, warm and never quite dark.
      roots: {
        ...TREE, name: 'The hollow tree', about: 'It is warm in there, and it hums.', below: inside('The hollow tree', 'Warm, and never quite dark. Listen: the crystals sing in turn, and they sing the way up.'), seed: 9, w: 36, h: 30, sight: [1, 1, 35, 30], start: { x: 17, y: 25 },
        rows: hollow(36, 30, [[18, 18, 7.6], [6.5, 14, 3.3], [29.5, 14.5, 3.3], [19, 5.4, 3.2]], [[9, 14, 12, 16], [23, 14, 27, 16], [17, 8, 19, 12], [17, 25, 18, 28]]),
        things: [['sill', 17, 28], ['tree_stair', 18, 3], ...row('glowcap_lit', [[13, 22], [22, 21], [22, 12], [13, 13]]), ...row('glowcap', [[5, 12], [7, 16], [28, 13], [30, 16], [20, 6], [17, 14], [24, 19], [11, 19]]), ['bench', 5, 13, { turn: 1 }], ['stock', 7, 12, { kind: 1 }], chest(30, 13), crystal(28, 16), ['bench', 14, 24], node('crystals', 24, 22, 'crystal', 'Crystal', 1)],
        ways: { out: { at: [17, 28, 18, 28], to: 'path', into: 'hollow', out: [17, 25] }, up: { at: [18, 3, 19, 3], to: 'heart', into: 'down', out: [18, 5] } },
        rule: sings([[15, 23], [14, 19], [16, 13], [20, 9]], [[12, 17], [23, 17]], [[6, 14, 'Blind. But somebody sat here often: the wood is worn smooth.'], [29, 15, 'No way on. It smells of honey here.']]),
      },
      heart: {
        ...TREE, name: 'The heart of the tree', about: 'You can feel it drink.', below: inside('The heart of the tree', 'The wood ticks. Somewhere above you leaves are moving.'), seed: 10, w: 40, h: 28, sight: [1, 1, 39, 28], start: { x: 9, y: 20 },
        rows: hollow(40, 28, [[10, 19, 5], [21, 13, 5.4], [32.5, 20.5, 3.6], [33, 7, 3.6], [9.5, 7, 3.2]], [[13, 14, 17, 17], [25, 15, 30, 19], [25, 8, 30, 10], [9, 9, 10, 14], [11, 8, 17, 9]]),
        things: [below(8, 20), ['tree_stair', 32, 5], ...row('glowcap_lit', [[7, 17], [18, 10], [23, 17], [35, 8]]), ...row('glowcap', [[12, 22], [20, 17], [24, 10], [31, 22], [34, 19], [8, 6], [31, 8]]), chest(34, 22), ['stock', 8, 8, { kind: 2 }], ['bench', 10, 5], crystal(33, 18), ['bench', 21, 9]],
        ways: { down: { at: [8, 20, 9, 20], to: 'roots', into: 'up', out: [10, 18], asks: 1 }, up: { at: [32, 5, 33, 5], to: 'crown', into: 'down', out: [32, 7] } },
        rule: sings([[12, 17], [17, 13], [23, 11], [29, 11], [35, 6]], [[25, 16], [12, 10], [9, 14]], [[32, 20, 'The sap has run here, and set. There is a leaf in it.'], [9, 7, 'A child has cut four heights into the wood, and a name: Fen.']]),
      },
      crown: {
        ...TREE, name: 'Under the crown', about: 'Daylight, through a knot in the wood.', below: inside('Under the crown', 'Light comes in at the knots. One more stair.'), seed: 11, w: 32, h: 26, sight: [1, 1, 31, 26], start: { x: 9, y: 18 },
        rows: hollow(32, 26, [[11, 16, 6], [23.5, 8, 4], [24, 19, 3.2], [8, 5.4, 2.8]], [[14, 9, 20, 12], [16, 17, 21, 19], [8, 7, 9, 11]]),
        things: [below(8, 19), ['tree_stair', 23, 5], ...row('glowcap_lit', [[15, 19], [7, 13], [20, 7]]), ...row('glowcap', [[12, 21], [13, 12], [25, 9], [25, 20], [8, 5]]), ['daylight', 11, 15], ['daylight', 23, 9], chest(9, 4), ['bench', 25, 17], ['stock', 23, 20, { kind: 1 }]], kept: [['relic_7', 25, 6]],
        ways: { down: { at: [8, 19, 9, 19], to: 'heart', into: 'up', out: [10, 17], asks: 1 }, nest: { at: [23, 5, 24, 5], to: 'path', into: 'nest', out: [23, 7] } },
        rule: sings([[13, 18], [15, 13], [19, 13], [21, 10]], [[17, 16], [10, 11]], [[24, 19, 'Feathers, very large ones. Nobody is at home.'], [8, 5, 'Whoever slept here kept everything they ever found.']]),
      },
    },
  };
  // No crown stands before anything that can be found: nothing grows where it would, on the near side of it.
  for (const a of Object.values(LANDS.vesper.areas)) if (!a.cave) for (const [, x, y] of [...a.things.filter(q => q[3] && q[3].find), ...(a.kept || []).filter(q => /^(relic|s)_/.test(q[0]))]) (a.clear = a.clear || []).push([x + 1, y + 1, x + 5, y + 5], [x + 2, y, x + 4, y], [x, y + 2, x, y + 4]);
}
