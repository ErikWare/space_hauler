const MIRA_AREAS = LandAreas.WORLDS.mira;   // her layout, content/mira_land.js
// Where the page can go at once, and what has to be so there: [name, area, x, y, jobs]; jobs: 'core' the core is looked for, 'done' the job board is finished, a number: the hour.
const PLACES = {
  house: ['Your house', 'home', 59, 74], barn: ['The barn', 'home', 73, 63], cantina: ['Evening', 'town', 36, 31, 19],
  north: ['North Wood', 'north', 22, 36], wilds: ['The wilds', 'wild_0_0', 34, 42], road: ['The road', 'road', 3, 62], town: ['The town', 'town', 42, 54], well: ['The well', 'town', 34, 37], falls: ['The falls', 'falls', 20, 30], outlook: ['The outlook', 'falls', 18, 6],
  digging: ['The digging', 'falls', 10, 12], cave: ['A cave', 'home', 65, 94], lake: ['Long Lake', 'lake', 3, 29], freighter: ['The freighter', 'lake', 50, 39, 'core'], vault: ['The vault', 'lake', 44, 11, 'done'], wood: ['The oak wood', 'wood', 11, 3], ruin: ['The old hall', 'wood', 41, 15],
};
