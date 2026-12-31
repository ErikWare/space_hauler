// Wrecker's Anchorage: four holds of a dead freighter, one behind the other. Written like mira_station.js.
//
//   ┌─ sorting floor ─┐    ┌──── bridge ───┐
//   └────────┬────────┘    └─────┬─────────┘
//     ┌──────┴────┐       ┌──────┴──────────┐
//     │ cut berth ├───────┤   belly bar     │
const WRECK_STATION = {
  key: 'wreck', name: 'Anchorage', start: 'berth', hall: { wall: 'hull', outside: 'hulks', light: 'salvage', high: 3.4, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Parts hatch', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Door board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Old cockpit', opens: 'routes and warp', tab: 'warp' },
    ships: { name: 'Ships', opens: 'ships to buy', tab: 'ships' },
  },
  parts: {
    berth: {
      name: 'Cut berth', at: [0, 0], start: { x: 10, y: 10 },
      doors: [{ to: 'bar', side: 'e', at: 9 }, { to: 'sorting', side: 'n', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'krag_voss', at: [12, 6], turn: 2.2, job: 'main', lines: ["Three stations before breakfast. The drive... give me a moment.", "They cut ships here. I do not watch.", "Count your landing gear before you leave."] },
        { id: 'wreck_kolya', at: [10, 13], turn: -1.0, offers: 'ships' },
        { look: 'wreck_hand1', name: 'Cutter', at: [1, 5], turn: 0.1, act: 'mine', lines: ["Is this one yours? Pity.", "Nice weld. Shame if someone un-welded it."] },
        { look: 'wreck_hand4', name: 'Stripper', at: [5, 14], turn: 2.0, rounds: [[5, 14, 'pick', 2.0], [11, 4, null, 0.4], [12, 11, 'talk', 1.57]], lines: ["Everything comes off if you turn it long enough.", "I put it back. Most of it. Go fly."] },
      ],
      map: ['   ...........', ' .............', ...Array(12).fill('..............'), ' ............ ', '   .........  '],
      ground: ['ppppppppggpppp', 'ppgggggpppprpp', 'ppggggggpppppp', 'pggggggggppppp', 'pggggggggpprrp', 'pggggggggppppp', 'pggggggggppppp', 'pggggggggppppp', 'pggggggggpppgg', 'pgggggggggpggg', 'pgggggggggpggg', 'ppggggggpppppp', 'ppgggggppppppp', 'rpppppppprpppp', 'pppprppppppppp', 'pppppppppppppp'],
      ways: [[10.5, 10, 13.8, 10, 1.2], [10.5, 10, 10, 0.3, 1.2], [10, 13, 3, 13, 0.9]],
      things: [
        ['cradle', 2, 3], ['gantry', 1.5, 4], ['gantry', 1.5, 9], ['launch', 9, 8, { act: 'launch', turn: 1 }], ['planbench', 4, 0, { act: 'shipbay' }], ['dronecage', 0, 11, { act: 'drones', turn: 1 }],
        ['scrap', 11, 13], ['cutter', 0, 6, { turn: 1 }], ['rib', 13, 3], ['barrel', 13, 1], ['scrap', 1, 13], ['barrels', 12, 1], ['motor', 7, 14], ['tank', 0, 3, { turn: 0 }], ['hose', 8, 13],
      ],
      hung: [['hullname', 5.8, 'n', { text: 'MARROW QUEEN', w: 3.2, y: 1.9, size: 0.27, tilt: -0.04 }], ['breach', 12.6, 'n', { r: 0.55, y: 1.7 }], ['cables', 5.4, 'w'], ['roof', 8.2, 'w', { y: 2, z: 1.3, h: 3, s: 1, l: { r: 4.8, k: 3 } }], ['breach', 11.8, 'w', { r: 0.6, y: 1.7 }], ['roof', 8.6, 'n', { y: 2, z: 1.3, h: 3, s: 1, l: { r: 4.8, k: 3 } }]],
      stains: [[5.5, 8, 1.4, 'oil'], [11, 6, 0.8, 'scorch'], [10, 13, 0.9, 'oil'], [2, 12.8, 0.7, 'scorch'], [12, 9, 0.6, 'oil']], motes: 24,
    },
    bar: {
      name: 'Belly bar', at: [18, 4], start: { x: 3, y: 6 }, sun: 0.2,
      doors: [{ to: 'berth', side: 'w', at: 5 }, { to: 'bridge', side: 'n', at: 3 }],
      folk: [
        { id: 'wreck_bettan', keeper: 1, turn: 1.57 },
        { id: 'wreck_dace', at: [15, 7], turn: 2.8, offers: 'jobs' },
        { look: 'wreck_hand2', name: 'Regular', at: [4, 10], turn: 0.3, act: 'talk', lines: ["First half of that song is great. Nobody knows the second half.", "I sold the chair I am standing next to. Twice."] },
        { look: 'wreck_hand3', name: 'Regular', at: [11, 11], turn: -2.4, act: 'talk', lines: ["Her on the stand? Eight hundred. Was nine thousand. She has seen things.", "Bettan likes you. You still have teeth."] },
        { look: 'wreck_hand1', name: 'Off shift', at: [9, 7], turn: 2.8, rounds: [[9, 7, null, 2.8], [6, 6, 'talk', 0], [14, 9, null, 0.6]], lines: ["Cut two frigates today. My ears are still cutting.", "One round, then I sleep in the airlock."] },
      ],
      map: ['  ...............', ...Array(10).fill('.................'), '  .............  '],
      ground: ['ppprrpppppppppppp', 'pppppppgggggggppp', 'pppppppgggggggppp', 'pppppppgggggggppp', 'pprppppppppppprpp', 'ppppppppprppppppp', 'gppppppppppppppp', 'pppprppppppppppp', 'pppppppppppprpppp', 'ppppppppppppppppp', 'pprpppppprppppppp', 'ppppppppppppppppp'],
      ways: [[0.3, 6, 6, 5.5, 1.2], [4, 0.3, 4, 5.5, 1.1], [6, 5.5, 13, 5.5, 1.1], [8, 6, 7, 10, 0.9], [13, 6, 14, 9, 0.8]],
      things: [
        ['wingbar', 7, 0, { act: 'talk' }], ['figurehead', 0, 8], ['jukebox', 15, 0], ['doorboard', 0, 1, { act: 'jobs', turn: 1 }], ['platetable', 5, 9], ['seat', 7, 9], ['platetable', 12, 9], ['seat', 11, 9], ['seat', 14, 10], ['cardtable', 8, 8], ['rib', 16, 5], ['barrel', 16, 9], ['scrap', 13, 11, {}], ['barrel', 3, 11], ['seat', 16, 7], ['rib', 3, 8],
      ],
      hung: [['cables', 5.8, 'n'], ['breach', 9.6, 'w', { r: 0.5, y: 1.8 }], ['hullname', 14.6, 'n', { text: 'NO SINGING', w: 1.9, y: 2.05, size: 0.2, tilt: 0.05, m: 1, c: '#e8dcc0' }]],
      stains: [[8, 7, 0.9, 'oil'], [3, 9.5, 0.6, 'oil'], [13, 7, 0.7, 'scorch'], [10, 5.5, 0.6, 'oil']], motes: 24,
    },
    bridge: {
      name: 'Bridge', at: [16, -12], start: { x: 6, y: 8 }, sun: 0.45,
      doors: [{ to: 'bar', side: 's', at: 5 }],
      folk: [
        { id: 'fixer_gash', at: [6, 4], turn: 1.4, job: 'station' },
        { look: 'wreck_hand2', name: 'Helmsman', at: [2, 6], turn: -0.6, act: 'talk', lines: ["Full ahead, says Gash. We have not moved in sixty years.", "I steer. Nothing happens. Best job I ever had."] },
      ],
      map: ['    .....    ', '  .........  ', ' ........... ', ...Array(7).fill('.............'), ' ........... '],
      ground: ['ggggggggggggg', 'ggggggggggggg', 'ggggggggggggg', 'gggppppppgggg', 'ggppppppppggg', 'gpppppppppppg', 'pppppppppppp', 'pppprpppppppp', 'ppppppppprppp', 'ppppppppppppp', 'ppppppppppppp'],
      ways: [[6, 10.8, 6, 4, 1.1], [6, 6, 10, 5, 0.9]],
      things: [
        ['cockpit', 8, 1, { act: 'warp' }], ['seat', 6, 2], ['seat', 4, 3], ['gaugedesk', 5, 0], ['rib', 1, 4], ['rib', 12, 8], ['cutter', 9, 9], ['barrel', 0, 7], ['scrap', 1, 8], ['toolcart', 11, 6], ['carpet', 5, 4, { w: 3, d: 2, c: 0x6a2a20, c2: 0x9a8a5a }],
      ],
      hung: [['port', 6.5, 'n', { r: 0.6, y: 1.85 }], ['cables', 9.6, 'n'], ['breach', 5.4, 'w', { r: 0.5, y: 1.7 }], ['roof', 3.6, 'n', { y: 2, z: 1.3, h: 3, s: 1, l: { r: 4.8, k: 3 } }]],
      stains: [[6, 7, 0.9, 'oil'], [10, 9, 0.6, 'scorch']], motes: 24,
    },
    sorting: {
      name: 'Sorting floor', at: [2, -16], start: { x: 8, y: 7 }, sun: 0.4,
      doors: [{ to: 'berth', side: 's', at: 7 }],
      folk: [
        { look: 'wreck_hand3', name: 'Storekeeper', keeper: 1, turn: 1.57, lines: ["If it is on the shelf, it flew. If it is on the floor, it crashed.", "Warranty? It worked in the last ship. Nearly to the end."] },
        { id: 'wreck_petra', at: [9, 5], turn: 2.2, offers: 'jobs' },
        { look: 'wreck_hand4', name: 'Sorter', at: [2, 7], turn: 0.4, act: 'pick', lines: ["Good, bad, ugly, sold.", "Found a tooth. Good pile or bad pile?"] },
      ],
      map: [' ............', ...Array(8).fill('.............'), ' ........... ', '   .......   '],
      ground: ['ppppppppppppp', 'pppppprpppppp', 'ppppppppppppp', 'ppppppppppppp', 'gggpppppprppp', 'gggpppppppppp', 'gggppppppppgg', 'gggppppppppgg', 'gggppppppppgg', 'ppppppppppppp', 'ppppppppppppp'],
      ways: [[8, 10.8, 7, 4, 1.2], [7, 4.5, 3, 6, 0.9], [7, 4.5, 11, 5, 0.9]],
      things: [
        ['hatchshop', 4, 0, { act: 'store' }], ['scrap', 0, 4], ['scrap', 0, 8], ['scrap', 10, 6], ['cutter', 11, 3], ['crates', 11, 0], ['rib', 1, 1], ['rib', 12, 5], ['motor', 4, 7], ['barrels', 2, 1], ['scrap', 9, 0, {}],
      ],
      hung: [['breach', 3.2, 'w', { r: 0.7, y: 1.8 }], ['cables', 7, 'w'], ['hullname', 10.6, 'n', { text: 'BAY 3', w: 1.6, y: 2.0, size: 0.24, tilt: 0.06, m: 1, c: '#e8dcc0' }], ['roof', 8.2, 'w', { y: 2, z: 1.3, h: 3, s: 1, l: { r: 4.8, k: 3 } }]],
      stains: [[7, 5, 1, 'oil'], [3, 6, 0.8, 'scorch'], [11, 5, 0.6, 'scorch']], motes: 24,
    },
  },
};
