// Vesper Station: a fortress. A dock with cut corners, and from it a straight way to each of the three others. Written like mira_station.js.
//
//      ┌── drill hall ──┐
//      └───────┬────────┘
//        ┌─────┴───┐     ┌─────────────┐
//        │  dock   ├─────┤    mess     │
//        └─────┬───┘     └─────────────┘
//      ┌───────┴────────┐
//      │ quartermaster  │
const VESPER_STATION = {
  key: 'vesper', name: 'Vesper', start: 'dock', hall: { wall: 'armour', outside: 'bastions', light: 'searchlight', high: 3.8, zoom: 1.25 },
  places: {
    shipbay: { name: 'Ship bay', opens: 'loadout and ships', tab: 'loadout' },
    drones: { name: 'Drone rack', opens: 'drones and fleet', tab: 'drones' },
    launch: { name: 'Launch', opens: 'the way out: you fly off', does: 'go aboard' },
    store: { name: 'Store', opens: 'buy, sell and refit', tab: 'store' },
    jobs: { name: 'Jobs board', opens: 'all jobs of the station', tab: 'contracts' },
    warp: { name: 'Warp map', opens: 'routes and warp', tab: 'warp' },
    battle: { name: 'Gunnery range', opens: 'practice matches', tab: 'battle' },
    skills: { name: 'Training', opens: 'your skills', tab: 'skills' },
  },
  parts: {
    dock: {
      name: 'Dock', at: [0, 0], start: { x: 10, y: 10 }, sun: 0.62,
      doors: [{ to: 'mess', side: 'e', at: 7 }, { to: 'drill', side: 'n', at: 9 }, { to: 'stores', side: 's', at: 9 }],
      ship: { at: [5.5, 7.5], up: 1.12, width: 440, turn: Math.PI / 2 - 0.08 },
      folk: [
        { id: 'vex_dren', at: [12, 5], turn: 2.0, job: 'main', lines: ["I signed the log here at nine. And at Cinder at nine. And at Arix. I have filed a complaint.", "Vesper runs like a clock. I run like three clocks.", "If you meet me at Cinder, tell me I am late."] },
        { look: 'vesper_hand1', name: 'Dock guard', at: [11, 3], turn: 1.57, lines: ["Name. Ship. Purpose. Good. Now all three again, faster.", "That red line is not a decoration. It is a very thin wall."] },
        { look: 'vesper_hand2', name: 'Armourer', at: [1, 5], turn: 0.1, act: 'mine', lines: ["Your plating has opinions. I am correcting them.", "Clean guns, clean floor, clean conscience. Two out of three."] },
      ],
      map: ['   ........   ', '  ..........  ', ' ............ ', ...Array(11).fill('..............'), ' ............ ', '  ..........  '],
      ground: Array(16).fill('tttttttttttttt'),
      ways: [[10.5, 10, 13.8, 8, 1.1], [10.5, 10, 10, 0.3, 1.1], [10.5, 10, 10, 15.8, 1.1]],
      things: [
        ['berthpad', 2, 3], ['gripper', 1.5, 4], ['gripper', 1.5, 9], ['gangway', 9, 8, { act: 'launch', turn: 1 }], ['console', 4, 0, { act: 'shipbay' }], ['dronecells', 0, 11, { act: 'drones', turn: 1 }],
        ['column', 12, 2], ['column', 1, 2], ['ammo', 6, 14], ['ammo', 3, 14], ['spotlamp', 0, 8], ['spotlamp', 13, 12],
      ],
      hung: [['banner', 3.4, 'n'], ['banner', 7.8, 'n'], ['lightbar', 12.2, 'n', { w: 0.9 }], ['banner', 6, 'w'], ['lightbar', 9.2, 'w'], ['shutter', 4, 'w', { w: 1.2 }]],
      stains: [[5.5, 8, 1.1, 'oil'], [11, 10, 0.4, 'scorch']], motes: 14,
    },
    mess: {
      name: 'Mess', at: [18, 1], start: { x: 3, y: 7 }, sun: 0.5, litter: 4,
      doors: [{ to: 'dock', side: 'w', at: 6 }],
      folk: [
        { id: 'vesper_corvin', keeper: 1, turn: 1.57 },
        { look: 'vesper_hand3', name: 'Off duty', at: [4, 9], turn: 0.4, act: 'talk', lines: ["Eleven minutes to eat. I have used four on talking to you.", "Third row, second from the right. That was my cousin. Good helmet."] },
        { look: 'vesper_hand4', name: 'Off duty', at: [11, 8], turn: 2.6, act: 'talk', lines: ["We are allowed one joke a week. It was on Monday.", "The shutters close when the sun is right behind the target. Or when the cook is angry."] },
        { look: 'vesper_hand1', name: 'Runner', at: [13, 6], turn: 3.1, rounds: [[13, 6, null, 3.1], [6, 6, 'talk', -1.57], [8, 10, null, 0]], lines: ["Message for the sergeant. The message is: yes, sergeant.", "I run even when I am not carrying anything. It looks better."] },
      ],
      map: [' .............. ', ...Array(9).fill('................'), ' .............. ', '  ............  '],
      ground: ['tttttttttttttttt', 'tttttttttttttttt', 'tttttttttttttttt', 'tttttttttttttttt', 'tttttttttttttttt', 'tttttttttttttttt', 'tttwwwwwwwwwwttt', 'tttwwwwwwwwwwttt', 'tttwwwwwwwwwwttt', 'tttwwwwwwwwwwttt', 'tttttttttttttttt', 'tttttttttttttttt'],
      ways: [[0.3, 7, 10, 5.5, 1.1], [9, 6, 9, 10, 0.9]],
      things: [
        ['messbar', 7, 0, { act: 'talk' }], ['chairs', 5, 8], ['chairs', 9, 9], ['chairs', 13, 8], ['chairs', 2, 9], ['column', 14, 1], ['column', 0, 4], ['ammo', 0, 9, { turn: 1 }],
      ],
      hung: [['helmets', 3.6, 'n', { w: 3.6 }], ['banner', 14.4, 'n'], ['shutter', 2.4, 'w', { w: 1.7 }], ['banner', 9.4, 'w']],
      stains: [[9, 5.4, 0.5, 'oil']], motes: 14,
    },
    drill: {
      name: 'Drill hall', at: [2, -16], start: { x: 8, y: 8 }, sun: 0.75, litter: 14,
      doors: [{ to: 'dock', side: 's', at: 7 }],
      folk: [
        { id: 'vesper_runa', at: [6, 4], turn: -1.2, offers: 'battle' },
        { id: 'vesper_perrin', at: [12, 6], turn: 2.6, offers: 'skills' },
        { look: 'vesper_hand4', name: 'Recruit', at: [4, 3], turn: -1.57, act: 'pick', lines: ["Hit. Hit. Miss. Do not look at the miss.", "She said mine was fine. I am going to write home about it."] },
        { look: 'vesper_hand2', name: 'Recruit', at: [2, 8], turn: 0.2, act: 'mine', lines: ["Forty more. Then forty more.", "I hesitated once. In the soup queue. They wrote it down."] },
      ],
      map: ['  ..........  ', ' ............ ', ...Array(8).fill('..............'), ' ............ ', '  ..........  '],
      ground: ['pppppppttttttt', 'pppppppttttttt', 'pppppppttttttt', ...Array(9).fill('tttttttttttttt')],
      ways: [[8, 11.8, 8, 4, 1.1], [8, 5, 4, 3.4, 0.9]],
      things: [
        ['range', 2, 0, { act: 'battle' }], ['tactable', 9, 1, { act: 'warp' }], ['ringmat', 2, 6], ['ammo', 7, 0], ['column', 13, 2], ['column', 0, 2], ['ammo', 11, 9], ['spotlamp', 1, 5], ['spotlamp', 12, 8],
      ],
      hung: [['banner', 8, 'n'], ['shutter', 5, 'w', { w: 1.7 }], ['banner', 8, 'w'], ['lightbar', 11, 'n']],
      stains: [[4, 2.6, 0.8, 'scorch'], [3, 3.6, 0.5, 'scorch']], motes: 18,
    },
    stores: {
      name: 'Quartermaster', at: [2, 20], start: { x: 8, y: 4 }, sun: 0.4, litter: 6,
      doors: [{ to: 'dock', side: 'n', at: 7 }],
      folk: [
        { look: 'vesper_hand3', name: 'Quartermaster', keeper: 1, turn: 1.57, lines: ["Sign. Date. Sign the date.", "We have it in black. We have everything in black."] },
        { id: 'fixer_june', at: [11, 3], turn: 1.9, job: 'station' },
        { look: 'vesper_hand1', name: 'Loader', at: [3, 6], turn: 0.2, act: 'carry', lines: ["Ash from Cinder. Powder to the guns. Somebody makes money between the two, and it is June.", "Lift with the legs. Salute with the rest."] },
      ],
      map: ['..............', ...Array(6).fill('..............'), ' ............ ', '  ..........  '],
      ground: ['tttttttttttttt', 'tttttttttttttt', 'tttttttttttttt', 'tttttttttttttt', 'ggggtttttttttt', 'ggggtttttttttt', 'ggggtttttttttt', 'tttttttttttttt', 'tttttttttttttt'],
      ways: [[8, 0.3, 8, 5, 1.1], [8, 4.5, 3, 4, 0.9], [8, 4.5, 11, 4, 0.9]],
      things: [
        ['armoury', 1, 0, { act: 'store' }], ['orders', 10, 0, { act: 'jobs' }], ['ammo', 0, 5, { turn: 1 }], ['ammo', 1, 7], ['ammo', 4, 7], ['ammo', 9, 7], ['spotlamp', 13, 6],
      ],
      hung: [['banner', 6.5, 'n'], ['shutter', 5, 'w', { w: 1.4 }]],
      stains: [[3, 5, 0.6, 'ash'], [11, 5, 0.5, 'ash']], motes: 14,
    },
  },
};
