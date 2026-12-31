// Arix Station: a gate on a cable, white and swaying, clouds in every window. Written like mira_station.js.
//
//   ┌─ tether hall ─┐
//   └───────┬───────┘    ┌── long window ──┐
//     ┌─────┴────┐       │                 │
//     │   dock   ├───────┴────┬────────────┘
//     │          │        ┌───┴──────────┐
//     └──────────┴────────┤ gate office  │
const ARIX_STATION = {
  key: 'arix', name: 'Arix', start: 'dock', hall: { wall: 'white', outside: 'clouds', light: 'clear', high: 3.3, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Ring map', opens: 'routes and warp', tab: 'warp' },
  },
  parts: {
    dock: {
      name: 'Dock', at: [0, 0], start: { x: 10, y: 9 }, sun: 0.7,
      doors: [{ to: 'tether', side: 'n', at: 9 }, { to: 'window', side: 'e', at: 3 }, { to: 'office', side: 'e', at: 13 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'vex_dren', at: [12, 7], turn: 2.2, job: 'main', lines: ["Visitor log, Arix, nine o'clock: me. I would like to meet me.", "The floor moves here. I thought for a moment that it was my own doing.", "Your papers are fine. Mine are in three places."] },
        { look: 'arix_hand1', name: 'Dock crew', at: [1, 6], turn: 0.1, act: 'mine', lines: ["Wipe your landing gear. Please. The floor is white.", "She sways, you sway. After a week you only notice when you are on a planet."] },
        { look: 'arix_hand2', name: 'Gate hand', at: [10, 12], turn: 1.8, rounds: [[10, 12, 'talk', 1.8], [12, 3, null, 1.57], [3, 13, null, 0]], lines: ["Gate opens in four days. It has been four days since last year.", "Hold the red rail. Everybody laughs at the red rail once."] },
      ],
      map: ['  ........... ', ' .............', ...Array(13).fill('..............'), '  ............'],
      ground: Array(16).fill('wwwwwwwwwwwwww'),
      ways: [[10.5, 9, 13.8, 4, 1], [10.5, 9, 13.8, 14, 1], [10.5, 9, 10, 0.3, 1]],
      things: [
        ['berthpad', 2, 3, { m: 1 }], ['gripper', 1.5, 4, { m: 1 }], ['gripper', 1.5, 9, { m: 1 }], ['gangway', 9, 8, { act: 'launch', turn: 1 }], ['console', 4, 0, { act: 'shipbay', m: 1 }], ['dronecells', 0, 11, { act: 'drones', turn: 1, m: 1 }],
        ['lockers', 0, 7, { turn: 1 }], ['planter', 12, 1], ['planter', 1, 2], ['barrier', 5, 14], ['barrier', 7, 14], ['ammo', 9, 13], 
      ],
      hung: [['porthole', 3.2, 'n', { r: 0.6 }], ['porthole', 7.6, 'n', { r: 0.5, y: 2.3 }], ['porthole', 5.4, 'w', { r: 0.7 }]],
      stains: [[5.5, 8, 0.8, 'oil']], motes: 10,
    },
    tether: {
      name: 'Tether hall', at: [1, -16], start: { x: 9, y: 9 }, sun: 0.75, litter: 2,
      doors: [{ to: 'dock', side: 's', at: 8 }],
      folk: [
        { id: 'arix_nessa', at: [8, 7], turn: 2.8, offers: 'shipbay' },
        { id: 'arix_tibor', at: [9, 2], turn: -1.9, act: 'talk' },
        { look: 'arix_hand3', name: 'Rail hand', at: [3, 9], turn: -0.6, act: 'talk', lines: ["Hear it? It was an A this morning. Now it is nearly an A.", "Nobody touches the cable. Everybody has touched the cable."] },
      ],
      map: ['   .......   ', '  .........  ', ' ........... ', ...Array(6).fill('.............'), ' ........... ', ' ........... ', '  .........  '],
      ground: Array(12).fill('wwwwwwwwwwwww'),
      ways: [[9, 11.8, 9, 5, 1], [9, 5, 8, 2.5, 0.9]],
      things: [
        ['tether', 4, 4], ['listener', 7, 0], ['ringmap', 9, 4, { act: 'warp' }], ['planter', 1, 9], ['lockers', 0, 5, { turn: 1 }], ['barrier', 5, 9], ['planter', 11, 9],
      ],
      hung: [['porthole', 4, 'w', { r: 0.8 }], ['porthole', 5.4, 'n', { r: 0.45, y: 2.1 }]],
      stains: [], motes: 10,
    },
    window: {
      name: 'Long window', at: [18, -2], start: { x: 3, y: 6 }, sun: 0.75, litter: 2,
      doors: [{ to: 'dock', side: 'w', at: 5 }, { to: 'office', side: 's', at: 3 }],
      folk: [
        { id: 'arix_lorne', keeper: 1, turn: 1.57 },
        { look: 'arix_hand4', name: 'Waiting pilot', at: [9, 7], turn: 2.6, act: 'talk', lines: ["Four days in the queue. I have learned to knit.", "If you look at the clouds long enough they look back. Two drinks, usually."] },
        { look: 'arix_hand1', name: 'Waiting pilot', at: [13, 6], turn: 3.0, act: 'talk', lines: ["My cargo is stuck. My cargo is cheese.", "Lorne asked me one question and I cried for an hour. Good bar."] },
      ],
      map: [' .............. ', ...Array(9).fill('................'), ' .............. '],
      ground: Array(11).fill('wwwwwwwwwwwwwwww'),
      ways: [[0.3, 6, 4, 6, 1], [4, 6, 4, 10.8, 1], [4, 6, 9, 5, 0.9]],
      things: [
        ['halfmoon', 6, 0, { act: 'talk' }], ['chairs', 7, 8, { m: 1 }], ['chairs', 10, 7, { m: 1 }], ['chairs', 13, 8, { m: 1 }], ['planter', 14, 1], ['planter', 0, 9], ['planter', 15, 6], ['barrier', 1, 1],
      ],
      hung: [['porthole', 3, 'n', { r: 0.95 }], ['porthole', 14, 'n', { r: 0.8 }], ['porthole', 2.2, 'w', { r: 0.8 }], ['porthole', 9, 'w', { r: 0.6 }]],
      stains: [], motes: 10,
    },
    office: {
      name: 'Gate office', at: [18, 11], start: { x: 4, y: 4 }, sun: 0.65, litter: 6,
      doors: [{ to: 'dock', side: 'w', at: 2 }, { to: 'window', side: 'n', at: 3 }],
      folk: [
        { look: 'arix_hand4', name: 'Customs hand', keeper: 1, turn: 1.57, lines: ["Anything to declare? Anything to buy? Same counter.", "It was seized. Now it is on sale. The law is very tidy."] },
        { id: 'fixer_kith', at: [13, 4], turn: 2.0, job: 'station' },
        { look: 'arix_hand2', name: 'Applicant', at: [6, 8], turn: -0.6, act: 'talk', lines: ["Form nine asks for form ten. Form ten asks who gave me form nine.", "I brought a pen. They took the pen. It is in the store now."] },
      ],
      map: [...Array(9).fill('...............'), ' ............. '],
      ground: Array(10).fill('wwwwwwwwwwwwwww'),
      ways: [[0.3, 3, 4, 4, 1], [4, 0.3, 4, 4, 1], [4, 4.5, 12, 4.5, 1]],
      things: [
        ['customs', 6, 0, { act: 'store' }], ['formdesk', 12, 0, { act: 'jobs' }], ['barrier', 8, 7], ['barrier', 10, 7], ['lockers', 0, 5, { turn: 1 }], ['planter', 1, 0], ['planter', 14, 7], ['ammo', 1, 8], ['chairs', 12, 7, { m: 1 }],
      ],
      hung: [['porthole', 7.6, 'w', { r: 0.6 }]],
      stains: [], motes: 10,
    },
  },
};
