// wilds.js: the kinds of wild land that lie beyond a world's made areas. Data only; game/land_wilds.js lays an area out from a row and a seed,
// out of the pieces of game/land_pieces.js.
//   first, last    the two halves of its name
//   trees, thick   what grows all over it, and how thick, 0..1 · groves: [how many, how thick, pieces]: patches where it stands closer
//   rocks          how thick boulders lie · low, lush: what only covers the ground, and how thick
//   water          'stream', 'lake', 'either' or none · hill: how often a corner of it lies on the upper level, 0..1
//   stands         [piece, how many at most, ...]: things by the wayside
//   way            what its ways are made of
//   on             the world this kind belongs to; a world with none of its own has those that say nothing. edge, rock: what else grows past its edges in
//                  place of oak and pine, and what lies about in place of boulders; saplings: what a seedling set there becomes, one of three
const WILDS = {
  birch:  { first: ['Silver', 'Whisper', 'Lantern', 'Morning'], last: ['Grove', 'Birches', 'Copse'], trees: ['birch', 'birch', 'bush', 'birch'], thick: 0.035, groves: [3, 0.16, ['birch', 'birch', 'bush']], rocks: 0.006, low: ['wild', 'wild', 'sedge', 'fern'], lush: 0.13, water: 'stream', hill: 0.2, stands: ['bench', 1, 'stump', 2], way: 'dirt' },
  pine:   { first: ['Tall', 'Quiet', 'Resin', 'Owl'], last: ['Pines', 'Wood', 'Ridge'], trees: ['pine', 'pine', 'oak'], thick: 0.05, groves: [4, 0.2, ['pine', 'pine', 'pine', 'fern']], rocks: 0.014, low: ['fern', 'fern', 'sedge'], lush: 0.12, water: 'either', hill: 0.8, stands: ['stump', 3], way: 'dirt' },
  oak:    { first: ['Acorn', 'Badger', 'Green', 'Old'], last: ['Hollow', 'Oaks', 'Shade'], trees: ['oak', 'oak', 'bush'], thick: 0.045, groves: [3, 0.19, ['oak', 'oak', 'birch', 'bush']], rocks: 0.01, low: ['fern', 'wild', 'sedge'], lush: 0.12, water: 'stream', hill: 0.4, stands: ['bench', 1, 'stump', 1], way: 'dirt' },
  heath:  { first: ['Windy', 'Lark', 'Pebble', 'Hare'], last: ['Heath', 'Downs', 'Stones'], trees: ['bush', 'bush', 'birch'], thick: 0.024, groves: [2, 0.24, ['boulder', 'boulder', 'bush']], rocks: 0.036, low: ['sedge', 'sedge', 'wild'], lush: 0.2, water: null, hill: 0.9, stands: ['glyph', 1, 'camp', 1], way: 'dirt' },
  lake:   { first: ['Heron', 'Mirror', 'Reed', 'Otter'], last: ['Water', 'Mere', 'Lake'], trees: ['birch', 'oak', 'bush'], thick: 0.03, groves: [2, 0.17, ['birch', 'bush', 'oak']], rocks: 0.01, low: ['sedge', 'wild', 'sedge'], lush: 0.15, water: 'lake', hill: 0.2, stands: ['bench', 2], way: 'dirt' },
  garden: { first: ['Lost', 'Warden', 'Ivy', 'Bramble'], last: ['Garden', 'Orchard', 'Steps'], trees: ['bush', 'oak', 'birch'], thick: 0.036, groves: [3, 0.16, ['bush', 'bush', 'oak']], rocks: 0.018, low: ['wild', 'wild', 'fern'], lush: 0.18, water: 'lake', hill: 0.4, stands: ['glyph', 1, 'bench', 1, 'stump', 1], way: 'stone' },
};
if (typeof module !== 'undefined' && module.exports) module.exports = WILDS;
