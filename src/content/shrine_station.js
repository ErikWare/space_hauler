// Shrine Terminus: where the pilgrim road ends. A landing, a round chapel, and what pilgrims need: tea, and a light to go home by. Written like mira_station.js.
//
//                    ┌── tea room ──┐
//                    └──────┬───────┘
//   ┌──────────┐       ╭────┴─────╮
//   │ landing  ├───────┤  chapel  │
//   └──────────┘       ╰────┬─────╯
//                      ┌────┴─ lamp house ─┐
const SHRINE_STATION = {
  key: 'shrine', name: 'Shrine', start: 'landing', hall: { wall: 'niches', outside: 'pilgrims', light: 'candles', high: 3.7, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Offerings', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Lamp map', opens: 'routes and warp', tab: 'warp' },
    ships: { name: 'Paper ships', does: 'fold one', lines: ["You fold a small ship and set it with the others. It leans a little towards the door.", "You fold another. This one is crooked. It looks more like yours than the first.", "Third row, by the pillar: there is a ship that looks exactly like the one you came in. It is very old."] },
    bell: { name: 'Bell', does: 'listen', lines: ["It rings once. There is no rope, and nobody stands near it.", "It does not ring. You wait. It rings when you have stopped waiting.", "It rings, very low. In the tea room somebody says: that one was for you."] },
  },
  parts: {
    landing: {
      name: 'Landing', at: [0, 0], start: { x: 10, y: 10 }, sun: 0.6, litter: 8,
      doors: [{ to: 'chapel', side: 'e', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'nox_sive', at: [12, 6], turn: 2.2, job: 'main', lines: ["The road ends here. I have been at the end of it for some time.", "You came a long way. I did not. I was here.", "There is a paper ship with my name on the wall. I have not folded it yet."] },
        { look: 'shrine_hand1', name: 'Lamp lighter', at: [11, 13], turn: 2.6, rounds: [[11, 13, 'pick', 2.6], [12, 2, 'pick', -1.57], [4, 14, null, 1.57]], lines: ["Four hundred and six lamps. By the time I reach the last, the first is out.", "Mind your sleeves."] },
        { look: 'shrine_hand2', name: 'Pilgrim', at: [1, 6], turn: 0.1, act: 'talk', lines: ["Ninety days on the road. My feet are holy now.", "I came to ask something. I have forgotten what. I feel much better."] },
      ],
      map: Array(16).fill('..............'),
      ground: Array(16).fill('ssssssssssssss'),
      ways: [[10.5, 10, 13.8, 10, 1.1], [10.5, 10, 11, 3, 0.9]],
      things: [
        ['dish', 2, 3, { m: 2 }], ['ribs', 1.5, 4, { m: 2 }], ['ribs', 1.5, 9, { m: 2 }], ['steps', 9, 8, { act: 'launch', turn: 1, m: 2 }], ['mirror', 5, 0, { act: 'shipbay', m: 2 }], ['hive', 0, 11, { act: 'drones', turn: 1, m: 2 }],
        ['lights', 1, 1], ['lights', 9, 1, { lit: 1 }], ['lights', 0, 8, { lit: 1 }], ['lights', 7, 14], ['lights', 6, 15, { lit: 1 }], ['lights', 13, 14], ['lampstand', 12, 0], ['pew', 1, 15], ['lights', 13, 4],
      ],
      hung: [['drape', 10.6, 'n'], ['drape', 4, 'n']],
      stains: [[5.5, 8, 0.7, 'oil']], motes: 40,
    },
    chapel: {
      name: 'Chapel', at: [18, 3], start: { x: 3, y: 7 }, sun: 0.5, litter: 10,
      doors: [{ to: 'landing', side: 'w', at: 6 }, { to: 'tearoom', side: 'n', at: 4 }, { to: 'lamps', side: 's', at: 4 }],
      folk: [
        { id: 'fixer_sil', at: [10, 4], turn: 2.2, job: 'station' },
        { id: 'shrine_orla', at: [12, 9], turn: -2.4 },
        { look: 'shrine_hand3', name: 'Pilgrim', at: [4, 10], turn: -0.6, act: 'talk', lines: ["The blue one, third row, that is my mother's. She folded it crooked. It is a very good likeness.", "They say it rings for the ones still on the road."] },
      ],
      map: ['    ......    ', '  ..........  ', ' ............ ', ...Array(8).fill('..............'), ' ............ ', '  ..........  ', '    ......    '],
      ground: Array(14).fill('ssssssssssssss'),
      ways: [[0.3, 7, 4, 7, 1.1], [5, 0.3, 4, 7, 1], [4, 7, 5, 13.8, 1]],
      things: [
        ['bell', 6, 6, { act: 'bell' }], ['prayers', 9, 1, { act: 'jobs' }], ['pew', 9, 11], ['lights', 2, 3, { lit: 1 }], ['lights', 3, 2], ['lights', 12, 3], ['lights', 13, 8, { lit: 1 }], ['lights', 1, 10], ['lights', 9, 12], ['lights', 2, 11, { lit: 1 }], ['lampstand', 11, 8],
      ],
      hung: [],
      stains: [[5, 9.5, 0.6, 'ash']], motes: 60,
    },
    tearoom: {
      name: 'Tea room', at: [18, -11], start: { x: 5, y: 6 }, sun: 0.5, litter: 6,
      doors: [{ to: 'chapel', side: 's', at: 4 }],
      folk: [
        { id: 'shrine_ummi', keeper: 1, turn: 1.57 },
        { look: 'shrine_hand4', name: 'Pilgrim', at: [2, 7], turn: 0.2, act: 'talk', lines: ["I asked for wisdom. She gave me a biscuit. It was the right answer.", "The tea is free. The second cup costs a story."] },
        { look: 'shrine_hand2', name: 'Pilgrim', at: [13, 6], turn: 2.8, act: 'talk', lines: ["Mine is the small one, in the corner. It leaned over in the night. They all lean a little towards the door.", "Fold it yourself, or it does not fly. That is the only rule."] },
      ],
      map: Array(10).fill('...............'),
      ground: ['sssssssssssssss', 'sssssssssssssss', 'sssssssssssssss', 'sssssssssssssss', 'bbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbb'],
      ways: [[5, 9.8, 5, 5, 1.1], [5, 5, 10, 5, 0.9]],
      things: [
        ['urns', 8, 0, { act: 'talk' }], ['folding', 3, 2, { act: 'ships' }], ['table', 0, 5], ['stool', 0, 7], ['stool', 2, 5], ['table', 10, 7], ['stool', 12, 8], ['stool', 9, 8], ['lights', 14, 5, { lit: 1 }], ['lights', 0, 4], ['lights', 7, 1], ['pew', 12, 9], ['lampstand', 0, 9],
      ],
      hung: [['paperwall', 1.9, 'n', { w: 2.1 }], ['paperwall', 5.6, 'n', { w: 2.1 }], ['drape', 3, 'w'], ['drape', 8.4, 'w', { c: 0x8a7ab8 }]],
      stains: [[9, 5, 0.5, 'oil']], motes: 40,
    },
    lamps: {
      name: 'Lamp house', at: [18, 20], start: { x: 7, y: 4 }, sun: 0.4, litter: 8,
      doors: [{ to: 'chapel', side: 'n', at: 4 }],
      folk: [
        { look: 'shrine_hand1', name: 'Offering keeper', keeper: 1, turn: 1.57, lines: ["Pilgrims leave things. We cannot keep them all. We are not that holy.", "Everything here was given up by somebody. Mostly it still works."] },
        { id: 'shrine_tace', at: [10, 6], turn: 2.6, offers: 'jobs' },
      ],
      map: [...Array(8).fill('..............'), ' ............ '],
      ground: Array(9).fill('ssssssssssssss'),
      ways: [[5, 0.3, 7, 4, 1.1], [7, 4, 10, 4, 0.9]],
      things: [
        ['offerings', 7, 0, { act: 'store' }], ['lampmap', 3, 4, { act: 'warp', turn: 1 }], ['beacon', 1, 2], ['lights', 0, 0], ['lights', 0, 5, { lit: 1 }], ['lights', 13, 1], ['lights', 4, 8], ['lights', 11, 7, { lit: 1 }], ['lights', 0, 7],
      ],
      hung: [['drape', 1.8, 'w', { c: 0x4a6a9a }], ['drape', 5.4, 'w', { c: 0x4a6a9a }]],
      stains: [[3, 5, 0.5, 'ash']], motes: 40,
    },
  },
};
