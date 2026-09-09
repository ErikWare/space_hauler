/*=== HARNESS:AUTHORED MAP ====================================================*/
// Hand-placed regions, stamped over the generated world.
//
// WHY: procedural generation can fill a map but it cannot make a PLACE. Uniform
// scatter reads as uniform scatter no matter how well it is tuned — the town
// looked like a diagram until houses were told to front the street, and the
// 57-tile walk to town is still empty because nothing authors it. This layer is
// the escape hatch: a few tiles that a person chose, laid over the generator.
//
// FORMAT — one entry per region:
//   { name, at, ox, oy, rows }
//     at   symbolic anchor, resolved at generation time (see ANCHORS in
//          planet_surface genWorld). Never a raw coordinate: the layout moves
//          with the world seed, so anchors must too.
//     ox/oy  offset of the grid's TOP-LEFT from that anchor, in tiles.
//     rows   array of equal-length strings, one char per tile, +x right, +y down.
//
// Editing rules:
//   * A SPACE means "leave whatever the generator made". Use it for roads and
//     anything you do not want to fight — most of a region should be spaces.
//   * Everything else clears the tile first, so authored intent always wins.
//   * Regions may overlap the wilderness freely; they must NOT overwrite the
//     road network (leave those tiles blank) or the beds inside the farm rect.

const AUTHORED_GLYPHS = {
  ' ': null,                                    // untouched — generator keeps it
  '.': { clear: true },                         // swept bare ground
  '_': { clear: true, tile: 'grass' },
  '#': { clear: true, tile: 'road' },
  't': { clear: true, node: 'tree' },
  'r': { clear: true, node: 'rock' },
  'b': { clear: true, node: 'berry' },
  'f': { clear: true, deco: 'flower_white' },
  'p': { clear: true, deco: 'flower_pink' },
  'h': { clear: true, deco: 'bush_round' },
  'g': { clear: true, deco: 'grass_tuft_a' },
  // wayside set pieces (pipeline.py `wayside`)
  'S': { clear: true, prop: 'signpost', pset: 'way' },
  'W': { clear: true, prop: 'well',     pset: 'way' },
  '|': { clear: true, prop: 'fence_a',  pset: 'way' },
  '/': { clear: true, prop: 'fence_b',  pset: 'way' },
  'X': { clear: true, prop: 'wreck',    pset: 'way' },
  'B': { clear: true, prop: 'bench',    pset: 'way' },
  // farmyard set pieces (pipeline.py `scatter`)
  'C': { clear: true, prop: 'crate_stack', pset: 'scat' },
  'H': { clear: true, prop: 'hay_bale',    pset: 'scat' },
  'U': { clear: true, prop: 'trough',      pset: 'scat' },
  'K': { clear: true, prop: 'scarecrow',   pset: 'scat' },
  'Y': { clear: true, prop: 'sunflowers',  pset: 'scat' },
};

const AUTHORED_MAPS = {
  mira: [
    // The junction where the lane up from the spaceport meets the road east to
    // town. Anchor is the corner tile itself; the road rows/cols stay blank so
    // the generated network shows through, and everything sits on the verge.
    {
      name: 'crossroads', at: 'roadJunction', ox: -3, oy: -2,
      rows: [
        '  t   g ',
        ' hB S . ',
        '        ',
        '        ',
        ' X   h  ',
        '  g  t  ',
        '     f  ',
      ],
    },
    // The homestead. Beds stay clear for tilling (no glyphs inside the plot
    // rows); the dressing rings them so the plot reads as a working farmyard
    // instead of a lawn you happen to be allowed to hoe.
    {
      name: 'homestead', at: 'farmSW', ox: 0, oy: -5,
      rows: [
        '.K......Y...',
        '............',
        '..H.........',
        '.HH......U..',
        '............',
        '||||||||||..',
        '............',
        '..C..C......',
      ],
    },
    // The approach to the town gate — the first thing you see arriving on foot.
    {
      name: 'town_gate', at: 'townGate', ox: -6, oy: -3,
      rows: [
        ' t  ff    ',
        ' |     W  ',
        ' .        ',
        '          ',
        ' .        ',
        ' |   B    ',
        ' t  hh    ',
      ],
    },
  ],
};

// Stamp every authored region for `pKey` onto the generated arrays.
// ctx supplies the world buffers and the generator's own helpers so authored
// tiles go through exactly the same paths procedural ones do.
function stampAuthoredMaps(pKey, anchors, ctx) {
  const list = AUTHORED_MAPS[pKey];
  if (!list) return 0;
  const { ok, I, tiles, T_GRASS, T_ROAD, addNode, clearNodeAt, props, deco, hash2 } = ctx;
  let stamped = 0;
  for (const region of list) {
    const anchor = anchors[region.at];
    if (!anchor) continue;
    const bx = anchor[0] + (region.ox || 0), by = anchor[1] + (region.oy || 0);
    for (let ry = 0; ry < region.rows.length; ry++) {
      const row = region.rows[ry];
      for (let rx = 0; rx < row.length; rx++) {
        const rule = AUTHORED_GLYPHS[row[rx]];
        if (!rule) continue;
        const x = bx + rx, y = by + ry;
        if (!ok(x, y)) continue;
        // Never pave over or bury the road network — it is what connects the
        // world — and never strand a bench or a fence out in the water.
        const here = tiles[I(x, y)];
        if (here === T_ROAD && !rule.prop) continue;
        if (here === ctx.T_WATER && rule.tile !== 'grass') continue;
        if (rule.clear) {
          clearNodeAt(x, y);
          for (let i = deco.length - 1; i >= 0; i--)
            if (deco[i].x === x && deco[i].y === y) deco.splice(i, 1);
          for (let i = props.length - 1; i >= 0; i--)
            if (props[i].x === x && props[i].y === y) props.splice(i, 1);
        }
        if (rule.tile === 'grass') tiles[I(x, y)] = T_GRASS;
        else if (rule.tile === 'road') tiles[I(x, y)] = T_ROAD;
        if (rule.node) addNode(x, y, rule.node);
        if (rule.deco) {
          deco.push({
            x, y, key: rule.deco,
            ox: (hash2(x * 3 + 1, y * 5 + 2) - 0.5) * 0.30,
            oy: (hash2(x * 7 + 3, y * 3 + 1) - 0.5) * 0.22,
            s: 0.9 + hash2(x * 11 + 7, y * 13 + 5) * 0.25,
            fullTile: false,
            flip: hash2(x, y) > 0.5,
          });
        }
        if (rule.prop) {
          props.push({ x, y, art: rule.prop, pset: rule.pset || 'scat',
                       e: '📦', big: false, phase: hash2(x, y) * 6 });
        }
        stamped++;
      }
    }
  }
  return stamped;
}

if (typeof globalThis !== 'undefined') {
  globalThis.AUTHORED_MAPS = AUTHORED_MAPS;
  globalThis.stampAuthoredMaps = stampAuthoredMaps;
}
