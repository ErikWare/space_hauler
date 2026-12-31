/*=== HARNESS:CONTENT:MIRA ===================================================*/
// Mira Station: four halls with doorways between them. Data only; walked by game/station_walk.js, drawn by game/hall_rig.js,
// whose head says how a hall is written. Beside that each part has
//   at            where its floor's corner 0, 0 lies on the plan of the station, in tiles: x east, y south. Two doorways that lead to
//                 each other lie opposite each other on it, a wall in one hall and the near edge of the other
//   doors' to     a part's name; whoever goes through comes out of that part's doorway back
//   things' act   what they are used for: 'talk' whoever stands behind it, anything else is a place
//   folk          { id: a key of content/residents.js } or { look, name, lines } for the nameless; at: tile, or keeper: 1;
//                 turn: where they look, radians, 0 = east, PI / 2 = south; act: what they do, a clip of CharRig;
//                 rounds: [[x, y, act or null, turn], ...] they go to and fro between; job: a provider of the Jobs tab ('station',
//                 'main'); offers: a place they can take the pilot to as well; lines: what one of the residents says only here
// places: what each act is, name and what it opens; tab: of the dock's menus; lines: what is
// read or happens there, in turn; with neither it is the way out.
// key: a word of its own for the pictures of its halls; hall: what all parts have in common, a part's own data goes before it
//
//             ┌───── engine deck ─────┐
//             └──┬─────────────────┬──┘
//          ┌─────┴───┐     ┌───────┴──────┐
//          │ hangar  ├─────┤    market    │
//          │         │     └──────────┬───┘
//          │         │    ┌───────────┴──┐
//          └─────────┴────┤   cantina    │
const MIRA_STATION = {
  key: 'mira', name: 'Mira Station', start: 'hangar',
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Warp map', opens: 'routes and warp', tab: 'warp' },
  },
  parts: {
    hangar: {
      name: 'Hangar', at: [0, 0], high: 3.4, zoom: 1.25, wall: 'brick', start: { x: 11, y: 11 }, sun: 0.6, ambient: [0.33, 0.29, 0.28],
      doors: [{ to: 'deck', side: 'n', at: 11 }, { to: 'market', side: 'e', at: 4 }, { to: 'cantina', side: 'e', at: 17 }],
      ship: { at: [6.5, 8.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'fixer_brek', at: [10, 13], turn: -0.9, job: 'station' },
        { look: 'hand_welder', name: 'Welder', at: [1, 9], turn: 0.2, act: 'mine', lines: ["Don't look at the spark. Don't look at me either.", "Your hull has more patch than hull. I like it."] },
        { look: 'hand_rigger', name: 'Rigger', at: [11, 6], turn: 3.1, rounds: [[11, 6, 'water', 3.1], [8, 2, null, 1.6], [2, 3, 'water', 1.2]], lines: ["Chain's older than the station. Never let go yet.", "She drips. They all drip."] },
        { look: 'hand_loader', name: 'Loader', at: [9, 15], turn: 1.6, rounds: [[9, 15, null, 1.6], [13, 12, null, 0.1], [6, 15, null, 3.1]], lines: ["Forty crates. Forty. Then forty more.", "Mind the hook."] },
      ],
      map: [...Array(13).fill('...............'), 'FFFF...........', '111F...........', '111F...........', '111|...........', '111|...........', '111F...........', '111F...........'],
      ground: [
        'pppppppppppeepp', 'ppppppppppeeepp', 'ppppppppppeeppp', 'pppppppppppeepp', 'ppgggggggppeeee', 'ppgggggggpppeee', 'pppppppppppeepp', 'pppppppppppeepp', 'eppppppppppeepp', 'eeppppppppeeepp',
        'eppppppppppeepp', 'pppppppppppeepp', 'pppppppppppeepp', 'bbbbppppppeeepp', 'bbbbvvvppppeepp', 'bbbbvvvvpppeeep', 'bbbbvvvvvppeeee', 'bbbbvvvvvveeeee', 'bbbbvvvvvvveeee', 'bbbbvvvvvvvvvpp',
      ],
      ways: [[11.5, 0.2, 11.8, 11, 1.3], [11.8, 11, 12, 18, 1.3], [12, 18, 14.8, 18, 1], [11.8, 5, 14.8, 5, 1], [11.6, 10, 10.6, 10, 0.8], [12, 16, 4, 17, 0.9], [4, 17, 2, 16, 0.6], [1, 2, 10, 2, 0.8], [1, 2, 1, 12, 0.7]],
      things: [
        ['cradle', 3, 4], ['gantry', 2.5, 5], ['gantry', 2.5, 10], ['launch', 10, 9, { act: 'launch', turn: 1 }], ['planbench', 12, 7, { act: 'shipbay' }], ['dronecage', 0, 15, { act: 'drones', turn: 1 }],
        ['railing', 0, 13, { w: 3.6 }], ['railing', 3, 14, { w: 1.8, turn: 1 }], ['railing', 3, 18, { w: 1.8, turn: 1 }], ['barrel', 0, 19], ['crates', 1, 19], ['tank', 0, 4, { turn: 1 }], ['worklamp', 1, 12], ['toolcart', 9, 14], ['motor', 6, 16], ['brazier', 9, 18],
        ['barrels', 13, 0], ['crates', 4, 19], ['crates', 13, 14], ['barrel', 14, 15], ['barrel', 14, 9], ['sacks', 9, 1], ['crates', 0, 0], ['hose', 7, 13],
      ],
      hung: [['bay', 5.2, 'n', { w: 5 }], ['roof', 9.5, 'n', { y: 2.1, z: 0.95, h: 3.04, s: 1.1, l: { r: 5, k: 3 } }], ['roof', 2.2, 'w', { y: 2.1, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.6, k: 2.8 } }], ['gears', 10, 'w', { s: 0.7, y: 2.2 }], ['lamp', 7.6, 'w'], ['roof', 16.6, 'w', { y: 2, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.4, k: 3 } }], ['pipes', 5.2, 'w', { y: 2.9, w: 3, steam: 1 }], ['board', 13.6, 'w', { text: 'MIND THE HOOK', y: 1.5, w: 1.3, size: 0.12, tilt: 0.04 }], ['chains', 18.4, 'w', { y: 2.8 }], ['downpipe', 0.7, 'n', { h: 3 }]],
      stains: [[6.5, 9, 1.3, 'oil'], [11.5, 8.5, 0.7, 'oil'], [8.5, 17.5, 0.9, 'scorch'], [1.5, 9.5, 0.8, 'scorch'], [12.6, 11.8, 0.6, 'oil'], [7, 14.6, 0.7, 'oil']],
    },
    market: {
      name: 'Market', at: [19, -6], high: 3.4, zoom: 1.25, wall: 'brick', start: { x: 5, y: 9 }, sun: 0.6,
      doors: [{ to: 'hangar', side: 'w', at: 10 }, { to: 'deck', side: 'n', at: 3 }, { to: 'cantina', side: 's', at: 14 }],
      folk: [
        { look: 'hand_clerk', name: 'Storekeeper', keeper: 1, turn: 1.57, lines: ["The cage is for the goods. Mostly.", "No credit. The last credit is still out there."] },
        { look: 'hand_trader', name: 'Stall keeper', at: [8, 11], turn: 0.4, act: 'talk', lines: ["Gears, sacks, copper pots. No questions, no returns.", "It fell off a ship. Slowly, while I unscrewed it."] },
        { look: 'hand_buyer', name: 'Trader', at: [13, 8], turn: 3.1, rounds: [[13, 8, 'talk', 3.0], [9, 5, null, -1.57], [3, 8, null, 1.57]], lines: ["Prices move. I move faster.", "You buying or blocking the lane?"] },
        { look: 'hand_smuggler', name: 'Runner', at: [15, 3], turn: 2.6, lines: ["Whatever they told you at the board, ask double.", "I'm not here. Neither is the parcel."] },
      ],
      map: [...Array(4).fill('......F1111111111'), '......FF==FFFFFFF', ...Array(8).fill('.................')],
      ground: [
        'seeessbbbbbbbbbbb', 'seeessbbbbbbbbbbb', 'sseessbbbbbbbbbbb', 'sseesssbbbbbbbbbb', 'sseeessssssssssss', 'ssseeesseesssssss', 'sssseeeeeesssssss', 'ssssseeeeeeesssss', 'ssssseeeesseeesss', 'eesseeeessssseess',
        'eeeeeeesssssseeep', 'eeeesssspppssseep', 'ssssssppppppsseep',
      ],
      ways: [[0.2, 11, 5, 9.5, 1.2], [4, 0.2, 4.2, 5, 1.1], [4.2, 5, 5, 9.5, 1.1], [5, 9, 9, 5.4, 1], [9, 3.5, 13, 3.5, 0.6], [5, 9.5, 12, 8, 1.1], [12, 8, 15, 12.8, 1.2], [1, 6, 4, 7, 0.7]],
      things: [
        ['cage', 7, 0, { act: 'store' }], ['orrery', 8, 7, { act: 'warp' }], ['jobsboard', 0, 4, { act: 'jobs', turn: 1 }], ['railing', 10, 4, { w: 6.8 }], ['railing', 6, 1, { w: 3.8, turn: 1 }], ['pillar', 6, 6], ['pillar', 12, 10],
        ['stall', 13, 5, { c: 0x7c3426 }], ['stall', 5, 11, { c: 0x4a5a3a }], ['crates', 13, 0], ['barrel', 16, 0], ['crates', 15, 1], ['sacks', 12, 0], ['sacks', 0, 7], ['barrel', 0, 8], ['barrels', 0, 0], ['crates', 1, 12], ['sacks', 3, 12], ['barrel', 16, 8], ['crates', 10, 12], ['sacks', 12, 12], ['barrel', 5, 0],
      ],
      hung: [['roof', 11.6, 'n', { y: 2, z: 1.1, h: 3.04, s: 1.1, l: { r: 4.8, k: 3 } }], ['pipes', 14.6, 'n', { y: 2.9, w: 3, steam: 1 }], ['roof', 6.6, 'w', { y: 2.1, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.6, k: 2.8 } }], ['gears', 2, 'w', { s: 0.55, y: 2.3 }], ['board', 15.2, 'n', { text: 'NO REFUNDS', y: 1.4, w: 1.1, size: 0.13, tilt: 0.05 }], ['chains', 8.4, 'w', { y: 2.8 }], ['port', 6, 'n', { r: 0.36, y: 2.1 }], ['lamp', 0.8, 'n']],
      stains: [[5, 10, 0.9, 'oil'], [11, 6, 0.6, 'ash'], [14.5, 9.5, 0.6, 'oil'], [2.5, 7, 0.6, 'oil']],
    },
    deck: {
      name: 'Engine deck', at: [7, -23], high: 3.4, zoom: 1.25, wall: 'iron', start: { x: 8, y: 9 }, sun: 0.35, ambient: [0.33, 0.26, 0.24],
      doors: [{ to: 'hangar', side: 's', at: 4 }, { to: 'market', side: 's', at: 15 }],
      folk: [
        { id: 'krag_voss', at: [9, 8], turn: 1.9, job: 'main' },
        { look: 'hand_stoker', name: 'Stoker', at: [3, 5], turn: -1.57, rounds: [[3, 5, 'hoe', -1.57], [3, 7, 'hoe', 3.0]], lines: ["She eats a ton a shift. So do I.", "Red is warm. White is run."] },
        { look: 'hand_oiler', name: 'Oiler', at: [12, 9], turn: -1.57, rounds: [[12, 8, 'water', -1.57], [17, 8, 'water', 0.1], [12, 2, null, -1.57]], lines: ["If it squeaks, oil. If it screams, run.", "That wheel has not stopped in thirty years. Nobody dares."] },
        { look: 'hand_miner', name: 'Stoker', at: [1, 11], turn: -1.2, act: 'mine', lines: ["Big lumps first.", "The dust gets in the soup."] },
      ],
      map: [...Array(3).fill('.........F111111111'), '.........FF==FFFFFF', ...Array(10).fill('...................')],
      ground: [
        'ppppppppppggggggggg', 'ppppppppppggggggggg', 'ppppppppppggggggggg', 'ppppppppppggggggggg', 'eeeeeepppppeepppppp', 'eeeeeeeppppeepppppp', 'eeeeeeeppppeepppppp', 'eeeeeegggggeepppppp', 'eeeeeegggggeegggppp', 'eeeeepgggggeegggppp',
        'eeeeeppppppeeeppppp', 'eeeeepppppppeeeeepp', 'eeeeeepppppppeeeepp', 'ppppeeppppppppeeepp',
      ],
      ways: [[5, 13.8, 5.5, 9, 1.2], [5.5, 9, 3.5, 5.5, 1.1], [5.5, 9.5, 9, 9.5, 1.1], [9, 9.5, 11.8, 6, 1], [11.8, 6, 12, 2.2, 0.8], [9, 9.5, 16, 13.8, 1.2], [12, 2, 18, 2, 0.6], [3, 8, 2, 11, 1]],
      things: [
        ['boiler', 2, 1], ['engine', 14, 5], ['coal', 0, 8, { turn: 1 }], ['gaugedesk', 15, 0], ['gaugedesk', 13, 0], ['railing', 13, 3, { w: 5.8 }], ['railing', 10, 3, { w: 0.9 }], ['railing', 9, 1, { w: 2.8, turn: 1 }], ['pump', 18, 9], ['pump', 18, 11], ['pump', 8, 0],
        ['barrels', 0, 4], ['toolcart', 7, 6], ['worklamp', 9, 11], ['pillar', 7, 10, { iron: 1 }], ['pillar', 13, 9, { iron: 1 }], ['hose', 6, 11], ['barrel', 18, 12], ['crates', 10, 13], ['barrel', 0, 13], ['coal', 0, 5, { turn: 1 }], ['barrel', 18, 4], ['sacks', 2, 13], ['tank', 10, 5],
      ],
      hung: [['pipes', 4.2, 'n', { y: 2.9, w: 3.6, n: 4, steam: 1 }], ['pipes', 11, 'n', { y: 2.7, w: 2.6 }], ['gears', 16.4, 'n', { s: 0.75, y: 2.2 }], ['lamp', 12.6, 'n'], ['downpipe', 0.8, 'w', { h: 3 }], ['downpipe', 7.7, 'n', { h: 3 }], ['pipes', 4, 'w', { y: 2.9, w: 3, n: 4 }], ['roof', 6.4, 'w', { y: 2.1, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.6, k: 2.6 } }], ['gears', 10.4, 'w', { s: 0.6, y: 2.2 }], ['roof', 12.6, 'w', { y: 2.1, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.4, k: 2.6 } }]],
      stains: [[4.5, 5, 1.2, 'ash'], [2.5, 9.5, 1.4, 'scorch'], [13, 7.5, 1, 'oil'], [16.8, 10, 0.9, 'oil'], [8, 9, 0.8, 'oil'], [5, 12, 0.7, 'ash']], motes: 40,
    },
    cantina: {
      name: 'Cantina', at: [18, 9], high: 3.4, zoom: 1.25, wall: 'timber', start: { x: 2, y: 10 }, sun: 0.55,
      doors: [{ to: 'hangar', side: 'w', at: 8 }, { to: 'market', side: 'n', at: 15 }],
      folk: [
        { id: 'mira_hobb', keeper: 1, turn: 1.57 },
        { id: 'mira_tolva', at: [5, 1], turn: 1.2, offers: 'warp' },
        { id: 'mira_jory', at: [10, 12], turn: -1.9, offers: 'drones' },
        { look: 'hand_gambler', name: 'Card player', at: [1, 13], turn: 0.1, act: 'talk', lines: ["I never bluff. That was one.", "Sit down. Bring money."] },
        { look: 'hand_smuggler', name: 'Card player', at: [4, 14], turn: 3.3, act: 'talk', lines: ["Crates? What crates.", "You saw nothing. You see it often."] },
        { look: 'hand_miner', name: 'Miner', at: [9, 15], turn: -1.8, act: 'talk', lines: ["Rock's honest. People aren't.", "Been under so long the lamp hurts."] },
        { look: 'hand_organist', name: 'Organist', at: [12, 2], turn: -1.57, act: 'talk', lines: ["Three pipes leak. Those are the good notes.", "It runs off the still. So do I."] },
        { look: 'hand_loader', name: 'Off shift', at: [16, 11], turn: -2.4, rounds: [[16, 11, null, 3.14], [15, 5, null, 2.4], [12, 12, null, -1.57]], lines: ["One more. Then the crates.", "Hobb waters it. Thank the stars."] },
      ],
      map: [...Array(3).fill('1111111111F.......'), 'FFFF==FFFFF.......', ...Array(13).fill('..................')],
      ground: [
        'bbbbbbbbbbbeeepppp', 'bbbbbbbbbbbbeepppp', 'bbbbbbbbbbbbbepppp', 'bbbbbbbbbbbbbbeppp', 'vvvbbbbbbbbbbbeepp', 'vvvvbbbbbbbbbbbepp', 'pvvvbbbbbbbbbbbbee', 'ppppebbbbbbbbbbbbe', 'pppppebbbbbbbbbbbb', 'ppppppebbbbbbbbbbb',
        'pppppeebbbbbbbbbbb', 'ppppeeebbbbbbbbbvv', 'epppebbbbbbbbbbvvv', 'eebbbbbbbbbbvvvvvv', 'ebbbbbbbbbbbvvvvvv', 'bbbbbbbbbppvvvvvvv', 'bbbbbbbbbpppvvvvvv',
      ],
      ways: [[0.3, 9, 3, 10, 1.2], [3, 10, 8, 11.7, 1.1], [8, 11.7, 13.5, 11.7, 1.2], [13.5, 11.7, 15.6, 6, 1], [15.6, 6, 16, 0.3, 1.2], [3, 10, 5, 4.2, 0.8], [5, 2.6, 2, 2.6, 0.5], [5, 2.6, 9, 2.6, 0.5], [8.5, 11.7, 6, 14.5, 0.8], [13.5, 11.7, 12, 15, 0.8]],
      things: [['bar', 6, 6, { act: 'talk' }], ['booth', 1, 0], ['booth', 7, 0], ['railing', 1, 3, { w: 3.8 }], ['railing', 8, 3, { w: 4.6 }], ['railing', 10, 1, { w: 3.8, turn: 1 }], ['organ', 11, 0], ['pillar', 4, 11], ['pillar', 14, 13], ['cardtable', 2, 13], ['stool', 13, 7], ['stool', 13, 9], ['table', 8, 14], ['table', 12, 15], ['stool', 7, 14], ['stool', 11, 15], ['stool', 14, 15], ['sacks', 0, 5], ['barrels', 16, 6], ['barrel', 17, 9], ['barrel', 17, 13], ['barrel', 6, 16], ['crates', 0, 11, { turn: 1 }], ['crates', 15, 16], ['sacks', 17, 15], ['barrel', 0, 16]],
      hung: [['port', 5.5, 'n', { world: 1, r: 0.46, y: 1.75 }], ['roof', 3.72, 'n', { y: 1.75, z: 0.9, h: 2.62, s: 1, l: { r: 4, k: 2.6 } }], ['roof', 7.28, 'n', { y: 1.75, z: 0.9, h: 2.62, s: 1, l: { r: 4, k: 2.6 } }], ['pipes', 12.9, 'n', { y: 2.9, w: 2.6, steam: 1 }], ['gears', 5.6, 'w', { s: 0.6, y: 2.35 }], ['board', 9.1, 'n', { text: 'NO CREDIT', y: 1.35, w: 0.9, size: 0.13, tilt: -0.06 }], ['downpipe', 6.6, 'w', { h: 3 }], ['lamp', 12, 'w'], ['roof', 13.75, 'w', { y: 1.9, z: 0.95, h: 3.04, s: 1.1, l: { r: 4.4, k: 3 } }], ['chains', 15.2, 'w', { y: 2.8 }], ['pipes', 11.9, 'w', { y: 2.9, w: 2, n: 2 }], ['lamp', 14.2, 'n']],
      stains: [[7.5, 12, 0.7, 'oil'], [3, 8, 0.6, 'oil'], [2.5, 15, 0.5, 'ash'], [13.5, 5, 0.7, 'scorch'], [11, 13.5, 0.5, 'oil']], motes: 34,
    },
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = MIRA_STATION;
