// Halveth Station: three chambers that were grown, not built, round one slow pulse. Written like mira_station.js.
//
//                      ┌─ listening chamber ─┐
//     ╭──────────╮     └──────────┬──────────┘
//     │   nest   ├────────────────┴──╮
//     ╰─────┬────╯    ╭──────────────╯
//      ╭────┴─── tithe house ───╮
const HALVETH_STATION = {
  key: 'halveth', name: 'Halveth', start: 'nest', hall: { wall: 'lobes', outside: 'stalks', light: 'pulse', high: 3.2, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Star pool', opens: 'routes and warp', tab: 'warp' },
    fleet: { name: 'Fleet', opens: 'your drones on trade runs', tab: 'fleet' },
    pod: { name: 'Seed pod', does: 'stand before it', lines: ["It turns, slowly, until it faces you. You have not said anything yet.", "You say: I pay my debts. It leans closer.", "It faces Garrick. Garrick coughs, and says the brandy may be a little younger than the label."] },
  },
  parts: {
    nest: {
      name: 'Nest', at: [0, 0], start: { x: 10, y: 10 }, sun: 0.4, litter: 12,
      doors: [{ to: 'chamber', side: 'e', at: 6 }, { to: 'tithe', side: 's', at: 8 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'nox_sive', at: [12, 10], turn: 2.6, job: 'main', lines: ["You are early. I have been here the whole time.", "We never left. You are the one who comes and goes.", "The floor knows your weight. It asked after you."] },
        { look: 'halveth_hand1', name: 'Nest tender', at: [1, 6], turn: 0.1, act: 'water', lines: ["Your ship is warm. She has been worrying.", "I sing to the hull. It is not for you, but you may listen."] },
        { look: 'halveth_hand2', name: 'Nest tender', at: [7, 13], turn: -1.2, rounds: [[7, 13, 'water', -1.2], [10, 13, null, 3.1], [2, 13, 'carry', 0]], lines: ["We do not sweep. The floor eats.", "Walk where it glows. It likes that."] },
      ],
      map: ['    ......    ', '  ..........  ', ' ............ ', ...Array(9).fill('..............'), ' ............ ', ' ............ ', '  ..........  ', '    ......    '],
      ground: Array(16).fill('mmmmmmmmmmmmmm'),
      ways: [[10.5, 10, 13.8, 7, 1.1], [10.5, 10, 9, 15.8, 1.1]],
      things: [
        ['dish', 2, 3], ['ribs', 1.5, 4], ['ribs', 1.5, 9], ['steps', 9, 8, { act: 'launch', turn: 1 }], ['mirror', 5, 0, { act: 'shipbay' }], ['hive', 0, 8, { act: 'drones', turn: 1 }],
        ['fronds', 2, 1], ['fronds', 10, 1, { lit: 1 }], ['sporelamp', 12, 2], ['fronds', 0, 11, { lit: 1 }], ['toad', 5, 15], ['fronds', 12, 12], ['toad', 2, 14],
      ],
      hung: [['membrane', 5.6, 'w', { r: 0.7 }]],
      stains: [], motes: 60,
    },
    chamber: {
      name: 'Listening chamber', at: [18, -4], start: { x: 3, y: 11 }, sun: 0.35, litter: 12,
      doors: [{ to: 'nest', side: 'w', at: 10 }],
      folk: [
        { id: 'halveth_nerin', keeper: 1, turn: 1.57 },
        { id: 'halveth_isolde', at: [12, 8], turn: 2.6, offers: 'fleet' },
        { look: 'halveth_hand3', name: 'Listener', at: [3, 7], turn: 0.4, act: 'talk', lines: ["The walls went bright just now. That was you, thinking.", "Speak softly. It carries for days in here."] },
        { look: 'halveth_hand4', name: 'Tithe pilot', at: [10, 12], turn: -2.2, act: 'talk', lines: ["This one tastes of home. I have never been.", "Do not lie near the pod. It is not rude. It is only accurate."] },
      ],
      map: ['     ......     ', '   ..........   ', '  ............  ', ' .............. ', ...Array(9).fill('................'), ' .............. ', '  ............  ', '    ........    '],
      ground: Array(16).fill('mmmmmmmmmmmmmmmm'),
      ways: [[0.3, 11, 7, 11, 1.1], [7, 11, 7, 6, 1]],
      things: [
        ['dewbar', 5, 2, { act: 'talk' }], ['seedpod', 6, 8, { act: 'pod' }], ['podseat', 11, 10], ['toad', 13, 11], ['toad', 11, 12], ['podseat', 3, 13], ['toad', 5, 14], ['fronds', 1, 4, { lit: 1 }], ['fronds', 14, 4, { lit: 1 }], ['sporelamp', 13, 6], ['fronds', 0, 8], ['toad', 2, 6], ['fronds', 9, 14, { lit: 1 }],
      ],
      hung: [['membrane', 6.4, 'w', { r: 0.6 }]],
      stains: [], motes: 70,
    },
    tithe: {
      name: 'Tithe house', at: [1, 20], start: { x: 8, y: 5 }, sun: 0.35, litter: 12,
      doors: [{ to: 'nest', side: 'n', at: 7 }],
      folk: [
        { look: 'halveth_hand4', name: 'Tithe keeper', keeper: 1, turn: 1.57, lines: ["Take what you need. Leave what it is worth. We know both numbers.", "It grew here. It will also fit there. Do not ask how."] },
        { id: 'fixer_niv', at: [12, 4], turn: 1.8, job: 'station' },
        { id: 'halveth_garrick', at: [6, 8], turn: -0.7, offers: 'store' },
      ],
      map: ['  ............  ', ' .............. ', ...Array(6).fill('................'), ' .............. ', '   ..........   ', '     ......     '],
      ground: Array(11).fill('mmmmmmmmmmmmmmmm'),
      ways: [[8, 0.3, 8, 5, 1.1], [8, 5, 4, 5.4, 0.9], [8, 5, 12, 5, 0.9]],
      things: [
        ['budstore', 2, 1, { act: 'store' }], ['threads', 10, 0, { act: 'jobs' }], ['pool', 11, 6, { act: 'warp' }], ['fronds', 0, 3, { lit: 1 }], ['toad', 3, 8], ['fronds', 1, 7], ['crates', 4, 7], ['fronds', 15, 3, { lit: 1 }], ['toad', 9, 9], ['sporelamp', 10, 10],
      ],
      hung: [['membrane', 6, 'w', { r: 0.5, y: 1.4 }]],
      stains: [], motes: 60,
    },
  },
};
