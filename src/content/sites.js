// sites.js — heavy body sites as data: all numbers of the fight, the grounds a site can stand on, and what stands on them.
// SiteFight.plan() (site_fight.js) makes one site of it from type, danger and id.

const SITE_FIGHT = {
  // hp: [armour, hull] at danger 4; strength: what each danger more or less adds to hp and damage
  strength: 0.12,
  kinds: {
    generator: { name: 'GENERATOR', r: 44, hp: [420, 260] }, twin: { name: 'TWIN GENERATOR', r: 40, hp: [230, 170] }, mast: { name: 'WATCH MAST', r: 36, hp: [200, 160] }, silo: { name: 'SILO', r: 42, hp: [220, 160] }, hive: { name: 'HIVE', r: 58, hp: [420, 300] }, core: { name: 'CORE', r: 78, hp: [560, 700] },
    // range, turn (degrees a second), warn (seconds between the warning and the shot), reload, dmg
    launcher: { name: 'LAUNCHER', r: 44, hp: [340, 380], turret: 1, range: 600, turn: 62, warn: 1, reload: 3.2, dmg: 260 },
    ion: { name: 'ION CANNON', r: 46, hp: [300, 340], turret: 1, range: 600, turn: 40, slow: 11, warn: 1.7, reload: 4.2, dmg: 430, width: 13, burn: 0.45 },
    flak: { name: 'FLAK TURRET', r: 40, hp: [240, 260], turret: 1, range: 270, turn: 95, slow: 30, warn: 0.6, reload: 1.7, dmg: 95, shots: 9, cone: 21, speed: 560 },
  },
  // Beside its big shot every turret that sees the ship fires a light gun that does not miss: some damage always comes through.
  // every: seconds between two rounds; spare: the part of dmg a ship escapes that circles at `at` radians a second or more.
  gun: { every: 0.9, dmg: 60, spare: 0.6, at: 1 },
  // A missile spares the buildings of its site, until the ship has stayed within hug of one for jam seconds: then it is blind to it; blast: how far it reaches there, past the edge of the rock it stands on
  missile: { name: 'MISSILE', speed: 310, launch: 170, turn: 2.1, life: 6.5, r: 13, hp: 20, hug: 200, jam: 2, blast: 165 },
  reach: { share: 0.45, min: 380, max: 560 },   // how far the ship's weapons reach at a part: this share of their range, between min and max: less than the turrets, so nobody shells a site from outside
  pair: 20, pairNear: 900,   // the second twin must fall within pair seconds; the clock stands while the ship is further off than pairNear
  crew: 2, brood: 9,         // a hive sends a guard every brood seconds while fewer than crew live
  early: { upTo: 3, guards: [0, 2, 2], hp: 0.8 },   // where a run begins, an armed site has so many guards at danger 1, 2, 3, with so many times the points of a ship there, and not what its type has
  // Guards have the roles of the player's drones and their outline: the one with number `at` in the garrison, from danger `from` on; all others attack.
  // shield: gives its shield to the others (faction.js, logi); repair: gives a hurt turret so many points a second within reach, times the strength of the danger, and shoots while there is none
  roles: { shield: { at: 1, from: 4, pack: 'logi', look: { model: 'drone_tank_t2', width: 74, tag: 'SHIELD', col: '#ffb45e' } }, repair: { at: 2, from: 6, rate: 22, reach: 300, look: { model: 'drone_repair_t2', width: 74, tag: 'REPAIR', col: '#7bd88f' } } },
  sight: 34, memory: 4, sweep: 0.55, dim: 0.5, chain: 0.3,   // sight: half angle of the sweep light; dim: what is left of range and turn without a mast
};

// bodies: [model, x, y, turn, size] in world units from the middle of the site; a body is solid, so it is cover too. Models and their sizes: site_rig.js.
// wreck_bow, wreck_mid, wreck_stern: the pieces of the ship that broke here, other_...: of a second one; plan() picks their classes from SITE_SHIPS.
// mounts: [index of the body, dx, dy from its middle], where parts stand, in the order of SITE_ARMS. A site stays within SITE_SPAN of its
// middle, so that a phone shows it, and leaves the ship a way of 44 between two bodies that do not touch.
const SITE_SPAN = { x: 345, y: 580, way: 44 };
const SITE_SHIPS = [{ id: 'krag', name: 'Krag carrier' }, { id: 'vex', name: 'Vex carrier' }, { id: 'nox', name: 'Nox carrier' }, { id: 'hauler', name: 'bulk hauler' }, { id: 'pirate', name: 'pirate carrier' }];
const SITE_GROUNDS = {
  small: {   // 0 turret, 1 its source
    asteroid_cluster: [
      { bodies: [['rock_table', 182, -112, 2.6, 0.98], ['rock_table', -178, 70, 0.1, 1], ['rock_ball', 24, 236, 0.4, 0.95], ['rock_long', -96, -330, 0.5, 0.8], ['rock_shard', 236, 214, 0.2, 0.8], ['rock_ball', -262, 330, 2.2, 0.7]], mounts: [[0], [1]] },
      { bodies: [['rock_long', -160, -170, 0.2, 1.05], ['rock_table', 170, 90, 1.7, 0.95], ['rock_tall', 130, -330, 0.6, 0.95], ['rock_ball', -190, 130, 1, 0.8], ['rock_ball', 10, 320, 2.1, 0.95], ['rock_shard', -250, 330, 0.7, 0.75]], mounts: [[0], [1]] },
      { bodies: [['rock_slab', 160, -40, 0.3, 1], ['rock_long', -170, -200, 2.8, 1], ['rock_spire', -210, 140, 0.8, 1], ['rock_arch', 60, 290, 0.2, 0.95], ['rock_ball', 90, -300, 1.1, 0.9]], mounts: [[0], [1]] },
      { bodies: [['rock_table', 0, -200, 1.3, 1.1], ['rock_slab', -160, 150, 2.4, 0.95], ['rock_twin', 215, 90, 0.5, 0.9], ['rock_shard', -260, -90, 1.7, 0.8], ['rock_tall', 130, 350, 0.9, 0.85]], mounts: [[0], [1]] },
    ],
    shipwreck: [
      { bodies: [['wreck_mid', 150, -130, -0.35, 1], ['wreck_stern', -170, 90, 0.3, 1], ['wreck_bow', -120, -350, -0.9, 0.9], ['rock_ball', 70, 250, 0.4, 0.9], ['rock_ball', 262, 150, 1.2, 0.6]], mounts: [[0, 20, 0], [1, 34, 4]] },
      { bodies: [['wreck_bow', -160, -150, 0.6, 1.05], ['rock_table', 175, 90, 1.2, 0.95], ['wreck_mid', 90, -370, 0.2, 0.9], ['wreck_stern', -150, 270, 2.6, 0.85], ['rock_shard', 262, -170, 0.4, 0.7]], mounts: [[0], [1]] },
      { bodies: [['wreck_stern', 170, -170, 0.7, 1], ['wreck_mid', -140, 60, 1.2, 1], ['wreck_bow', 150, 230, 1.9, 1], ['rock_ball', -210, -240, 0.6, 0.95], ['rock_shard', -60, 340, 1.1, 0.8]], mounts: [[0, 24, 2], [1, 0, 20]] },
      { bodies: [['wreck_mid', 10, -230, 0.1, 1.05], ['rock_slab', -180, 100, 2.1, 0.95], ['wreck_stern', 190, 60, -0.5, 1], ['wreck_bow', 60, 330, 0.3, 0.95], ['rock_ball', -260, -140, 0.4, 0.7]], mounts: [[0, 10, 0], [1]] },
    ],
    alien_derelict: [
      { bodies: [['rock_tall', 0, -120, 0.3, 1], ['rock_table', -190, 140, 1.4, 0.9], ['temple', 0, -390, 0, 0.9], ['gate', 185, 190, 0, 1], ['rock_ball', 226, -60, 2, 0.8]], mounts: [[0], [1]] },
      { bodies: [['temple', -90, -270, 0, 1], ['rock_table', 185, 60, 2.8, 0.92], ['gate', -170, 180, 0, 1], ['rock_ball', 50, 320, 0.8, 0.9], ['rock_shard', 230, -230, 1.6, 0.8]], mounts: [[0, 0, 108], [1]] },
      { bodies: [['altar', 150, -120, 0, 1.15], ['shrine', -180, 90, 0, 1.05], ['spine', -20, -380, 0.1, 0.95], ['pylon', 200, 170, 0, 1.1], ['pylon', -40, 300, 0, 1]], mounts: [[0, 0, 4], [1, 0, 78]] },
      { bodies: [['rock_slab', -130, -130, 0.7, 1.05], ['altar', 190, 110, 0, 1], ['shrine', 180, -330, 0, 1], ['gate', -170, 230, 0, 1.1], ['pylon', 40, 330, 0, 1]], mounts: [[0], [1, 0, 4]] },
    ],
  },
  mid: {   // 0 turret, 1 its source, 2 second turret, 3 second source
    asteroid_cluster: [
      { bodies: [['rock_table', -10, -60, 0.5, 1.05], ['rock_table', -200, 220, 2.1, 0.84], ['rock_long', 40, -370, 0.1, 1], ['rock_tall', 210, 200, 0.4, 0.95], ['rock_ball', -236, -210, 0.9, 0.9], ['rock_shard', 236, -170, 1.4, 0.8]], mounts: [[0], [1], [2], [3]] },
      { bodies: [['rock_long', 150, -60, 0.6, 1.05], ['rock_table', -180, 70, 1.1, 0.9], ['rock_tall', -170, -290, 0.2, 1], ['rock_table', 170, -350, 2.3, 0.84], ['rock_ball', 40, 270, 0.4, 0.95], ['rock_ball', -220, 340, 1.8, 0.7], ['rock_shard', 236, 190, 0.8, 0.8]], mounts: [[0], [1], [2], [3]] },
      { bodies: [['rock_slab', -30, 40, 0.9, 1.1], ['rock_table', 205, -200, 2.6, 0.9], ['rock_long', -190, -230, 0.6, 0.95], ['rock_slab', 200, 260, 1.5, 0.9], ['rock_spire', -230, 250, 0.4, 0.95], ['rock_ball', 20, -390, 1.2, 0.9]], mounts: [[0], [1], [2], [3]] },
    ],
    shipwreck: [
      { bodies: [['wreck_mid', 128, -40, -0.3, 1], ['wreck_stern', -178, 150, 0.35, 1.05], ['wreck_bow', -150, -270, -0.75, 1], ['rock_table', 180, -350, 0.9, 0.84], ['rock_ball', 40, 270, 1.2, 0.7], ['rock_ball', -220, -60, 3.1, 0.55]], mounts: [[0, 20, 0], [1, 34, 4], [2], [3]] },
      { bodies: [['wreck_mid', -140, -30, 0.4, 1], ['wreck_bow', 175, 190, 2.6, 1], ['wreck_stern', 160, -240, -0.5, 1], ['rock_table', -170, -330, 0.9, 0.84], ['rock_ball', -40, 280, 0.5, 0.95], ['rock_ball', 266, -10, 2.4, 0.6]], mounts: [[0, 10, 0], [1], [2, 24, 2], [3]] },
      { bodies: [['wreck_stern', 20, 30, 0.2, 1.1], ['rock_slab', -190, -200, 1.4, 0.95], ['wreck_mid', 190, -230, -0.6, 0.95], ['other_bow', 200, 250, 1.1, 1.05], ['rock_twin', -210, 250, 0.5, 0.95]], mounts: [[0, 26, 4], [1], [2, 0, -6], [3]] },
    ],
    alien_derelict: [
      { bodies: [['rock_tall', 0, -10, 1.1, 0.95], ['rock_table', -196, 130, 1.4, 0.86], ['temple', 0, -330, 0, 0.95], ['rock_table', 200, 150, 3.4, 0.86], ['gate', 0, 380, 0, 1]], mounts: [[0], [1], [2, 0, 104], [3]] },
      { bodies: [['temple', -120, -190, 0, 0.95], ['rock_table', 195, 10, 0.4, 0.86], ['rock_long', 140, -390, 0.3, 0.95], ['rock_table', -195, 220, 2.4, 0.86], ['gate', 70, 310, 0, 0.95], ['rock_ball', 256, 240, 1.3, 0.75]], mounts: [[0, 0, 104], [1], [2], [3]] },
      { bodies: [['altar', 0, 50, 0, 1.25], ['shrine', -205, -190, 0, 1.05], ['temple', 175, -270, 0, 0.95], ['altar', 215, 290, 0.3, 0.95], ['pylon', -220, 180, 0, 1.1], ['gate', -60, 380, 0, 1]], mounts: [[0, 0, 4], [1, 0, 78], [2, 0, 104], [3, 0, 4]] },
    ],
  },
  large: {   // 0 the core, 1 turret and 2 its store side by side, 3 and 4 twins, 5 mast, 6 hive, 7 second turret
    asteroid_cluster: [
      { bodies: [['rock_table', 0, -40, 0.6, 1.35], ['rock_long', 0, -470, 0.1, 0.95], ['rock_table', 226, 256, 0.2, 0.84], ['rock_table', -224, 250, 2.2, 0.84], ['rock_tall', -226, -290, 0.4, 0.95], ['rock_table', 222, -270, 1.3, 0.92], ['rock_ball', 0, 330, 1.7, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 0, 6], [6]] },
      { bodies: [['rock_table', -110, 110, 2, 1.35], ['rock_long', 100, -280, 2.9, 0.95], ['rock_table', 236, 60, 0.9, 0.84], ['rock_table', -190, 430, 2.7, 0.84], ['rock_tall', -240, -190, 0.9, 0.95], ['rock_table', 160, 330, 0.4, 0.92], ['rock_ball', -60, -470, 0.3, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 0, 6], [6]] },
      { bodies: [['rock_table', 70, 190, 0.2, 1.35], ['rock_long', -100, -120, 0.3, 0.95], ['rock_table', 238, -90, 2.2, 0.84], ['rock_table', -224, 330, 1.2, 0.84], ['rock_tall', 190, -330, 2.1, 0.95], ['rock_table', -110, -420, 0.5, 0.92], ['rock_ball', 60, 470, 2.6, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 0, 6], [6]] },
    ],
    shipwreck: [
      { bodies: [['rock_table', 0, -30, 0.6, 1.35], ['wreck_mid', 0, -440, 0.1, 1.05], ['rock_table', 226, 250, 0.2, 0.84], ['rock_table', -224, 256, 2.2, 0.84], ['wreck_bow', -232, -250, -0.8, 1], ['wreck_stern', 232, -240, 0.5, 1.02], ['rock_ball', 0, 340, 1.7, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 10, 4], [6]] },
      { bodies: [['rock_table', 30, 60, 1.9, 1.35], ['wreck_mid', -170, -220, 0.25, 1.05], ['rock_table', 236, -170, 0.9, 0.84], ['rock_table', -216, 310, 2.9, 0.84], ['wreck_bow', 70, -410, 0.5, 0.95], ['wreck_stern', 220, 350, -0.4, 1], ['rock_ball', 0, 400, 0.6, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 10, 4], [6]] },
      { bodies: [['rock_table', 0, 190, 1.1, 1.35], ['wreck_mid', 60, -170, -0.2, 1.05], ['rock_table', -238, -40, 0.3, 0.84], ['rock_table', 238, 20, 2.4, 0.84], ['wreck_bow', -170, -390, 0.6, 1], ['wreck_stern', -190, 430, 0.4, 1.02], ['rock_ball', 200, 400, 1.2, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 10, 4], [6]] },
    ],
    alien_derelict: [
      { bodies: [['rock_table', 0, -10, 1.2, 1.3], ['temple', 0, -440, 0, 0.95], ['rock_table', 230, 260, 0.2, 0.84], ['rock_table', -228, 250, 2.2, 0.84], ['rock_tall', -236, -230, 0.4, 0.95], ['rock_table', 236, -230, 1.3, 0.9], ['rock_ball', 0, 340, 1.7, 0.8]], mounts: [[0], [1, -64, 92], [1, 64, 92], [2], [3], [4], [5, 0, 6], [6]] },
      { bodies: [['rock_table', -20, 90, 2.1, 1.3], ['temple', -140, -330, 0, 0.95], ['rock_table', 240, -70, 0.7, 0.84], ['rock_table', -230, 340, 2.6, 0.84], ['rock_tall', 180, -360, 1.1, 0.95], ['rock_table', 226, 330, 0.3, 0.9], ['rock_ball', 0, 390, 1.4, 0.8], ['gate', -262, -60, 0, 0.9]], mounts: [[0], [1, -64, 92], [1, 64, 92], [2], [3], [4], [5, 0, 6], [6]] },
      { bodies: [['rock_table', 0, 160, 0.4, 1.3], ['temple', 40, -250, 0, 0.95], ['rock_table', 238, -40, 2.8, 0.84], ['rock_table', -238, 0, 1.5, 0.84], ['rock_tall', -230, -330, 1.7, 0.95], ['rock_table', 210, 420, 0.9, 0.9], ['rock_ball', -190, 390, 0.5, 0.8]], mounts: [[0], [1, -64, 92], [1, 64, 92], [2], [3], [4], [5, 0, 6], [6]] },
    ],
  },
};

// Strength by danger. parts: a kind for each mount of the ground, null leaves its rock bare. links: [from, to], numbers of parts; what a
// link does is set by the kind it starts from (site_fight.js, FEEDS). tough: times the points of its parts; fierce: times their damage; gun: that of the light gun once more.
const SITE_ARMS = [
  { upTo: 2, ground: 'small', tough: 1, fierce: 1, gun: 1, arms: [{ parts: ['launcher'], links: [] }, { parts: ['ion'], links: [] }, { parts: ['flak'], links: [] }] },
  { upTo: 4, ground: 'small', tough: 1, fierce: 1, gun: 1, arms: [{ parts: ['launcher', 'generator'], links: [[1, 0]] }, { parts: ['ion', 'generator'], links: [[1, 0]] }] },
  { upTo: 6, ground: 'mid', tough: 1, fierce: 1, gun: 1, arms: [
    { parts: ['launcher', 'mast', 'flak', null], links: [[1, 0], [1, 2]] },
    { parts: ['ion', 'twin', 'flak', 'twin'], links: [[1, 0], [3, 0]] },
    { parts: ['launcher', 'generator', 'flak', 'mast'], links: [[1, 0], [3, 2]] },
    { parts: ['ion', 'generator', 'launcher', 'silo'], links: [[1, 0], [3, 2]] }] },
  { upTo: 9, ground: 'large', tough: 8, fierce: 7, gun: 5, arms: [
    { parts: ['core', 'launcher', 'silo', 'twin', 'twin', 'mast', 'hive', 'ion'], links: [[3, 1], [4, 1], [5, 1], [5, 7], [2, 1], [0, 3], [0, 4], [0, 5], [0, 6], [0, 2]] },
    { parts: ['core', 'launcher', 'silo', 'twin', 'twin', 'mast', 'hive', 'flak'], links: [[3, 1], [4, 1], [5, 1], [5, 7], [2, 1], [0, 3], [0, 4], [0, 5], [0, 6], [0, 2]] }] },
];

// Sites without guns. grounds: the large bodies; stands: [index of the body, dx, dy] where old buildings can stand; thing: the same, for the one
// thing to do there. n: how many buildings; fallen: how many of them are ruins. loose: small bodies between the large ones, rolled.
const SITE_QUIET = {
  asteroid_cluster: { things: ['vein', 'beacon'], n: [1, 3], fallen: 0.55, buildings: ['generator', 'twin', 'mast', 'silo', 'hive'], loose: { models: ['rock_ball', 'rock_shard', 'rock_ball', 'rock_tall', 'rock_twin'], n: [2, 5], size: [0.6, 0.95] }, grounds: [
    { bodies: [['rock_table', -175, -90, 0.4, 1], ['rock_arch', 165, -270, 0.3, 1.1], ['rock_slab', 170, 110, 2, 1.05], ['rock_long', -110, 320, 0.2, 0.9]], stands: [[0], [2], [3]], thing: [2, 10, 6] },
    { bodies: [['rock_long', 0, -330, 0.1, 1], ['rock_twin', -210, 20, 1.2, 0.95], ['rock_spire', 190, -70, 0.3, 1.1], ['rock_table', 60, 260, 2.4, 1.05]], stands: [[3], [0], [1]], thing: [0, 0, 4] },
    { bodies: [['rock_table', 0, -40, 1.1, 1.35], ['rock_spire', -262, 250, 0.7, 0.9], ['rock_spire', 250, 262, 2.1, 1], ['rock_long', 10, -390, 0.2, 1]], stands: [[0, -72, -8], [0, 74, 16], [3]], thing: [3, -30, 2] },
    { bodies: [['rock_arch', 0, 30, 0.1, 1.25], ['rock_slab', -215, -230, 0.8, 0.95], ['rock_table', 215, -260, 2.9, 0.9], ['rock_twin', -190, 300, 0.4, 1], ['rock_tall', 205, 290, 1.4, 1]], stands: [[1], [2], [3]], thing: [1, 6, 4] },
    { bodies: [['rock_tall', 10, -400, 0.2, 1.05], ['rock_twin', 235, -170, 1.9, 0.9], ['rock_slab', 215, 170, 0.6, 0.95], ['rock_long', -40, 370, 3, 0.95], ['rock_table', -225, 120, 1.6, 0.9], ['rock_spire', -230, -210, 2.6, 1]], stands: [[4], [2], [3]], thing: [2, -4, 6] },
    { bodies: [['rock_long', -190, -300, 0.7, 1], ['rock_long', 40, -110, 0.7, 1.05], ['rock_long', 230, 90, 0.7, 0.9], ['rock_slab', -160, 210, 2.2, 1.1]], stands: [[3], [1], [0]], thing: [1, 8, 4] },
  ] },
  shipwreck: { things: ['recorder', 'hatch'], n: [0, 2], fallen: 0.7, buildings: ['mast', 'silo', 'generator', 'hive'], loose: { models: ['rock_ball', 'rock_shard', 'rock_ball', 'rock_spire'], n: [1, 4], size: [0.55, 0.9] }, grounds: [
    { bodies: [['wreck_bow', -120, -360, -0.9, 1], ['wreck_mid', 150, -130, -0.35, 1], ['wreck_stern', -160, 110, 0.3, 1.05], ['rock_slab', 170, 330, 1.1, 0.95]], stands: [[3], [1, 40, 0]], thing: [1, -20, 6] },
    { bodies: [['wreck_stern', 70, -370, 1.35, 1], ['wreck_mid', -30, -90, 1.5, 1.05], ['wreck_bow', 50, 200, 1.75, 1.05]], stands: [[1, 0, -20], [2]], thing: [1, 0, 30] },
    { bodies: [['wreck_mid', -205, -230, 0.1, 1.05], ['wreck_bow', 205, -110, 2.4, 1], ['wreck_stern', 150, 270, -0.6, 1], ['rock_table', -200, 170, 0.5, 0.95]], stands: [[3], [0, 30, 0]], thing: [0, -30, 6] },
    { bodies: [['wreck_stern', -205, -330, 0.5, 1], ['wreck_bow', 180, -290, -0.4, 1], ['wreck_mid', 0, -10, 0.15, 1.05], ['other_stern', -200, 290, -0.7, 0.95], ['other_bow', 200, 300, 0.8, 1]], stands: [[2, 40, 0]], thing: [2, -26, 6] },
    { bodies: [['rock_spire', -240, -260, 0.4, 1], ['wreck_mid', 20, -60, 0.2, 1.1], ['rock_table', 220, -350, 1.9, 0.85], ['wreck_bow', -210, 260, 0.9, 1.05], ['rock_arch', 200, 260, 0.2, 0.95]], stands: [[2], [1, 40, 0]], thing: [1, -30, 6] },
    { bodies: [['wreck_bow', 190, 330, 1.2, 1], ['wreck_stern', 170, -40, 0.2, 1.05], ['other_mid', -190, -270, -0.9, 1], ['rock_slab', -190, 150, 2.7, 0.95]], stands: [[3], [1, -34, 4]], thing: [2, 0, 8] },
  ] },
  alien_derelict: { things: ['hatch', 'beacon'], n: [0, 2], fallen: 0.5, buildings: ['mast', 'twin', 'silo', 'generator'], loose: { models: ['rock_ball', 'pylon', 'rock_shard', 'rock_ball'], n: [1, 3], size: [0.65, 0.95] }, grounds: [
    { bodies: [['temple', 0, -350, 0, 0.95], ['pylon', -215, -70, 0, 1], ['pylon', 215, -70, 0, 1], ['altar', 0, 30, 0, 1.05], ['gate', 0, 330, 0, 1]], stands: [[0, 0, 104]], thing: [3, 0, 4] },
    { bodies: [['spine', 0, -140, 0.2, 1], ['shrine', -200, 190, 0, 1.05], ['altar', 190, 230, 0.2, 1], ['pylon', 20, -400, 0, 1.1]], stands: [[2, 0, 4]], thing: [1, 0, 78] },
    { bodies: [['altar', 0, -50, 0, 1.1], ['pylon', -250, -190, 0, 1], ['pylon', 250, -190, 0, 1], ['pylon', -245, 150, 0, 1.1], ['pylon', 245, 150, 0, 1.1], ['shrine', 0, -400, 0, 1.05], ['gate', 0, 340, 0, 1.1]], stands: [], thing: [0, 0, 4] },
    { bodies: [['shrine', -205, -270, 0, 1], ['shrine', 205, -210, 0, 1.1], ['temple', 0, 100, 0, 1], ['gate', 0, -440, 0, 0.95], ['pylon', -240, 360, 0, 1], ['pylon', 240, 360, 0, 1]], stands: [[2, 0, 108]], thing: [2, 0, 108] },
    { bodies: [['spine', -160, -300, 0.9, 0.95], ['spine', 170, 170, -0.5, 1], ['altar', -215, 120, 0.4, 1], ['shrine', 200, -190, 0, 0.95]], stands: [[2, 0, 4]], thing: [3, 0, 72] },
    { bodies: [['gate', 0, 400, 0, 1.05], ['gate', 0, 170, 0, 1.05], ['temple', 0, -330, 0, 1], ['altar', -205, -70, 0, 0.95], ['altar', 205, -70, 0, 0.95]], stands: [[3, 0, 4], [2, 0, 108]], thing: [4, 0, 4] },
    { bodies: [['rock_slab', 0, 40, 0.5, 1.2], ['shrine', -200, -280, 0, 1], ['pylon', 240, -160, 0, 1.2], ['spine', 60, 370, 0.1, 1]], stands: [[0, -46, 0]], thing: [0, 48, 8] },
  ] },
};
// The share of the sites that has guns, by danger 0 to 9: about a third of all. The number that a site draws against it comes from its region.
const SITE_ARMED = [0, 0, 0.06, 0.15, 0.24, 0.35, 0.55, 0.75, 0.9, 0.9];

const SITE_PAY = { find: 80, thing: 150 };   // credits, times the loot factor of the danger

// The one thing to do at a site without guns. reach: how near the ship must be; sign: over it; line: what to do; says: what comes of it. An array of two lists:
// the first when it points to another site (%name), the second when there is none left to point to. rocks: how much ore a vein gives.
const SITE_THINGS = {
  hatch: { name: 'HATCH', reach: 420, sign: 'SCAN TO OPEN', line: 'There is a hatch in it: SCAN', says: ['The hatch opens. Somebody packed for a long trip.', 'The hatch opens. The air that comes out is still warm.', 'The hatch opens. All of it was left in good order.'] },
  beacon: { name: 'BEACON', reach: 340, sign: 'TAP TO WAKE', line: 'The beacon is asleep: tap it',
    says: [['The beacon wakes. Far off, %name answers.', 'The beacon turns once and points to %name.', 'The beacon calls one place, over and over: %name.'], ['The beacon wakes. Nothing answers.', 'The beacon wakes and calls. All it knew are found.']] },
  recorder: { name: 'RECORDER', reach: 340, sign: 'TAP TO READ', line: 'A recorder still runs: tap it',
    says: [['"We took what was left to %name. Do not follow us."', '"If you hear this, stay away from %name."', '"Course set for %name. Captain says one more stop."', '"It came from %name. We should have left it there."'], ['"...is anyone there? No. Well then. Good night."', '"Day ninety. The lamps went on by themselves again."']] },
  vein: { name: 'VEIN', reach: 420, sign: 'TAP TO MINE', line: 'There is ore in the rock: tap the vein', rocks: 3, says: ['The vein breaks open. Tow the ore home.'] },
};

// Jobs at these sites, offered at stations (game/site_quests.js). share: how often a board has one. suits: the highest danger offered is one above the
// highest the player has been to, and at most base + the ship's points (shield, armour, hull) / points.
// spare: so far below that, for all its places, because a site without guns has more guards. pay: credits, times the loot factor of the danger. near: one of so many nearest. %name: the site.
const SITE_QUESTS = {
  share: 0.45, suits: { base: 1.7, points: 1250 },
  raze: { near: 3, pay: 2400, title: 'FORTRESS: %name', text: 'Something has made a fortress of %name (danger %danger). It opens its core only when everything else there is down. Bring it down, then come back for your pay.' },
  core: { near: 3, pay: 3200, chase: { n: 3, speed: 1.25 }, title: 'STEAL THE CORE: %name', text: 'We want the core of %name (danger %danger). Bring the fortress down, take what is left of the core in tow and bring it to any station. What is left of the hive will come after you: it turns back at its limit.' },
  beacons: { n: 3, spare: 1, pay: 500, title: 'THREE BEACONS', text: 'Three old beacons sleep out here (danger %danger at most). Wake all three and their bearings cross at a place that is on no chart. Go and see what it is.' },
};

// Names: every pair of first and second is one, no site shares it (game/site_log.js). No list may have a multiple of 7 entries.
const SITE_NAMES = {
  asteroid_cluster: { say: 'The %1 %2',
    first: ['Dull', 'Broken', 'Quiet', 'Ashen', 'Blind', 'Crooked', 'Sunken', 'Hungry', 'Grey', 'Bitter', 'Restless', 'Burnt', 'Leaning', 'Lame', 'Deaf', 'Dusty', 'Last', 'Idle', 'Narrow', 'Stale', 'Sour', 'Nameless', 'Split', 'Rough'],
    second: ['Forge', 'Anvil', 'Knuckles', 'Teeth', 'Quarry', 'Kiln', 'Stair', 'Table', 'Shepherd', 'Orchard', 'Hearth', 'Mill', 'Cairn', 'Fists', 'Furrow', 'Herd', 'Pit', 'Ferry', 'Bench', 'Ladder', 'Cellar', 'Cradle', 'Sieve', 'Yard'] },
  shipwreck: { say: 'The %1 %2',
    first: ['Patient', 'Loyal', 'Second', 'Brave', 'Late', 'Merry', 'Proud', 'Honest', 'Weary', 'Lucky', 'Sworn', 'Gentle', 'Stubborn', 'Good', 'Quick', 'Modest', 'Thrifty', 'Faithful', 'Plain', 'Cheerful', 'Careful', 'Long', 'Bold', 'Homesick'],
    second: ['Juggler', 'Regent', 'Drummer', 'Pilgrim', 'Heron', 'Baker', 'Daughter', 'Wager', 'Promise', 'Tailor', 'Ox', 'Sparrow', 'Bargain', 'Errand', 'Harvest', 'Miller', 'Uncle', 'Lantern', 'Cousin', 'Goose', 'Ledger', 'Piper', 'Candle', 'Magpie'] },
  alien_derelict: { say: '%1 of the %2',
    first: ['Temple', 'House', 'Well', 'Court', 'Hall', 'Garden', 'Stair', 'Vault', 'Altar', 'Nest', 'Seat', 'Gate'],
    second: ['First Bell', 'Slow Breath', 'Nine Doors', 'Open Hand', 'Pale Host', 'Long Sleep', 'Bone Lamps', 'Last Guest', 'Green Hour', 'Folded Wings', 'Still Water', 'Quiet Teeth', 'Low Sun', 'Kept Names', 'Old Rain', 'Warm Stone', 'Thin Light', 'Buried Song', 'Second Shadow', 'Empty Chair', 'Closed Mouth', 'Small Hours', 'White Roots', 'Patient Eye'] },
};
// History, two lines: what happened, and how it stands now. %ship: the class of the wreck; %crew: a number.
const SITE_LORE = {
  asteroid_cluster: {
    past: ['Miners cut halls into these rocks and left them in one night.', 'Something smelted ore here before there were ships.', 'The rocks were towed here and set in a ring. Nobody knows by whom.', 'Two claims met here. Neither was ever paid out.', 'The drills stopped when they reached a wall that was not rock.', 'A whole town hung on these rocks for thirty years.', 'These rocks drift together again each time they are pulled apart.', 'The first survey marked it empty. The second marked it closed.', 'A tug captain hid a cargo here and died with the numbers.', 'Every rock here was hollowed out from the inside.', 'The owners sold it three times and never came to see it.', 'It is on no chart older than the last war.'],
    quiet: ['The buildings are dark now, and the rock has grown over them.', 'Once a day the pumps still turn over.', 'What they came for is still in the ground.', 'The lamps came on last winter. Nobody had wired them.', 'Dust lies on everything but the doors.', 'Whatever was built here, it was never meant for people.', 'Traders pass it by and do not say why.', 'The roots of the buildings go deeper than any shaft.', 'Half of it has fallen. The other half hums.', 'Somebody has swept the landing.'],
    armed: ['The fires are out. The guns are not.', 'Whoever left set the guns to watch.', 'Its guns have let nobody pass since.', 'The guns turn, even when there is nothing to see.', 'Ships that come close are not warned twice.', 'Something in there still counts every ship that comes.', 'Three ships went to look. The guns are still warm.', 'It sleeps until you shine a light on it.'] },
  shipwreck: {
    past: ['A %ship. It called in every hour, and then it did not.', 'A %ship, two days from port when something cut it in three.', 'This %ship went out with %crew crew. None were found.', 'The crew of this %ship locked the doors from the inside.', 'A %ship that answered a distress call and sent the next one.', 'This %ship was sold for scrap. It never reached the yard.', 'A %ship, lost with a full hold and a clean record.', 'They say this %ship turned back to look for one of its crew.', 'A %ship whose log ends in the middle of a word.', 'This %ship flew on for a year after the crew was gone.', 'A %ship, torn apart by something it had on board.', 'The owners wrote this %ship off before it was missing.'],
    quiet: ['Now stone grows through the decks.', 'Its call sign still answers, in no language of theirs.', 'Salvagers come as far as the hull and turn around.', 'The ribs around it are bone, and they are not old.', 'One cabin light goes on every evening.', 'What tore it open has moved in.', 'The hold is empty. The locks are whole.', 'The clocks on board all run, and no two agree.', 'Somebody has been mending it, badly.', 'It is colder inside than it should be.'],
    armed: ['What moved in has brought guns.', 'The hull is dead. The guns on it are not.', 'Something has bolted its own guns to the deck.', 'It fires on every flag, its own too.', 'Those guns were never on its papers.', 'It is bait, and it works.', 'Salvagers went in. Then the guns came on.', 'It lets you read the name. Then it shoots.'] },
  alien_derelict: {
    past: ['The door has been closed since before the first chart.', 'Nobody built this. It was here when the stars were mapped.', 'The stone is older than the sun it stands by.', 'Pilgrims came here for a while. They did not say what for.', 'It was found with all its lamps lit and nobody in it.', 'The ribs are real. Nobody has found what they belonged to.', 'Three expeditions measured it. It has three different sizes.', 'It faces away from every inhabited world.', 'No tool marks, no seams, no floor plan that stays the same.', 'It was a grave, or a ship, or both.', 'Its steps are worn, but not by feet.', 'The first pilot to find it came home and took up farming.'],
    quiet: ['The lamps beside it are lit fresh every day.', 'It is warm to the touch.', 'Something in it breathes, very slowly.', 'Radios go quiet near it.', 'It has turned a little since last year.', 'There is one more lamp than there was.', 'Nothing grows on it and nothing rots in it.', 'Sit still long enough and it looks back.', 'The bones are polished. Somebody does that.', 'It only opens for those who ask.'],
    armed: ['It does not like to be looked at.', 'Its eye is open, and it is armed.', 'What guards it has never slept.', 'It lets dust in, and nothing else.', 'Come in peace or not, it is the same to the guns.', 'The last ones who knocked are still out there.', 'It was built to keep something. It still does.', 'It counts to three before it fires.'] },
};
if (typeof module !== 'undefined' && module.exports) module.exports = { SITE_FIGHT, SITE_SPAN, SITE_SHIPS, SITE_GROUNDS, SITE_ARMS, SITE_QUIET, SITE_ARMED, SITE_NAMES, SITE_LORE, SITE_PAY, SITE_THINGS, SITE_QUESTS };
