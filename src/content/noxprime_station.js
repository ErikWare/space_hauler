// Nox Prime: a long gallery of black glass, and hardly anybody in it. Written like mira_station.js.
//
//     ┌─────────┐      ┌───────────── gallery ─────────────┐
//     │  still  ├──────┤                                   │
//     │  dock   │      └──────┬────────────────────────────┘
//     └────┬────┘        ┌────┴────┐
//          │             │  quiet  │
//      ┌───┴── vault ──┐ │  room   │
const NOXPRIME_STATION = {
  key: 'noxprime', name: 'Nox Prime', start: 'dock', hall: { wall: 'slabs', outside: 'monoliths', light: 'seams', high: 4.1, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Star well', opens: 'routes and warp', tab: 'warp' },
    button: { name: 'Console', does: 'press the light', lines: ["You press the light. Nothing happens.", "You press it again. Nothing happens again.", "Nothing happens. It took a little longer this time.", "Somewhere far below, nothing happens."] },
  },
  parts: {
    dock: {
      name: 'Still dock', at: [0, 0], start: { x: 10, y: 10 }, sun: 0.5, litter: 3,
      doors: [{ to: 'gallery', side: 'e', at: 4 }, { to: 'vault', side: 's', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'nox_sive', at: [12, 8], turn: 2.6, job: 'main', lines: ["Yes. I am here as well.", "You heard three footsteps. You took two. Leave it.", "At Halveth they say I am late. I am never late. I am only elsewhere, and here."] },
        { look: 'prime_hand1', name: 'Warden', at: [1, 6], turn: 0.1, lines: ["...", "You may speak. Quietly. It is listening, but it is polite."] },
      ],
      map: Array(16).fill('..............'),
      ground: Array(16).fill('oooooooooooooo'),
      ways: [[10.5, 10, 13.8, 5, 1], [10.5, 10, 10, 15.8, 1]],
      things: [
        ['dish', 2, 3, { m: 1 }], ['ribs', 1.5, 4, { m: 1 }], ['ribs', 1.5, 9, { m: 1 }], ['steps', 9, 8, { act: 'launch', turn: 1, m: 1 }], ['mirror', 5, 0, { act: 'shipbay', m: 1 }], ['hive', 0, 11, { act: 'drones', turn: 1, m: 1 }],
        ['monolith', 1, 1], ['monolith', 11, 0, { lit: 1 }], ['crack', 3, 13], ['monolith', 1, 14], ['plinth', 13, 11],
      ],
      hung: [],
      stains: [], motes: 12,
    },
    gallery: {
      name: 'Gallery', at: [16, 0], start: { x: 3, y: 5 }, sun: 0.35, litter: 3,
      doors: [{ to: 'dock', side: 'w', at: 4 }, { to: 'quiet', side: 's', at: 4 }],
      folk: [
        { id: 'fixer_qen', at: [10, 4], turn: 2.4, job: 'station' },
        { look: 'prime_hand2', name: 'Warden', at: [15, 6], turn: 2.8, lines: ["It has blinked since before the station. We built round it.", "Everybody presses it. We keep a count. We do not say of what."] },
      ],
      map: Array(9).fill('.................'),
      ground: Array(9).fill('ooooooooooooooooo'),
      ways: [[0.3, 5, 15, 5, 1.1], [5, 5, 5, 8.8, 1]],
      things: [
        ['tablet', 7, 0, { act: 'jobs' }], ['starwell', 11, 1, { act: 'warp' }], ['blinker', 14, 2, { act: 'button' }], ['monolith', 1, 1, { lit: 1 }], ['monolith', 5, 0], ['monolith', 15, 0, { lit: 1 }], ['monolith', 16, 2], ['crack', 8, 6], ['plinth', 1, 7], ['plinth', 13, 7], ['slabseat', 15, 8],
      ],
      hung: [],
      stains: [], motes: 12,
    },
    quiet: {
      name: 'Quiet room', at: [16, 11], start: { x: 5, y: 5 }, sun: 0.3, litter: 2,
      doors: [{ to: 'gallery', side: 'n', at: 4 }],
      folk: [
        { id: 'prime_lull', keeper: 1, turn: 1.57 },
        { id: 'prime_cass', at: [2, 4], turn: 0.4, offers: 'jobs' },
        { look: 'prime_hand1', name: 'Guest', at: [12, 7], turn: 2.8, act: 'talk', lines: ["I ordered tomorrow. It was already on the counter.", "One of us is always one more than we counted."] },
      ],
      map: Array(12).fill('..............'),
      ground: Array(12).fill('oooooooooooooo'),
      ways: [[5, 0.3, 5, 6, 1], [5, 6, 9, 5.4, 0.9]],
      things: [
        ['stillbar', 7, 0, { act: 'talk' }], ['slabseat', 6, 8], ['slabseat', 9, 9], ['monolith', 1, 1, { lit: 1 }], ['monolith', 0, 6], ['plinth', 2, 9], ['crack', 8, 6], ['monolith', 1, 11],
      ],
      hung: [],
      stains: [], motes: 12,
    },
    vault: {
      name: 'Vault', at: [2, 20], start: { x: 8, y: 5 }, sun: 0.35, litter: 2,
      doors: [{ to: 'dock', side: 'n', at: 7 }],
      folk: [
        { look: 'prime_hand2', name: 'Vault hand', keeper: 1, turn: 1.57, lines: ["Number, please. No. That is somebody else's.", "The box is empty. That is what you are buying."] },
        { id: 'prime_anouk', at: [10, 4], turn: 2.6, offers: 'store' },
      ],
      map: Array(9).fill('.............'),
      ground: Array(9).fill('ooooooooooooo'),
      ways: [[8, 0.3, 8, 5, 1], [8, 5, 3, 4, 0.9]],
      things: [
        ['vault', 0, 0, { act: 'store' }], ['monolith', 11, 0, { lit: 1 }], ['plinth', 12, 4], ['crack', 3, 6], ['monolith', 0, 7], ['slabseat', 9, 8],
      ],
      hung: [],
      stains: [], motes: 12,
    },
  },
};
