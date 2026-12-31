// Sorn Station, in the desert: a yard, a bazaar, a court with a horn in it and a tea tent, in a ring. Written like mira_station.js.
//
//   ┌─────────────┐   ┌────────────┐
//   │ caravan yard├───┤   bazaar   │
//   └──────┬──────┘   └──────┬─────┘
//   ┌──────┴──────┐   ┌──────┴─────┐
//   │  ear court  ├───┤  tea tent  │
const SORN_STATION = {
  key: 'sorn', name: 'Sorn', start: 'yard', hall: { wall: 'daub', outside: 'mesas', light: 'dust', high: 3.1, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Souk', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Claims board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Sand map', opens: 'routes and warp', tab: 'warp' },
  },
  parts: {
    yard: {
      name: 'Caravan yard', at: [0, 0], start: { x: 10, y: 9 },
      doors: [{ to: 'bazaar', side: 'e', at: 5 }, { to: 'court', side: 's', at: 5 }],
      ship: { at: [5.5, 6.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'krag_voss', at: [12, 10], turn: 3.0, job: 'main', lines: ["Ran. From the... no. Warp drive. It spat me out in the dunes.", "There is sand in my coat. There is sand in the plan.", "The Combine wanted this desert. The desert did not sign."] },
        { look: 'sorn_hand1', name: 'Drover', at: [11, 3], turn: 2.4, rounds: [[11, 3, null, 2.4], [12, 13, 'carry', 1.57], [3, 13, null, 3.1]], lines: ["Beasts do not break down. They sit down.", "Move your ship a little left. No? Fine."] },
        { look: 'sorn_hand2', name: 'Sweeper', at: [2, 13], turn: 0.4, act: 'hoe', lines: ["I sweep the desert out. It says thank you and comes in.", "Forty years. Same sand, I think."] },
      ],
      map: Array(16).fill('..............'),
      ground: ['dddddddddddddd', 'dsssssssssdddd', 'dsssssssssdddd', 'dsssssssssdddd', 'dsssssssssdddd', 'dsssssssssssss', 'dsssssssssssss', 'dssssssssssddd', 'dsssssssssdddd', 'dsssssssssdddd', 'dsssssssssdddd', 'dssssssssddddd', 'ddddsssssddddd', 'dddddsssdddddd', 'dddddssddddddd', 'dddddssddddddd'],
      ways: [[10.5, 9, 13.8, 6, 1.1], [10.5, 10, 6, 15.8, 1.2], [10.5, 9, 11, 2, 1], [6, 13, 2, 13, 0.8]],
      things: [
        ['cradle', 2, 2], ['gantry', 1.5, 3], ['gantry', 1.5, 8], ['launch', 9, 7, { act: 'launch', turn: 1 }], ['planbench', 10, 0, { act: 'shipbay' }], ['dronecage', 0, 11, { act: 'drones', turn: 1 }],
        ['packs', 9, 12], ['packs', 10, 14], ['pots', 4, 0], ['rugs', 0, 14, { turn: 0 }], ['dune', 7, 0], ['dune', 0, 9, { turn: 1 }], ['dune', 9, 15], ['agave', 13, 1], ['agave', 0, 0], ['tentpole', 13, 13, { c: 0xa8482c }], ['agave', 13, 8], ['toolcart', 0, 3], ['barrels', 1, 0], ['barrel', 13, 0],
      ],
      hung: [['bay', 4.6, 'n', { w: 3.4, y: 0.1 }], ['chimes', 8.6, 'n'], ['niche', 5.6, 'w'], ['wallrug', 10.2, 'w', { c: 0x3f7a74 }], ['niche', 13.4, 'w'], ['wallrug', 2.6, 'w', { c: 0x8c2f28 }], ['niche', 12.6, 'n']],
      stains: [[5.5, 7, 1.1, 'oil'], [10.5, 8, 0.6, 'oil']], motes: 44,
    },
    bazaar: {
      name: 'Bazaar', at: [18, 0], start: { x: 3, y: 6 }, sun: 0.8,
      doors: [{ to: 'yard', side: 'w', at: 5 }, { to: 'tea', side: 's', at: 7 }],
      folk: [
        { look: 'sorn_hand3', name: 'Storekeeper', keeper: 1, turn: 1.57, lines: ["For you, a price. For your friend, another price.", "Everything here was found. Most of it was even lost."] },
        { id: 'sorn_ketch', at: [9, 5], turn: 2.4, offers: 'store' },
        { look: 'sorn_hand4', name: 'Rug seller', at: [12, 6], turn: 2.6, act: 'talk', lines: ["This one took a year. The stain took a minute.", "Feel it. Do not lean on it. Feel it."] },
        { look: 'sorn_hand1', name: 'Buyer', at: [4, 8], turn: 3.0, rounds: [[4, 8, 'talk', 3.0], [6, 6, null, -1.57], [11, 8, 'talk', 0.3]], lines: ["I came for one pot. That was spring.", "Never look at the thing you want."] },
      ],
      map: Array(11).fill('...............'),
      ground: ['sssssssssssssss', 'sssssssssssssss', 'dssssssssssssss', 'dddssssssssssss', 'dddssssssssssdd', 'ddddsssssssssdd', 'ddddsssssssssdd', 'dddsssssssssddd', 'ddsssssssssdddd', 'dssssssssdddddd', 'dsssssssssddddd'],
      ways: [[0.3, 6, 6, 5, 1.2], [6, 5, 8, 10.8, 1.2], [6, 5, 13, 5, 1], [6, 5, 3, 9, 0.8]],
      things: [
        ['souk', 3, 0, { act: 'store' }], ['stall', 10, 1, { c: 0xb07a2c }], ['rugs', 12, 7], ['stall', 0, 8, { c: 0x3f7a74 }], ['pots', 8, 0], ['pots', 13, 4], ['sacks', 14, 0], ['packs', 4, 9], ['tentpole', 1, 3, { c: 0xa8482c }], ['agave', 0, 0], ['crates', 13, 10], ['carpet', 6, 5, { w: 3, d: 2, c: 0x3a4a7a, c2: 0xc08a3c }], ['pots', 1, 0], ['barrel', 14, 9],
      ],
      hung: [['wallrug', 9.4, 'n', { c: 0x6a3a5a }], ['chimes', 14.1, 'n'], ['niche', 2.2, 'w'], ['wallrug', 8.6, 'w', { c: 0x8c2f28 }], ['niche', 10.2, 'w']],
      stains: [[12, 9, 0.5, 'ash']], motes: 44,
    },
    court: {
      name: 'Ear court', at: [0, 20], start: { x: 6, y: 3 }, sun: 0.95,
      doors: [{ to: 'yard', side: 'n', at: 5 }, { to: 'tea', side: 'e', at: 5 }],
      folk: [
        { id: 'fixer_toll', at: [3, 8], turn: 0.3, job: 'station' },
        { id: 'sorn_mags', at: [9, 6], turn: 2.6 },
        { look: 'sorn_hand2', name: 'Claim clerk', at: [12, 8], turn: 3.4, act: 'talk', lines: ["Three people own that dune. It is a small dune.", "Stamp, sand, stamp. The sand is so it dries."] },
      ],
      map: ['   ...........', '  ............', ' .............', ...Array(6).fill('..............'), ' ............ ', '  ..........  ', '   ........   '],
      ground: ['ddddssssdddddd', 'dddssssssddddd', 'ddssssssssdddd', 'dsssdddddssddd', 'dssddddddddsss', 'dssdddddddssss', 'dssdddddddssss', 'dssddddddddsss', 'dsssddddddsssd', 'ddssssssssssdd', 'ddddssssssdddd', 'dddddddddddddd'],
      ways: [[6, 0.3, 6, 3, 1.1], [6, 3, 3, 2.5, 0.8], [6, 3, 11, 4, 1], [11, 4, 13.8, 6, 1.1], [3, 4, 3, 9, 0.8], [3, 9, 11, 9, 0.9], [11, 9, 13, 6.5, 0.9]],
      things: [
        ['ear', 4, 5], ['claims', 0, 4, { act: 'jobs', turn: 1 }], ['sandtable', 8, 0, { act: 'warp' }], ['cushions', 8, 9], ['agave', 3, 0], ['agave', 13, 2], ['agave', 0, 8], ['agave', 2, 2], ['pots', 11, 0], ['dune', 3, 10], ['dune', 7, 9], ['packs', 1, 8, { turn: 0 }], ['agave', 13, 4],
      ],
      hung: [['chimes', 9.6, 'n'], ['niche', 4.4, 'n'], ['niche', 7.6, 'w'], ['wallrug', 12.2, 'n', { c: 0xb07a2c }]],
      stains: [], motes: 44,
    },
    tea: {
      name: 'Tea tent', at: [18, 20], start: { x: 8, y: 2 }, sun: 0.55, ambient: [0.34, 0.25, 0.2],
      doors: [{ to: 'bazaar', side: 'n', at: 7 }, { to: 'court', side: 'w', at: 5 }],
      folk: [
        { id: 'sorn_rahim', keeper: 1, turn: 1.57 },
        { id: 'sorn_ludo', at: [6, 5], turn: -0.5 },
        { look: 'sorn_hand3', name: 'Guest', at: [2, 9], turn: 0.2, act: 'talk', lines: ["Third glass. Now we may speak of business.", "Rahim's story is not finished. I arrived on Monday."] },
        { look: 'sorn_hand4', name: 'Guest', at: [11, 9], turn: 2.8, act: 'talk', lines: ["Do not bet with Ludo. Ludo bet me I would say that.", "Sit. The floor is the good chair."] },
      ],
      map: ['  ............ ', ' ..............', ...Array(7).fill('...............'), ' ............. ', '  ...........  '],
      ground: ['dddddddddddddbb', 'dddddddssdddddd', 'dddddssssddddbb', 'dddsssssssddddd', 'ddsssssssssdddd', 'sssssssssssdddd', 'sssssssssssdddd', 'ddsssssssssdddd', 'dddsssssssddddd', 'ddddsssssdddddd', 'ddddddddddddddd'],
      ways: [[8, 0.3, 7, 4, 1.1], [0.3, 6, 7, 5, 1.1], [7, 5, 11, 5, 1], [6, 5, 6, 9, 0.8]],
      things: [
        ['teabar', 9, 0, { act: 'talk' }], ['cushions', 3, 7], ['cushions', 9, 6], ['cushions', 3, 1], ['tentpole', 2, 0, { c: 0xa8482c }], ['tentpole', 0, 4, { c: 0x3f7a74 }], ['carpet', 6, 2, { w: 3, d: 3, c: 0x6a3a5a, c2: 0xc08a3c }], ['pots', 0, 8, { turn: 0 }], ['agave', 14, 5], ['pots', 12, 10], ['rugs', 6, 10, { turn: 0 }],
      ],
      hung: [['wallrug', 6, 'n', { c: 0x3f7a74 }], ['niche', 3.6, 'n'], ['wallrug', 7.9, 'w', { c: 0x8c2f28 }], ['niche', 2.6, 'w']],
      stains: [[11, 4, 0.5, 'oil']], motes: 26,
    },
  },
};
