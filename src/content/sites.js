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
  sight: 34, memory: 4, sweep: 0.55, dim: 0.5, chain: 0.3,   // sight: half angle of the sweep light; dim: what is left of range and turn without a mast
  follow: 2600,              // guards hunt the ship until it is this far from the middle of the site; then they go home, and meet it again when it comes back
};

// bodies: [model, x, y, turn, size] in world units from the middle of the site; a body is solid, so it is cover too. Models and their sizes: site_rig.js.
// wreck_bow, wreck_mid, wreck_stern: the pieces of the ship that broke here, other_...: of a second one; plan() picks their classes from SITE_SHIPS.
// mounts: [index of the body, dx, dy from its middle], where parts stand, in the order of SITE_ARMS. A site stays within SITE_SPAN of its
// middle, so that a phone shows it, and leaves the ship a way of 44 between two bodies that do not touch.
const SITE_SPAN = { x: 345, y: 580, way: 44 };
const SITE_SHIPS = ['krag', 'vex', 'nox', 'hauler', 'pirate'];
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
    ],
    shipwreck: [
      { bodies: [['rock_table', 0, -30, 0.6, 1.35], ['wreck_mid', 0, -440, 0.1, 1.05], ['rock_table', 226, 250, 0.2, 0.84], ['rock_table', -224, 256, 2.2, 0.84], ['wreck_bow', -232, -250, -0.8, 1], ['wreck_stern', 232, -240, 0.5, 1.02], ['rock_ball', 0, 340, 1.7, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 10, 4], [6]] },
      { bodies: [['rock_table', 30, 60, 1.9, 1.35], ['wreck_mid', -170, -220, 0.25, 1.05], ['rock_table', 236, -170, 0.9, 0.84], ['rock_table', -216, 310, 2.9, 0.84], ['wreck_bow', 70, -410, 0.5, 0.95], ['wreck_stern', 220, 350, -0.4, 1], ['rock_ball', 0, 400, 0.6, 0.8]], mounts: [[0], [1, -62, 0], [1, 62, 0], [2], [3], [4], [5, 10, 4], [6]] },
    ],
    alien_derelict: [
      { bodies: [['rock_table', 0, -10, 1.2, 1.3], ['temple', 0, -440, 0, 0.95], ['rock_table', 230, 260, 0.2, 0.84], ['rock_table', -228, 250, 2.2, 0.84], ['rock_tall', -236, -230, 0.4, 0.95], ['rock_table', 236, -230, 1.3, 0.9], ['rock_ball', 0, 340, 1.7, 0.8]], mounts: [[0], [1, -64, 92], [1, 64, 92], [2], [3], [4], [5, 0, 6], [6]] },
      { bodies: [['rock_table', -20, 90, 2.1, 1.3], ['temple', -140, -330, 0, 0.95], ['rock_table', 240, -70, 0.7, 0.84], ['rock_table', -230, 340, 2.6, 0.84], ['rock_tall', 180, -360, 1.1, 0.95], ['rock_table', 226, 330, 0.3, 0.9], ['rock_ball', 0, 390, 1.4, 0.8], ['gate', -262, -60, 0, 0.9]], mounts: [[0], [1, -64, 92], [1, 64, 92], [2], [3], [4], [5, 0, 6], [6]] },
    ],
  },
};

// Strength by danger. parts: a kind for each mount of the ground, null leaves its rock bare. links: [from, to], numbers of parts; what a
// link does is set by the kind it starts from (site_fight.js, FEEDS).
const SITE_ARMS = [
  { upTo: 2, ground: 'small', arms: [{ parts: ['launcher'], links: [] }, { parts: ['ion'], links: [] }, { parts: ['flak'], links: [] }] },
  { upTo: 4, ground: 'small', arms: [{ parts: ['launcher', 'generator'], links: [[1, 0]] }, { parts: ['ion', 'generator'], links: [[1, 0]] }] },
  { upTo: 6, ground: 'mid', arms: [
    { parts: ['launcher', 'mast', 'flak', null], links: [[1, 0], [1, 2]] },
    { parts: ['ion', 'twin', 'flak', 'twin'], links: [[1, 0], [3, 0]] },
    { parts: ['launcher', 'generator', 'flak', 'mast'], links: [[1, 0], [3, 2]] },
    { parts: ['ion', 'generator', 'launcher', 'silo'], links: [[1, 0], [3, 2]] }] },
  { upTo: 9, ground: 'large', arms: [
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
if (typeof module !== 'undefined' && module.exports) module.exports = { SITE_FIGHT, SITE_SPAN, SITE_SHIPS, SITE_GROUNDS, SITE_ARMS, SITE_QUIET, SITE_ARMED };
