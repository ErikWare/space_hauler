// caves.js — what is found under the ground and in old walls, as data only: the kinds of place, the doors to them, and what the
// stones and records there say. overworld.js walks in them; land_caves.js digs them.
//
//   KINDS[kind]   name; enter: what is said on coming in; size: tiles; plug: what stops up a long corridor; fill: [[node, how often], ...] in its rooms;
//                 chests: how many, in the rooms farthest in; shrine: 1 has records; core: 1 the power core lies here while it is looked for
//                 tint, wallCol, dark: [the dark, how far the hero sees]; tex: its pictures, where it has its own
//                 below: the levels under it, from the first one down: whatever is different there. One goes down only if one wants to
//                 land: how it looks on open land: walls (land_rig.js) 'stone' or 'plates', none is rock; earth: its ground, none is the world's
//                 cave; paved: 1 the floor is laid with slabs; light, find, pit: pieces of land_pieces.js for its lamps; grows: what grows there, how thick
//   DOORS         the ways in, on every world: { id, ikind, art, name, sealed }. Their ids are in every save
//   LORE          [text, ...] by world: what the STONES glyph stones say, one after the other in the order they are read
//   RECORDS       [text, ...] by kind of place: what its records say, one more at each visit
const CAVES = {
  KINDS: {
    cave: {
      name: 'Cave', enter: 'Dark in here. Follow the lanterns; mine through the seams.', size: [34, 24], wallCol: 'rgba(22,15,10,0.8)', tint: [12, 8, 16, 0.42], plug: 'ore', fill: [['ore', 0.11], ['crystal', 0.06]], shrine: true, chests: 3,
      below: [
        { name: 'Cave, second level', enter: 'Warmer down here, and more of everything in the walls.', size: [28, 20], fill: [['ore', 0.13], ['crystal', 0.09]], shrine: false, chests: 1 },
        { name: 'Cave, the bottom', enter: 'This is as deep as it goes. The walls shine.', size: [24, 18], plug: 'crystal', fill: [['ore', 0.08], ['crystal', 0.18]], shrine: true, chests: 2 },
      ],
      land: { light: 'torch', grows: [['glowcap'], 0.1] },
    },
    wreck: { name: 'Downed Freighter', enter: 'Emergency lights only. Clear the debris and search the holds.', size: [30, 22], tex: { floor: 'freighter_deck', wall: 'freighter_wall', top: 'freighter_wall_top' }, dark: ['rgba(8,14,26,0.72)', 120], tint: [8, 14, 26, 0.12], plug: 'rubble', fill: [['rubble', 0.1]], shrine: false, chests: 2, core: 1, land: { light: 'deck_light', walls: 'plates', earth: 'freighter', paved: 1 } },
    ruin: { name: 'Old Hall', enter: 'Dust and old records. Mind the rubble.', size: [28, 20], wallCol: 'rgba(58,30,22,0.8)', tint: [20, 10, 6, 0.4], plug: 'rubble', fill: [['rubble', 0.09]], shrine: true, chests: 2, land: { light: 'torch', walls: 'stone', paved: 1 } },
    vault: { name: 'Warden Vault', tint: [6, 6, 18, 0.45] },
  },
  DOORS: [{ id: 'cave1', ikind: 'cave', art: 'cave_mouth', name: 'Cave' }, { id: 'wreck1', ikind: 'wreck', art: 'hatch', name: 'Downed Freighter' }, { id: 'ruin1', ikind: 'ruin', art: 'door', name: 'Old Hall' }, { id: 'cave2', ikind: 'vault', art: 'cave_mouth', name: 'Warden Vault', sealed: true }],
  // Every world scatters STONES glyph stones. Reading one reveals the next entry of that world's pack in order, so the story
  // assembles the same way for everyone; the journal's Lore tab keeps what you have found. All six packs are facets of one
  // buried history: the Wardens, the Hollow, and the seeding.
  STONES: 8,
  LORE: {
    mira: ['Strange symbols under the moss: a sun, a furrow, and a hand that is not a hand. Whoever carved this farmed here first.',
      'A row of pictograms shows seed-shapes falling from the sky onto six worlds. Mira is drawn largest, at the centre.',
      'The carving names them — as near as the pattern can be read — the WARDENS. Every glyph of theirs is a circle with a gap.',
      'A second hand appears in the carvings: long, many-jointed, closing around a star. The stone is scorched where it was cut.',
      'Vault doors, sealed with the gapped circle. The Wardens hid seed here against something they called THE HOLLOW.',
      'A battle across the sky, scratched fast and deep: the Wardens\' rings against the closing hand. Half the stone is missing.',
      'Tally marks by the thousand, then a single glyph: "we go under." The vaults were meant to open when the sky was clear.',
      'The last stone is new — colony-era steel bolted to the old slab. It reads: "Beacon relit. Core recovered. They are not all gone."'],
    cinder: ['Basalt polished to glass and cut with a circle-and-gap. The same mark as the old stones in the belt.',
      'Furnaces the size of towns, drawn in silhouette. Cinder was the Wardens\' forge; the lava was harnessed, not feared.',
      'Weapon shapes: long rings, spinning. Beside each, a tally of how many the Hollow took before it fell.',
      'A map of vents and a warning glyph repeated eleven times. Something was buried in the deep magma to keep it hot.',
      'The many-jointed hand again, here pressed INTO the stone as if it touched the slab while it cooled.',
      'Forge-marks stop mid-line. The Wardens left in a hurry; the last kiln still holds its charge.',
      'A shrine to the "ones who stayed" — figures walking into the lava on purpose, rings held high.',
      'Colony steel, new: "Cinder core signature matches the Warden rings. Do not let the furnaces go cold."'],
    sorn: ['Windworn sandstone, but the circle-and-gap still cuts deep. The desert was not always a desert.',
      'A fleet drawn nose-down in the dunes: the Wardens buried their ships here, sails folded, waiting.',
      'Water-glyphs everywhere. The oasis is marked as a valve, not a spring. Someone is still turning it.',
      'The closing hand arrives from the east across three panels; on the fourth the panels are blank sand.',
      'A single figure with a ring, alone, walking toward the hand. The tally beneath reads one.',
      'Salvage-pictograms: the townsfolk\'s ancestors pulling metal from the sand. They found the ships first.',
      'A warning under the valve glyph: "Do not wake the fleet before the beacon." The beacon glyph matches the freighter core.',
      'Colony steel: "Fleet hulls intact under the north dunes. Whatever the Wardens were holding back, they meant to come back for it."'],
    dusk: ['Frost-split stone, the gap-circle glowing faintly violet. The motes rise thicker here at night.',
      'The long night, drawn as a hand covering a sun. The Wardens named this world their watch-post against it.',
      'Lanterns in rows across the ice — hundreds — and figures tending them. The light held the Hollow at the shore.',
      'The motes are named: "the ash of rings." Every violet spark is a Warden weapon spent.',
      'A frozen lake glyph with something beneath it, coiled. The warning ring around it is cut three fingers deep.',
      'The lantern lines break. One panel of pure scratches, then silence. The night here has never fully lifted.',
      'A promise-glyph: "when six cores burn, the dawn." The six worlds again, each with a ring at its heart.',
      'Colony steel: "Motes intensify near the lake. Do not fish it. Do not light it. Recommend the farms stay small." They did not.'],
    vesper: ['Crystal grown OVER a carving, not around it. The stone underneath still glows through: circle, gap.',
      'The crystals hum in the rain. The Wardens grew them on purpose — the whole jungle is an antenna.',
      'A message-glyph repeated in every crystal seam: "listen." The panel beside shows the closing hand — deaf, blind, hungry.',
      'The Hollow could not hear the crystal song and so could not find the Wardens who hid in it. Vesper was the last safe world.',
      'Grape-vines and glow-fruit grown in ring shapes: they fed the listeners. Your farm is on their old beds.',
      'A crystal shattered and re-grown around a spear of black metal. Something got in once.',
      'The song has a receiver: a moon glyph — Selene — drawn as an ear turned to the six worlds.',
      'Colony steel: "Crystal resonance spikes when a freighter core is powered nearby. The network is still listening."'],
    selene: ['Regolith fused to glass in a perfect gap-circle. No wind here to wear it; the cut is as sharp as the day it was made.',
      'The moon drawn as an eye above the six worlds. The Wardens watched from here. The base is built on their footings.',
      'Star charts scored into rock: a dark region growing year by year toward the six. Dated by pin-holes; the last is recent.',
      'The Hollow, at last, described: not a fleet. A tide. "It eats warmth and leaves the shape."',
      'A ring-weapon pictogram with a core at its heart. The cores are not power supplies. They are the rings, resting.',
      'The Wardens\' retreat into the deep: seed, cores, lanterns, listeners, forge — one world for each piece of the plan.',
      'An empty panel with six sockets, one still faintly warm. Whatever completes this was never finished.',
      'Colony steel, welded here last: "Six cores. Six worlds. One socket warm. Recommend we find the other five before the tide turns." — signed by a name you have not met yet.'],
  },
  RECORDS: { cave: ['Tool marks older than the town. Someone dug here for the glow-stones.', 'A tally scratched into the wall: thirty days, then nothing.', 'The deeper seams are richer. Bring a lantern next time — or trust these.'], ruin: ['The hall ledger: harvests, taxes, a mayor\'s seal. The town was bigger once.', 'A survey map of the old farms — the ones the town now sells as deeds.', 'Last entry: "The freighter is down past the ridge. Sending a party for the core." No one came back for it.'] },
};
if (typeof module !== 'undefined' && module.exports) module.exports = CAVES;
