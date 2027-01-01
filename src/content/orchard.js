// orchard.js: the fruit trees a player can plant, three for each world: an early one, a steady one and a rare one. Data only; a new
// tree is a new row. Models: game/orchard_rig.js. The plan: backlog/v1.1.0-farm-ground.md, "Orchard"; tools/world_sim tries the numbers.
//   id, name, line   the tree, and what is said about it · fruit: [id of the good, its name when there are more, its sign in a line of text]; one of them is called as the tree is
//   sapling          gold · days: nights until the first fruit · every: nights from one harvest to the next · n: fruits a harvest, no luck in it · sell: gold for one
//   thirsty          it must be watered while it grows; once grown, never
//   look             crown: a shape in CROWNS of orchard_rig.js · tall: the trunk, wide: the crown, units (a hero is 1) · leaf: dark, middle, light · bark · bloom
//                    fruit: { shape: in FRUITS there, icon: in FRUIT_SHAPE of item_icons.js, if not the same, c: its colour, c2: cap, seeds or stalk, r: size, n: how many hang there, glow }
// One number is kept for a tree, as for a crop: `prog`, the nights it has grown. Full of fruit at `days`; picked, it goes back to days - every.
const ORCHARD = (() => {
  // What the three have in common wherever they grow.
  const early = { use: 'early', days: 5, every: 2, thirsty: true }, steady = { use: 'steady', days: 8, every: 3, thirsty: true }, rare = { use: 'rare', days: 14, every: 5, thirsty: true };
  const TREES = [
    // Mira
    { id: 'sky_plum', world: 'mira', name: 'Sky Plum', fruit: ['skyplum', 'Sky Plums', '🟣'], ...early, sapling: 550, n: 8, sell: 22, line: 'First to fruit and first to boast about it. Blue as noon, gone by evening.',
      look: { crown: 'oval', tall: 0.86, wide: 0.52, leaf: [0x8fa53a, 0xaabf4a, 0xc6d566], bark: 0x8b6a58, bloom: 0xffffff, fruit: { shape: 'plum', c: 0x5a5fd0, c2: 0x8f9af0, r: 0.1, n: 16 } } },
    { id: 'hearth_apple', world: 'mira', name: 'Hearth Apple', fruit: ['hearthapple', 'Hearth Apples', '🍎'], ...steady, sapling: 1100, n: 6, sell: 52, line: 'Every kitchen on Mira has an opinion about these. All of them involve butter.',
      look: { crown: 'round', tall: 0.92, wide: 0.74, leaf: [0x2f6b3a, 0x3f8246, 0x569a54], bark: 0x6d4c38, bloom: 0xffc6d6, fruit: { shape: 'apple', c: 0xe0362c, c2: 0x6a4630, r: 0.125, n: 13 } } },
    { id: 'honey_quince', world: 'mira', name: 'Honey Quince', fruit: ['honeyquince', 'Honey Quinces', '🍐'], ...rare, sapling: 2400, n: 5, sell: 125, line: 'Takes its time, leans on nobody, and smells of a whole summer at once.',
      look: { crown: 'weeping', tall: 1.3, wide: 0.7, leaf: [0x7f9f5c, 0x98b56c, 0xb6cb84], bark: 0x9a8064, bloom: 0xfff0a8, fruit: { shape: 'pear', c: 0xffc02a, c2: 0x7a5a30, r: 0.14, n: 12, glow: 0.15 } } },
    // Dusk
    { id: 'snap_cherry', world: 'dusk', name: 'Snap Cherry', fruit: ['snapcherry', 'Snap Cherries', '🍒'], ...early, sapling: 550, n: 6, sell: 30, line: 'Frozen on the branch, they crack between your teeth. Children count the snaps.',
      look: { crown: 'cone', tall: 0.72, wide: 0.66, leaf: [0x2c5f5c, 0x3a7670, 0x549088], bark: 0x5c4658, bloom: 0xffe2ee, fruit: { shape: 'pair', c: 0xe8304a, c2: 0x8a5a4a, r: 0.085, n: 14 } } },
    { id: 'lantern_pear', world: 'dusk', name: 'Lantern Pear', fruit: ['lanternpear', 'Lantern Pears', '🍐'], ...steady, sapling: 1150, n: 5, sell: 66, line: 'They glow when they are ready, so the dark half of the year picks them too.',
      look: { crown: 'pads', tall: 0.96, wide: 0.78, leaf: [0x466290, 0x5a7aa8, 0x7c9ac2], bark: 0x4e3e54, bloom: 0xf4f0ff, fruit: { shape: 'pear', icon: 'lantern', c: 0xffc24a, c2: 0x6a4a44, r: 0.115, n: 13, glow: 0.45 } } },
    { id: 'veil_plum', world: 'dusk', name: 'Veil Plum', fruit: ['veilplum', 'Veil Plums', '🟢'], ...rare, sapling: 2500, n: 3, sell: 210, line: 'On a clear night the sky and the tree are the same green, and neither will say who began it.',
      look: { crown: 'weeping', tall: 1.3, wide: 0.72, leaf: [0x8f7cc8, 0xaa98dc, 0xcabcf0], bark: 0x6c5a78, bloom: 0xffffff, fruit: { shape: 'plum', c: 0x2fd09a, c2: 0xa8f8d8, r: 0.13, n: 12, glow: 0.2 } } },
    // Cinder
    { id: 'spark_currant', world: 'cinder', name: 'Spark Currant', fruit: ['sparkcurrant', 'Spark Currants', '🍓'], ...early, sapling: 550, n: 10, sell: 18, line: 'Small, sour and hot. Smiths eat them by the fistful and deny it.',
      look: { crown: 'umbrella', tall: 0.92, wide: 0.72, leaf: [0x8a7a2e, 0xa39338, 0xbfae4c], bark: 0x3c3034, bloom: 0xffb47a, fruit: { shape: 'berries', c: 0xff5a1e, c2: 0xffa03c, r: 0.115, n: 12, glow: 0.35 } } },
    { id: 'kiln_peach', world: 'cinder', name: 'Kiln Peach', fruit: ['kilnpeach', 'Kiln Peaches', '🍑'], ...steady, sapling: 1200, n: 6, sell: 56, line: 'Ripens from below, where the ground is warm. Best eaten standing up.',
      look: { crown: 'round', tall: 0.9, wide: 0.74, leaf: [0x6e2a3c, 0x883848, 0xa44e58], bark: 0x4a3a3c, bloom: 0xffd2b0, fruit: { shape: 'apple', icon: 'peach', c: 0xffa456, c2: 0x3c2c2c, r: 0.13, n: 13 } } },
    { id: 'heartcoal_fig', world: 'cinder', name: 'Heartcoal Fig', fruit: ['heartcoalfig', 'Heartcoal Figs', '🌰'], ...rare, sapling: 2500, n: 4, sell: 157, line: 'Looks burnt. Is not. Break one open and you can read by it.',
      look: { crown: 'poms', tall: 0.96, wide: 0.78, leaf: [0x9a938c, 0xb4ada4, 0xd0c9be], bark: 0x2e2629, bloom: 0xff7a4a, fruit: { shape: 'ember', c: 0xff6a1c, c2: 0x3a2228, r: 0.135, n: 12, glow: 0.8 } } },
    // Sorn
    { id: 'dune_lemon', world: 'sorn', name: 'Dune Lemon', fruit: ['dunelemon', 'Dune Lemons', '🍋'], ...early, sapling: 500, n: 7, sell: 24, line: 'One in the water bottle and the road is half as long.',
      look: { crown: 'oval', tall: 0.8, wide: 0.54, leaf: [0x4f7f44, 0x669654, 0x86b06a], bark: 0x8e6848, bloom: 0xffffff, fruit: { shape: 'lemon', c: 0xffe03a, c2: 0x7a6a3a, r: 0.1, n: 15 } } },
    { id: 'amber_date', world: 'sorn', name: 'Amber Date', fruit: ['amberdate', 'Amber Dates', '🌴'], ...steady, sapling: 1050, n: 12, sell: 25, line: 'Whoever plants one plants it for the caravans. They always leave something back.',
      look: { crown: 'palm', tall: 1.62, wide: 0.78, leaf: [0x6f8f3a, 0x88a848, 0xa2be5c], bark: 0xa67c54, bloom: 0xfff4cc, fruit: { shape: 'bunch', c: 0xffa02e, c2: 0xe0701e, r: 0.14, n: 6, glow: 0.2 } } },
    { id: 'mirage_pomegranate', world: 'sorn', name: 'Mirage Pomegranate', fruit: ['miragepomegranate', 'Mirage Pomegranates', '🔴'], ...rare, sapling: 2400, n: 4, sell: 152, line: 'From afar you think it is water. Close by you think it is treasure. It is better than both.',
      look: { crown: 'umbrella', tall: 1.12, wide: 0.86, leaf: [0x2c8a8c, 0x3fa6a2, 0x6cc4ba], bark: 0x7c4c38, bloom: 0xff9a7a, fruit: { shape: 'crowned', c: 0xd8203e, c2: 0xffb060, r: 0.135, n: 11, glow: 0.12 } } },
    // Vesper
    { id: 'pip_lychee', world: 'vesper', name: 'Pip Lychee', fruit: ['piplychee', 'Pip Lychees', '🌸'], ...early, sapling: 550, n: 9, sell: 20, line: 'The frogs know first. When they go quiet, bring a basket.',
      look: { crown: 'poms', tall: 0.84, wide: 0.7, leaf: [0x5f9c34, 0x7ab544, 0x9ccc60], bark: 0x7c6a58, bloom: 0xfff6e0, fruit: { shape: 'crowned', icon: 'lychee', c: 0xf0508a, c2: 0xffd0dc, r: 0.095, n: 16 } } },
    { id: 'chime_mango', world: 'vesper', name: 'Chime Mango', fruit: ['chimemango', 'Chime Mangoes', '🥭'], ...steady, sapling: 1150, n: 4, sell: 82, line: 'They knock together in the wind, and the whole terrace knows it is time.',
      look: { crown: 'fan', tall: 1.2, wide: 0.84, leaf: [0x23705c, 0x2f8c6c, 0x4aa87e], bark: 0x6a7c5c, bloom: 0xffb8e0, fruit: { shape: 'drop', c: 0xff9a2a, c2: 0xf0524a, r: 0.13, n: 7 } } },
    { id: 'choir_starfruit', world: 'vesper', name: 'Choir Starfruit', fruit: ['choirstarfruit', 'Choir Starfruit', '⭐'], ...rare, sapling: 2500, n: 6, sell: 105, line: 'Hum to it while it grows. It does nothing for the fruit, but it is good manners.',
      look: { crown: 'tiers', tall: 0.9, wide: 0.82, leaf: [0x6a4aa0, 0x8460ba, 0xa684d4], bark: 0x4c5a5c, bloom: 0xb8fff4, fruit: { shape: 'star', c: 0x6ff4e0, c2: 0xe8fff8, r: 0.13, n: 15, glow: 0.45 } } },
    // Selene
    { id: 'pocket_apricot', world: 'selene', name: 'Pocket Apricot', fruit: ['pocketapricot', 'Pocket Apricots', '🍑'], ...early, sapling: 500, n: 6, sell: 27, line: 'Bred to fit the pocket of a pressure suit. Nobody has thought of a better reason.',
      look: { crown: 'round', tall: 0.78, wide: 0.6, leaf: [0x6fb09a, 0x8ac8b0, 0xaee0ca], bark: 0xb4aca8, bloom: 0xffffff, fruit: { shape: 'plum', c: 0xff8a2c, c2: 0xffb868, r: 0.105, n: 14 } } },
    { id: 'comet_cherry', world: 'selene', name: 'Comet Cherry', fruit: ['cometcherry', 'Comet Cherries', '🍒'], ...steady, sapling: 1050, n: 10, sell: 29, line: 'Always two on a stalk. In low gravity they fall slowly enough to catch both.',
      look: { crown: 'pads', tall: 0.98, wide: 0.8, leaf: [0xc8a8cc, 0xdcc0de, 0xf0dcf0], bark: 0x7c7480, bloom: 0xff9ac4, fruit: { shape: 'pair', icon: 'comet', c: 0xd81c40, c2: 0x6a5a60, r: 0.1, n: 14 } } },
    { id: 'eclipse_orange', world: 'selene', name: 'Eclipse Orange', fruit: ['eclipseorange', 'Eclipse Oranges', '🍊'], ...rare, sapling: 2400, n: 2, sell: 295, line: 'Dark for thirteen days. On the fourteenth, everybody comes out to look.',
      look: { crown: 'spiral', tall: 0.72, wide: 0.86, leaf: [0x2c3a78, 0x3c4e94, 0x5a70b8], bark: 0xd4ccc8, bloom: 0xe0e8ff, fruit: { shape: 'plum', icon: 'orange', c: 0xffb02a, c2: 0xffe08a, r: 0.13, n: 13, glow: 0.2 } } },
  ];
  // The fruits as goods, in the form of GOODS in overworld.js. n, days: what one tree gives, and how often · fruit: what its tree is for
  // onePrice: sells for the same on every world, or hauling it would beat flying · afterPick: orders ask for it only once the player has picked one.
  const GOODS = Object.fromEntries(TREES.map(({ name, world, use, sell, n, every, fruit: [id, plural, em] }) => [id, { name, plural, em, sell, n, days: every, home: world, fruit: use, onePrice: true, afterPick: true }]));
  return {
    TREES, GOODS, size: 2,                                     // stands on so many beds each way, its trunk in the middle
    most: 24,                                           // trees at one home, whatever beds are left: more would beat flying
    away: 0.5,                                          // how much of a night it grows in, off its own world
    move: 0.2,                                          // of the sapling's price, to set a grown tree elsewhere; it goes back to days - every
    wood: { grown: 12, young: 2 },                      // from a tree that is felled
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ORCHARD;
