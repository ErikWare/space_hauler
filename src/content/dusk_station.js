// Dusk Station, in the ice: four low log halls, and everybody comes back to the stove. Written like mira_station.js.
//
//                     ┌── warden's lodge ──┐
//   ┌─────────┐       └────┬───────────────┘
//   │  ice    ├───────┬────┴────────┐
//   │  berth  │       │  stove hall │
//   └─────┬───┘       └──┬──────────┘
//       ┌─┴── ─ icehouse ┴──┐
const DUSK_STATION = {
  key: 'dusk', name: 'Dusk', start: 'berth', hall: { wall: 'logs', outside: 'ice', light: 'frost', high: 2.75, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Cold store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Ice map', opens: 'routes and warp', tab: 'warp' },
  },
  parts: {
    berth: {
      name: 'Ice berth', at: [0, 0], start: { x: 10, y: 10 },
      doors: [{ to: 'stove', side: 'e', at: 8 }, { to: 'icehouse', side: 's', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'krag_voss', at: [12, 5], turn: 1.9, job: 'main', lines: ["Wait. Let me... breathe. The warp drive. Always the... warp drive.", "Was I at Mira? I am at Dusk. Ask the drive.", "Cold is good for iron. Bad for everyone holding it."] },
        { look: 'dusk_hand1', name: 'Ice hand', at: [1, 6], turn: 0.1, act: 'mine', lines: ["Every hull brings its own ice. I take it off. It comes back.", "Knock before you lick anything."] },
        { look: 'dusk_hand2', name: 'Sled driver', at: [11, 12], turn: 1.6, rounds: [[11, 12, null, 1.6], [12, 3, null, -1.57], [8, 13, 'carry', 3.1]], lines: ["Snow in, snow out. That is the job.", "The sled knows the way. I only shout."] },
      ],
      map: Array(17).fill('..............'),
      ground: ['iiiiiiiiibbbbb', 'iiiiiiiiibbbbb', 'iiirrrrriibbbb', 'iirrrrrrriibbb', 'iirrrrrrriiiii', 'iirrrrrrriiiii', 'iirrrrrrrriiii', 'iirrrrrrrrriii', 'iirrrrrrrrrrrr', 'iirrrrrrrrrrrr', 'iirrrrrrrrriii', 'iirrrrrrrriiii', 'bbirrrrrriiiii', 'bbbiiiiiiiriii', 'bbbiiiiiiirrii', 'bbiiiiiiirrrii', 'iiiiiiiiirrrii'],
      ways: [[10.5, 10, 13.8, 9, 1.1], [10.5, 10, 10, 16.8, 1.1], [10.5, 9, 11.5, 2, 1], [10, 13.5, 2, 13.5, 0.8]],
      things: [
        ['cradle', 2, 3], ['gantry', 1.5, 4], ['gantry', 1.5, 9], ['launch', 9, 8, { act: 'launch', turn: 1 }], ['planbench', 10, 0, { act: 'shipbay' }], ['dronecage', 0, 12, { act: 'drones', turn: 1 }],
        ['iceblocks', 0, 0], ['sled', 11, 14, { turn: 1 }], ['woodpile', 3, 0], ['drift', 7, 0], ['drift', 0, 9, { turn: 1 }], ['drift', 3, 16], ['icepost', 13, 2], ['icepost', 0, 15], ['barrel', 13, 0], ['crates', 5, 15], ['toolcart', 0, 3], ['brazier', 11, 7], ['iceblocks', 6, 14],
      ],
      hung: [['bay', 4.4, 'n', { w: 4, y: 0.1 }], ['roof', 8.6, 'n', { y: 1.8, z: 0.9, h: 2.5, l: { r: 4.8, k: 3 } }], ['frostpane', 10.6, 'w', { w: 1.8 }], ['roof', 5.4, 'w', { y: 1.8, z: 0.9, h: 2.5, l: { r: 4.8, k: 3 } }], ['snowshoes', 2.2, 'w'], ['board', 12, 'n', { text: 'SHUT THE DOOR', y: 1.75, w: 1.5, size: 0.13, tilt: 0.03 }]],
      stains: [[5.5, 8, 1.2, 'oil'], [10.5, 9, 0.6, 'oil'], [11, 7.5, 0.7, 'ash']], motes: 46,
    },
    stove: {
      name: 'Stove hall', at: [18, 3], start: { x: 3, y: 6 }, sun: 0.42, litter: 10,
      doors: [{ to: 'berth', side: 'w', at: 5 }, { to: 'lodge', side: 'n', at: 7 }, { to: 'icehouse', side: 's', at: 2 }],
      folk: [
        { id: 'dusk_vigga', keeper: 1, turn: 1.57 },
        { id: 'dusk_birk', at: [5, 3], turn: 2.6, offers: 'warp' },
        { id: 'dusk_oona', at: [13, 11], turn: 0.3, offers: 'jobs' },
        { look: 'dusk_hand3', name: 'Sledge boss', at: [10, 9], turn: 3.0, act: 'talk', lines: ["Left boot is dry. We wait for the right one.", "That stove flew once. Now it does something useful."] },
        { look: 'dusk_hand4', name: 'Lane walker', at: [5, 10], turn: -0.6, act: 'talk', lines: ["Four hours on the ice, one hour at the stove. Best hour.", "Vigga counts the bowls. Do not try it."] },
      ],
      map: Array(14).fill('................'),
      ground: ['bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'ibbbbbbbbbbbbbbb', 'iibbbssssssbbbbb', 'iibbssssssssbbbb', 'ibbbssssssssbbbb', 'bbbbssssssssbbbb', 'bbbbssssssssbbbb', 'bbbbbssssssbbbbb', 'bbbbbbssssbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbiibbbbbbbbbbbb'],
      ways: [[0.3, 6, 5, 5, 1.2], [5, 5, 8, 0.3, 1.1], [5, 5, 12, 5, 1.1], [3, 13.8, 4, 6, 1.1], [5, 9, 12, 12, 0.9]],
      things: [
        ['bellstove', 6, 6], ['soupbar', 10, 0, { act: 'talk' }], ['icetable', 1, 0, { act: 'warp' }], ['bootrack', 0, 8, { turn: 1 }], ['furbench', 7, 11], ['furbench', 11, 7, { turn: 1 }], ['furbench', 4, 7, { turn: 1 }],
        ['table', 13, 7], ['stool', 12, 9], ['stool', 15, 8], ['table', 10, 12], ['stool', 12, 12], ['woodpile', 6, 13], ['icepost', 5, 12], ['sacks', 15, 5], ['barrels', 14, 12], ['woodpile', 0, 11, { turn: 1 }], ['barrel', 0, 0],
      ],
      hung: [['frostpane', 5.6, 'n', { w: 1.5 }], ['frostpane', 2.4, 'w', { w: 1.7 }], ['pelt', 9.6, 'w', { c: 0x8c7a66 }], ['roof', 12.2, 'w', { y: 1.8, z: 0.9, h: 2.5, l: { r: 4.6, k: 2.8 } }], ['snowshoes', 11.4, 'w']],
      stains: [[8, 11, 1, 'ash'], [8, 10.4, 0.7, 'scorch'], [12, 5, 0.6, 'oil']], motes: 26,
    },
    lodge: {
      name: "Warden's lodge", at: [20, -9], start: { x: 6, y: 6 }, sun: 0.5, litter: 6,
      doors: [{ to: 'stove', side: 's', at: 5 }],
      folk: [
        { id: 'fixer_yara', at: [7, 3], turn: 1.4, job: 'station' },
        { look: 'dusk_hand1', name: 'Lookout', at: [9, 5], turn: 2.4, act: 'talk', lines: ["Yara never shouts. That is how you know to run.", "Lane nine moved again. We did not move it."] },
      ],
      map: ['  ..........', ' ...........', ...Array(4).fill('............'), '........... ', '..........  '],
      ground: ['bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbiibbbbb', 'bbbbbiibbbbb'],
      ways: [[6, 7.8, 6, 3, 1.1], [6, 4, 3, 2, 0.9], [6, 4, 10, 3, 0.8]],
      things: [
        ['wardboard', 3, 0, { act: 'jobs' }], ['gaugedesk', 8, 0], ['carpet', 5, 3, { w: 3, d: 2, c: 0x3c5a7a, c2: 0xc8c0b0 }], ['furbench', 0, 4, { turn: 1 }], ['bootrack', 11, 2, { turn: 1 }], ['brazier', 3, 5], ['icepost', 1, 2], ['woodpile', 0, 6], ['iceblocks', 9, 6], ['barrel', 11, 0],
      ],
      hung: [['frostpane', 10.2, 'n', { w: 1.6 }], ['pelt', 5.6, 'w', { c: 0x6a5442 }], ['snowshoes', 7.6, 'n'], ['roof', 6.7, 'n', { y: 1.8, z: 0.9, h: 2.5, l: { r: 4.6, k: 3 } }], ['frostpane', 3.4, 'w', { w: 1.4 }]],
      stains: [[3.5, 5.6, 0.6, 'ash']], motes: 26,
    },
    icehouse: {
      name: 'Icehouse', at: [8, 21], start: { x: 2, y: 3 }, sun: 0.7,
      doors: [{ to: 'berth', side: 'n', at: 1 }, { to: 'stove', side: 'n', at: 12 }],
      folk: [
        { look: 'dusk_hand3', name: 'Storekeeper', keeper: 1, turn: 1.57, lines: ["Nothing spoils here. That is the whole sales talk.", "The fish is from before the war. Still good."] },
        { look: 'dusk_hand2', name: 'Packer', at: [12, 6], turn: 3.0, rounds: [[12, 6, 'pick', 3.0], [3, 6, 'pick', 0.1], [7, 5, null, -1.57]], lines: ["Ice goes out as ice. Comes back as invoices.", "Do not stand still too long. I pack fast."] },
      ],
      map: [...Array(7).fill('...............'), ' ............. ', '  ...........  '],
      ground: ['iiiiiiiiiiiiiii', 'iiisssssssssiii', 'iiiissssssssiii', 'iiiisssssssiiii', 'iiiiiisssiiiiii', 'iiiiiiiiiiiiiii', 'iiiiiiiiiiiiiii', 'iiiiiiiiiiiiiii', 'iiiiiiiiiiiiiii'],
      ways: [[2, 0.3, 4, 4.5, 1.1], [13, 0.3, 11, 4.5, 1.1], [4, 4.5, 11, 4.5, 1.1]],
      things: [
        ['coldstore', 5, 0, { act: 'store' }], ['iceblocks', 0, 6], ['iceblocks', 13, 5], ['iceblocks', 5, 6], ['iceblocks', 8, 6], ['sled', 9, 7], ['barrel', 0, 1], ['barrel', 14, 1], ['drift', 3, 8], ['icepost', 0, 5], ['icepost', 11, 6], ['sacks', 4, 0],
      ],
      hung: [['frostpane', 4.6, 'w', { w: 1.8 }], ['snowshoes', 2, 'w'], ['roof', 3.8, 'n', { y: 1.8, z: 0.9, h: 2.5, l: { r: 4.4, k: 2.6 } }]],
      stains: [], motes: 50,
    },
  },
};
