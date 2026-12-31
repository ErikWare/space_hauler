// Cinder Station: a forge with a station round it. Every way leads past the fire. Written like mira_station.js.
//
//                        ┌── canteen ──┐
//   ┌──────────┐         └───┬─────────┘
//   │  casting │        ┌────┴──────┐
//   │  dock    ├────────┤   forge   │
//   └──────────┘        └────┬──────┘
//                          ┌─┴── pay office ─┐
const CINDER_STATION = {
  key: 'cinder', name: 'Cinder', start: 'dock', hall: { wall: 'foundry', outside: 'furnaces', light: 'furnace', high: 3.5, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Pay office', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Cast map', opens: 'routes and warp', tab: 'warp' },
  },
  parts: {
    dock: {
      name: 'Casting dock', at: [0, 0], start: { x: 10, y: 10 }, sun: 0.3,
      doors: [{ to: 'forge', side: 'e', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'vex_dren', at: [12, 6], turn: 2.0, job: 'main', lines: ["Nine o'clock, Cinder. It says so in the log. It also says so in two other logs.", "It is warm here. I was somewhere cold a minute ago. Or bright.", "I have asked the office to look into me."] },
        { look: 'cinder_hand1', name: 'Welder', at: [1, 6], turn: 0.1, act: 'mine', lines: ["Hold still. Not you. The ship.", "I weld it, they bill you, I pay for the rod."] },
        { look: 'cinder_hand2', name: 'Slag hand', at: [11, 13], turn: 2.6, rounds: [[11, 13, 'pick', 2.6], [12, 3, null, 1.57], [5, 14, 'carry', 0]], lines: ["Black bits on the floor: fine. Red bits: shoes.", "I sweep the ash to that side. The other shift sweeps it back."] },
      ],
      map: [...Array(15).fill('..............'), ' .............', '  ............'],
      ground: ['pppppppppppppp', 'pppppppppppppp', ...Array(10).fill('ppgggggggppppp'), ...Array(5).fill('pppppppppppppp')],
      ways: [[10.5, 10, 13.8, 10, 1.2], [10.5, 10, 11, 2, 1], [10, 13, 3, 14, 0.9]],
      things: [
        ['berthpad', 2, 3, { m: 2 }], ['gripper', 1.5, 4, { m: 2 }], ['gripper', 1.5, 9, { m: 2 }], ['gangway', 9, 8, { act: 'launch', turn: 1 }], ['console', 4, 0, { act: 'shipbay', m: 2 }], ['dronecells', 0, 11, { act: 'drones', turn: 1, m: 2 }],
        ['ladle', 9, 0], ['ingots', 12, 0], ['ingots', 7, 14], ['slag', 12, 14], ['anvil', 0, 4], ['barrel', 13, 3], ['ingots', 3, 15],
      ],
      hung: [['ducts', 2.4, 'n', { y: 2.0 }], ['ducts', 8.4, 'n', { y: 1.9 }], ['ducts', 9.4, 'w', { y: 2.1 }], ['cables', 5.4, 'w']],
      stains: [[5.5, 8, 1.4, 'oil'], [11, 12, 1, 'ash'], [3, 14, 0.9, 'scorch'], [12, 4, 0.7, 'ash']], motes: 60,
    },
    forge: {
      name: 'Forge', at: [18, 4], start: { x: 3, y: 6 }, sun: 0.2,
      doors: [{ to: 'dock', side: 'w', at: 5 }, { to: 'canteen', side: 'n', at: 2 }, { to: 'office', side: 's', at: 2 }],
      folk: [
        { id: 'fixer_sol', at: [10, 3], turn: 1.9, job: 'station' },
        { id: 'cinder_dottie', at: [5, 9], turn: 2.6, offers: 'shipbay' },
        { look: 'cinder_hand3', name: 'Smith', at: [10, 8], turn: 3.1, act: 'mine', lines: ["Left, right, left, right. The hammer knows. I only hold on.", "It never stops. My grandfather started it."] },
      ],
      map: [' .............', ...Array(11).fill('..............'), ' ............ '],
      ground: ['pppppppppppppp', 'pppppppppppppp', 'pppppppppppppp', 'ppppgggggggppp', 'ppppgggggggppp', 'ppppgggggggppp', 'ppppgggggggppp', 'ppppgggggggppp', 'ppppgggggggppp', 'pppppppppppppp', 'pppppppppppppp', 'pppppppppppppp', 'pppppppppppppp'],
      ways: [[0.3, 6, 3, 6, 1.2], [3, 0.3, 3, 12.8, 1.2], [3, 3, 10, 2.4, 1], [3, 10, 10, 9, 0.9]],
      things: [
        ['forge', 5, 4], ['shifts', 9, 0, { act: 'jobs' }], ['castmap', 9, 9, { act: 'warp' }], ['anvil', 9, 7], ['ladle', 12, 5], ['ingots', 5, 0], ['ingots', 7, 0], ['slag', 0, 10], ['slag', 12, 2], ['barrel', 0, 3], ['ingots', 6, 11],
      ],
      hung: [['ducts', 6.4, 'n', { y: 2.0 }], ['ducts', 13, 'n', { y: 1.9 }], ['ducts', 9.4, 'w', { y: 2.1 }], ['cables', 2.4, 'w']],
      stains: [[7, 8.6, 1.4, 'scorch'], [6, 9, 1, 'ash'], [2, 6, 0.6, 'oil'], [11, 6, 0.8, 'ash']], motes: 80,
    },
    canteen: {
      name: 'Canteen', at: [15, -9], start: { x: 6, y: 6 }, sun: 0.2,
      doors: [{ to: 'forge', side: 's', at: 5 }],
      folk: [
        { id: 'cinder_ferro', keeper: 1, turn: 1.57 },
        { look: 'cinder_hand4', name: 'Second shift', at: [2, 6], turn: 0.3, act: 'talk', lines: ["Do not read the board. Everybody reads the board.", "Paid off eleven crowns last year. Soup was twelve."] },
        { look: 'cinder_hand1', name: 'First shift', at: [12, 5], turn: 2.8, act: 'talk', lines: ["The heat is free. For now.", "Ferro never spilled a ladle in thirty years. Spilled one drink. Cried."] },
      ],
      map: ['...............', ...Array(8).fill('...............'), ' ............. '],
      ground: ['ppppppppppppppp', 'pppppppgggppppp', 'ppppppppppppppp', 'ppppppppppppppp', 'ppppppppppppppp', 'pppppprpppppppp', 'pppppprpppppppp', 'pppppprpppppppp', 'pppppprpppppppp', 'pppppprpppppppp'],
      ways: [[6, 9.8, 6, 5, 1.2], [6, 5, 3, 4.6, 1], [6, 5, 11, 3, 0.9]],
      things: [
        ['slagbar', 1, 0, { act: 'talk' }], ['debtboard', 9, 0], ['platetable', 2, 7], ['stool', 4, 8], ['stool', 1, 8], ['platetable', 11, 7], ['stool', 13, 8], ['stool', 10, 8], ['ingots', 13, 3], ['barrel', 0, 4], ['barrel', 14, 0], ['slag', 13, 5],
      ],
      hung: [['ducts', 5.6, 'w', { y: 2.0 }], ['cables', 7.8, 'n']],
      stains: [[4, 5, 0.9, 'oil'], [10, 5, 0.8, 'ash'], [7, 7, 0.6, 'ash']], motes: 46,
    },
    office: {
      name: 'Pay office', at: [16, 20], start: { x: 5, y: 4 }, sun: 0.22,
      doors: [{ to: 'forge', side: 'n', at: 4 }],
      folk: [
        { look: 'cinder_hand4', name: 'Teller', keeper: 1, turn: 1.57, lines: ["Next. Next. You are next. Pay for the waiting."] },
        { id: 'cinder_zeb', at: [6, 3], turn: 1.8, offers: 'store' },
        { look: 'cinder_hand2', name: 'In the queue', at: [9, 5], turn: -1.2, act: 'talk', lines: ["I am here to ask why asking costs money.", "Been next in line since spring."] },
      ],
      map: ['.............', ...Array(6).fill('.............'), ' ........... '],
      ground: ['ppppppppppppp', 'ppppppppppppp', 'ppppppppppppp', 'pppprrrrrpppp', 'pppprrrrrpppp', 'ppppppppppppp', 'ppppppppppppp', 'ppppppppppppp'],
      ways: [[5, 0.3, 5, 4, 1.1], [5, 4, 9, 4, 1]],
      things: [
        ['paywindow', 7, 0, { act: 'store' }], ['ingots', 0, 0], ['ingots', 0, 6], ['barrel', 12, 4], ['crates', 10, 6], ['barrel', 3, 1], ['slag', 2, 6],
      ],
      hung: [['ducts', 1.6, 'n', { y: 1.9 }], ['ducts', 3.4, 'w', { y: 2.0 }]],
      stains: [[8, 4.5, 0.7, 'ash'], [3, 4, 0.6, 'oil']], motes: 40,
    },
  },
};
