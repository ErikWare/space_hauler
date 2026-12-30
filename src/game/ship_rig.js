// ship_rig.js — spaceships as real 3D models, built from data in code and drawn live for the 2D scene.
//
// A ship is plain data (ShipRig.SHIPS): a family (ShipRig.FAMILIES: materials, engine flames) and a list of
// parts: hull, plate, lathe, tube, dome, studs, engine, gun. build() turns it into one hard-surface mesh with bevelled
// edges. Panel seams, rivets and stitches are drawn by the shader at a width that suits the size on screen.
// Occlusion is baked at build time; the key light casts a live shadow, so it stays put while the ship turns.
//
// Load it after char_rig.js: it uses CharRig.clay (vectors) and CharRig.renderer(), so the page has one WebGL context.
//
//   if (ShipRig.available()) {                       // false: no DOM, no WebGL2, context lost
//     const s = ShipRig.create('vulture', { width: 80 });   // width = what ART.draw() got for the old sprite:
//                                                           // same pivot, same hull size, same place
//     s.heading = a;                                 // screen angle, y down; banking follows from its change
//     s.thrust = 1; s.boost = 0; s.damage = 0.4;     // 0..1, read every frame
//     s.fire('laser');                               // laser, cannon, missile: flash, light on the hull, recoil
//     s.hit(angle);                                  // shield flash; angle = where it came from on screen, optional
//     s.advance(dt);
//     ShipRig.render([s, ...], zoom * dpr);          // once per frame: every visible ship
//     s.draw(ctx, x, y);                             // then in y-sort order; false = draw the sprite
//   }
//   ShipRig.release();                               // when flight ends: gives the shared canvas back as it was
//
// Units: a model is written in the frame of its old picture. x = 0, z = 0 is the picture's middle (the pivot), 1 = half
// its width, x forward (nose), y up to the viewer, z starboard (screen down at heading 0). Numbers read off the picture.
// Camera: straight down, with height sheared up the screen by SHEAR (see there). create(id, {pitch}) with a pitch below
// 90 degrees gives the turning showroom view; persp adds a little perspective.
// s.bank and s.nose may be set by hand when auto is false. s.points('gun') gives muzzle offsets in px, for shots.
// ShipRig.prepare(id) builds at once; prepareStep([ids], ms) a few ms at a time, until it returns 0.
const ShipRig = (() => {
  'use strict';
  const { sin, cos, abs, min, max, sqrt, hypot, PI, exp, floor, ceil, round, pow } = Math, TAU = PI * 2, RAD = PI / 180;
  const { clamp, lerp, ss, add, sub, mul, dot, cross, norm, len } = CharRig.clay;
  const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; }, rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

  // The flight camera looks straight down, but a point y above the deck is drawn SHEAR * y further up the screen.
  // Unlike a tilted camera this keeps every length in the flight plane: a ship is as long flying up as flying
  // right, so pictures, pivots and hit areas stay as they were, and still one flank and the turrets show.
  const SHEAR = 0.32;
  const KEY = norm([-0.5, 0.66, 0.62]);                              // view space (x right, y up, z to the viewer): upper left, as for the characters

  // ── materials ───────────────────────────────────────────────────────────
  const KIND = { paint: 0, metal: 1, glass: 2, glow: 3, jet: 4, cloth: 5, rust: 6, gem: 7, hole: 8 };
  // A material is [colour, kind, gloss, wear, tone jitter between panels].
  // jet: flame colours [core, outer] when idling and under thrust.
  const FAMILIES = {
    hauler: { name: 'Independent', mats: { hull: [0x52aaa0, 'paint', 0.34, 0.7, 0.09], cream: [0xe6d8b4, 'paint', 0.3, 0.7, 0.05], orange: [0xcf6535, 'paint', 0.34, 0.7, 0.09], belly: [0x86523c, 'paint', 0.3, 0.8, 0.1], pink: [0xb0746c, 'paint', 0.4, 0.4, 0.05], trim: [0xcd9448, 'metal', 0.55, 0.4, 0.04], steel: [0xa8a6ab, 'metal', 0.6, 0.4, 0.05], dark: [0x5a4448, 'metal', 0.4, 0.5, 0.05], port: [0x3a4650, 'glass', 0.8, 0], glass: [0xff8a22, 'glass', 0.9, 0], hole: [0x2a1416, 'hole', 0.1, 0], pOrange: [0xe0703c, 'cloth', 0.1, 0.5], pBlue: [0x3f5f94, 'cloth', 0.1, 0.5], pLilac: [0x8f8bb0, 'cloth', 0.1, 0.5], pPink: [0xa8616c, 'cloth', 0.1, 0.5], lamp: [0xffb648, 'glow', 0.4, 0] },
      jet: { idle: [0xe4fbff, 0x2a8cff], hot: [0xfff2b4, 0xff7a18] }, bell: 'dark', beam: 0x58d8ff },
    krag: { name: 'Krag', mats: { hull: [0xb95240, 'paint', 0.34, 0.85, 0.12], hull2: [0x95382d, 'paint', 0.36, 0.9, 0.12], belly: [0x6b3a35, 'paint', 0.3, 0.9, 0.16], bronze: [0xb27c52, 'metal', 0.45, 0.7, 0.06], trim: [0xe0a548, 'metal', 0.62, 0.3, 0.04], steel: [0x9b98a0, 'metal', 0.56, 0.5, 0.05], dark: [0x4c3a3e, 'metal', 0.45, 0.6, 0.05], hole: [0x150e12, 'hole', 0.1, 0], lamp: [0xffb440, 'glow', 0.4, 0], tooth: [0xe6dfd2, 'paint', 0.6, 0.2, 0.04], cage: [0xe04a18, 'glow', 0.3, 0] },
      jet: { idle: [0xbfe6ff, 0x2458d8], hot: [0xfff0a8, 0xff7612] }, bell: 'steel', beam: 0x55d4ff },
    vex: { name: 'Vex', mats: { hull: [0x3f4e68, 'paint', 0.62, 0.35, 0.1], hull2: [0x2e3a55, 'paint', 0.6, 0.35, 0.1], belly: [0x252e42, 'paint', 0.5, 0.4, 0.1], black: [0x343741, 'paint', 0.66, 0.3, 0.12], trim: [0xb79c6a, 'metal', 0.62, 0.35, 0.04], silver: [0xbfc4ce, 'metal', 0.74, 0.2, 0.03], steel: [0x8f9ab0, 'metal', 0.7, 0.35, 0.05], dark: [0x232a3a, 'metal', 0.5, 0.4, 0.05], red: [0xff3548, 'glow', 0.4, 0], white: [0xf2f6ff, 'glow', 0.4, 0], hole: [0x0e1118, 'hole', 0.1, 0], glass: [0x2c4064, 'glass', 0.9, 0] },
      jet: { idle: [0xffb0a8, 0xff2c3c], hot: [0xfffbe6, 0xff9a4a] }, bell: 'steel', beam: 0x4fa0ff },
    nox: { name: 'Nox', mats: { hull: [0x4042a0, 'paint', 0.55, 0.25, 0.1], hull2: [0x4862bc, 'paint', 0.6, 0.25, 0.1], belly: [0x2c2f70, 'paint', 0.5, 0.3, 0.1], violet: [0x7a4fc0, 'paint', 0.6, 0.2, 0.12], trim: [0xcf8a48, 'metal', 0.6, 0.35, 0.05], gem: [0x7c50cc, 'gem', 0.9, 0, 0.3], blue: [0x3f74cc, 'gem', 0.85, 0, 0.25], teal: [0x2ce0c0, 'gem', 1, 0, 0.1], cyan: [0x4aeaff, 'glow', 0.5, 0], cyan2: [0x25d8e0, 'gem', 1, 0, 0.18], dark: [0x2a2a52, 'metal', 0.45, 0.4, 0.05], steel: [0x5a5f9a, 'metal', 0.6, 0.3, 0.05], hole: [0x100c24, 'hole', 0.1, 0], deck: [0x5b48c4, 'gem', 0.4, 0] },
      jet: { idle: [0xffd8ff, 0xa040ff], hot: [0xffe4ff, 0xb43cff] }, bell: 'dark', beam: 0x58e0ff },
    pirate: { name: 'Pirate', mats: { hull: [0x8a5038, 'rust', 0.4, 1, 0.12], belly: [0x6a3c2c, 'rust', 0.3, 1, 0.1], crimson: [0x8f1f38, 'rust', 0.34, 0.6, 0.06], plate: [0x968a90, 'rust', 0.45, 0.5, 0.06], steel: [0x686c6e, 'rust', 0.72, 0.8, 0.06], dark: [0x3a3c42, 'metal', 0.5, 0.6, 0.05], trim: [0xa05a38, 'metal', 0.5, 0.7, 0.05], glass: [0xb8c02a, 'glass', 0.7, 0], hole: [0x17100f, 'hole', 0.1, 0] },
      jet: { idle: [0xffe25a, 0xd85a1c], hot: [0xfff08a, 0xff6a14] }, bell: 'steel', beam: 0xff7a4a },
  };

  // ── ships ───────────────────────────────────────────────────────────────
  // Parts are [type, options]. Shared options: at [x, y, z]; rot [roll, yaw, pitch] in degrees; sym: also on the other
  // side; on: [x, q, lift] sits on the hull (q: 0 top middle, 1 keel); fine: only in the close-up mesh.
  //   hull    secs [[x, half width, top, bottom, middle y], ...] from tail to nose; round: squareness (2 ellipse, 4 box) or
  //           prof [[z, y], ...] half outline from top to keel; rows: panel edges in q; cols: panel edges in x;
  //           paint: one word per row, one letter per column (port: the other side); key: letter to material;
  //           rivet: 1; bands: raised strips and patches { m, x: [from, to], q: [from, to], h, slant, side }
  //   plate   flat outline [[x, z], ...] or a shape { rect | disc | gear }, y [bottom, top], b bevel, slope,
  //           frame [width, material] with a sunk middle, taper [z0, z1, factor], rivets [spacing, radius, material]
  //   lathe   prof [[along, radius, material], ...] turned round axis x (default), y or z; seg, sq [y, z], flat facets, flute
  //   tube    pts, r (or [from, to]), closed    dome  r [x, y, z], ribs, rim
  //   studs   bolts on the hull: r, pts [[x, q], ...]
  //   engine  at = middle of the nozzle, r, len; adds a flame    gun  kind twin | cannon | turret | tool | lance; adds muzzles
  const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const SHIPS = {
    vulture: { name: 'Vulture', family: 'hauler', aspect: 217 / 378, parts: [
      ['hull', { m: 'hull', round: 3.1, secs: [[-0.45, 0.08, 0.085, 0.09, 0], [-0.36, 0.105, 0.12, 0.13], [-0.12, 0.158, 0.155, 0.17], [0.2, 0.195, 0.165, 0.18], [0.45, 0.19, 0.15, 0.17], [0.6, 0.165, 0.125, 0.14], [0.69, 0.128, 0.1, 0.105]],
        cols: [-0.45, -0.1, 0.075, 0.185, 0.285, 0.52, 0.69], rows: [0, 0.2, 0.36, 0.56, 0.76, 1], key: { t: 'hull', c: 'cream', o: 'orange', b: 'belly', p: 'pink' },
        paint: 'tttctt tttctt oototo bboboo bbbbbb', port: 'tttctt tttott tcttto btbbto bbbbbb',
        bands: [{ m: 'orange', x: [0.27, 0.69], q: [0.34, 0.56], h: 0.014 }, { m: 'pLilac', x: [0.3, 0.37], q: [0.14, 0.25], h: 0.006, side: 1 }, { m: 'pPink', x: [0.5, 0.58], q: [0.17, 0.3], h: 0.006, side: 1 }, { m: 'pBlue', x: [0.05, 0.14], q: [0.32, 0.46], h: 0.006, side: -1 }, { m: 'pOrange', x: [0.52, 0.6], q: [0.3, 0.44], h: 0.006, side: -1 }] }],
      ['lathe', { at: [0, 0, 0], sq: [0.82, 1], prof: [[0.672, 0.1], [0.672, 0.142, 'trim'], [0.7, 0.146, 'trim'], [0.722, 0.13, 'trim'], [0.722, 0.05, 'dark'], [0.722, 0]] }],
      ['plate', { sym: 1, m: 'trim', at: [0, 0.0, 0], y: [-0.035, 0.035], b: 0.01, shape: [[0.715, 0.02], [0.73, 0.062], [0.815, 0.122], [0.925, 0.05], [0.918, 0.016], [0.885, 0.032], [0.82, 0.076], [0.775, 0.045], [0.77, 0.008]] }],
      ['lathe', { m: 'dark', axis: 'y', at: [0.745, 0, 0], prof: [[-0.05, 0], [-0.05, 0.028], [0.05, 0.028], [0.055, 0]] }],
      ['dome', { m: 'glass', at: [0.455, 0.125, -0.012], r: [0.15, 0.125, 0.128], ribs: 2, rim: 'trim' }],
      ['plate', { m: 'orange', at: [0, 0.15, 0.0], y: [-0.03, 0.028], b: 0.012, shape: box(-0.11, 0.07, -0.035, 0.115), rivets: [0.05, 0.006, 'trim'] }],
      ['lathe', { m: 'steel', axis: 'y', at: [-0.063, 0.172, 0.055], prof: [[0, 0.032, 'trim'], [0.014, 0.03, 'trim'], [0.014, 0.021, 'port'], [0.018, 0]] }], ['lathe', { m: 'steel', axis: 'y', at: [0.023, 0.172, 0.055], prof: [[0, 0.032, 'trim'], [0.014, 0.03, 'trim'], [0.014, 0.021, 'port'], [0.018, 0]] }],
      ['lathe', { axis: 'y', at: [-0.2, 0.15, 0.055], prof: [[0, 0.05, 'trim'], [0.028, 0.046, 'trim'], [0.028, 0.032, 'port'], [0.036, 0]] }],
      ['tube', { m: 'trim', r: 0.0135, pts: [[-0.4, 0.1, 0.17], [-0.39, 0.16, 0.115], [-0.32, 0.185, 0.09], [-0.24, 0.185, 0.095], [-0.18, 0.165, 0.12], [-0.17, 0.09, 0.17]] }],
      ['tube', { m: 'trim', fine: 1, r: 0.007, pts: [[0.1, 0.16, -0.1], [0.1, 0.195, -0.1], [0.24, 0.198, -0.1], [0.24, 0.16, -0.1]] }],
      // cream engine to port, teal engine to starboard
      ['lathe', { m: 'cream', at: [0, 0.1, -0.168], sq: [1, 1.02], prof: [[-0.46, 0.07, 'dark'], [-0.43, 0.09, 'pink'], [-0.415, 0.115], [-0.385, 0.13], [-0.2, 0.13], [-0.18, 0.118, 'pink'], [-0.15, 0.115, 'steel'], [-0.14, 0.098, 'trim'], [-0.105, 0.096, 'dark'], [-0.1, 0.07, 'steel'], [-0.07, 0.065, 'pink'], [-0.065, 0.035, 'pink'], [-0.035, 0.032, 'pink'], [-0.03, 0]], bands: [{ m: 'pOrange', x: [-0.375, -0.285], a: [-42, 4], h: 0.007 }] }],
      ['lathe', { m: 'hole', at: [-0.3, 0.165, -0.055], rot: [52, 0, 0], axis: 'y', sq: [1, 0.5], prof: [[-0.04, 0.115, 'trim'], [0.0, 0.112, 'trim'], [0.008, 0.095, 'orange'], [-0.01, 0.08, 'hole'], [-0.02, 0]] }],
      ['lathe', { m: 'hull', at: [0, 0.06, 0.25], prof: [[-0.47, 0.08, 'dark'], [-0.44, 0.095, 'cream'], [-0.425, 0.118, 'cream'], [-0.385, 0.137], [-0.31, 0.145], [-0.235, 0.137, 'cream'], [-0.195, 0.122, 'orange'], [-0.165, 0.118, 'steel'], [-0.155, 0.1, 'orange'], [-0.04, 0.068, 'dark'], [-0.035, 0.035, 'dark'], [-0.03, 0]], bands: [{ m: 'pOrange', x: [-0.355, -0.27], a: [-62, -18], h: 0.007 }, { m: 'pBlue', x: [-0.355, -0.255], a: [18, 56], h: 0.007 }] }],
      ['tube', { sym: 1, m: 'trim', r: 0.017, pts: [[-0.39, 0.08, 0.27], [-0.375, 0.08, 0.33], [-0.3, 0.075, 0.352], [-0.225, 0.08, 0.33], [-0.2, 0.08, 0.27]] }],
      ['plate', { m: 'belly', sym: 1, y: [-0.02, 0.05], b: 0.01, shape: [[-0.34, 0.1], [-0.05, 0.1], [-0.12, 0.2], [-0.3, 0.2]] }],
      ['gun', { kind: 'tool', at: [0.03, 0.11, -0.215], sym: 1 }],
      ['lathe', { m: 'trim', at: [0, 0.03, 0.2], prof: [[-0.02, 0], [-0.02, 0.02], [0.02, 0.02], [0.022, 0.011], [0.105, 0.011], [0.105, 0.018], [0.13, 0.017], [0.132, 0]] }],
      ['lathe', { on: [0.44, 0.44, 0.012], axis: 'y', prof: [[0, 0.045, 'trim'], [0.022, 0.04, 'trim'], [0.022, 0.026, 'port'], [0.028, 0]], sym: 1 }], ['lathe', { on: [0.58, 0.42, 0.012], axis: 'y', prof: [[0, 0.038, 'trim'], [0.02, 0.034, 'trim'], [0.02, 0.022, 'port'], [0.026, 0]], sym: 1 }],
      ['plate', { on: [0.3, 0.43, 0.012], sym: 1, m: 'trim', y: [0, 0.03], b: 0.008, shape: box(-0.02, 0.025, -0.045, 0.02), rivets: [0.04, 0.005, 'steel'] }],
      ['plate', { on: [0.665, 0.42, 0.012], sym: 1, m: 'trim', y: [0, 0.022], b: 0.008, shape: box(-0.022, 0.022, -0.045, 0.045) }],
      ['engine', { at: [-0.5, 0.1, -0.168], r: 0.072, len: 0.06 }], ['engine', { at: [-0.505, 0.0, 0.0], r: 0.075, len: 0.09 }], ['engine', { at: [-0.505, 0.06, 0.25], r: 0.078, len: 0.05 }],
    ] },

    krag_ironclad: { name: 'Krag Ironclad', family: 'krag', aspect: 193 / 342, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.74, 1], [1, 0.5], [0.97, -0.05], [0.6, -0.9], [0, -1]], lin: 1, rivet: 1, secs: [[-0.36, 0.2, 0.13, 0.17], [-0.05, 0.215, 0.13, 0.2], [0.25, 0.215, 0.115, 0.2], [0.4, 0.185, 0.1, 0.18], [0.55, 0.165, 0.09, 0.15], [0.62, 0.155, 0.085, 0.14]],
        cols: [-0.36, -0.2, -0.05, 0.1, 0.25, 0.4, 0.55, 0.62], key: { r: 'hull', d: 'hull2', b: 'belly', z: 'bronze' }, paint: 'rrrrrrr ddddddd ddrdrdd bbdbbbb bbbbbbb',
        bands: [{ m: 'bronze', x: [0.535, 0.585], q: [0, 0.78], h: 0.022 }] }],
      ['plate', { m: 'hull', y: [0.09, 0.185], b: 0.014, slope: 0.012, shape: box(-0.35, -0.05, -0.17, 0.17), rivets: [0.07, 0.0075, 'trim'] }],                                   // aft deck house
      ['plate', { m: 'hull2', y: [0.17, 0.215], b: 0.012, slope: 0.01, shape: box(-0.33, -0.09, -0.125, 0.135), rivets: [0.075, 0.006, 'bronze'] }],
      ['plate', { m: 'trim', y: [0.2, 0.24], at: [-0.205, 0, 0.0], b: 0.006, shape: { gear: [14, 0.108, 0.092] } }],
      ['lathe', { m: 'steel', axis: 'y', at: [-0.205, 0, 0], prof: [[0.2, 0.088, 'bronze'], [0.262, 0.082, 'bronze'], [0.268, 0.07], [0.3, 0.069, 'cage'], [0.318, 0.0685], [0.37, 0.066], [0.372, 0.079], [0.4, 0.079], [0.402, 0.056], [0.27, 0.052, 'hole'], [0.27, 0]] }],              // the big funnel
      ['plate', { m: 'hull', y: [0.09, 0.15], b: 0.014, slope: 0.03, shape: [[0.005, -0.12], [0.02, -0.135], [0.2, -0.135], [0.225, -0.11], [0.225, 0.11], [0.2, 0.135], [0.02, 0.135], [0.005, 0.12]], rivets: [0.08, 0.0075, 'trim'] }],   // turret
      ['plate', { m: 'hull2', y: [0.14, 0.185], b: 0.012, slope: 0.012, shape: box(0.03, 0.195, -0.09, 0.09) }],
      ['lathe', { m: 'steel', axis: 'y', at: [0.115, 0, 0], seg: 6, flat: 1, prof: [[0.17, 0.062], [0.21, 0.058], [0.212, 0.042], [0.285, 0.036], [0.295, 0.026], [0.295, 0]] }],
      ['plate', { m: 'bronze', y: [0.075, 0.115], b: 0.01, shape: box(0.4, 0.535, -0.118, 0.118), frame: [0.02, 'bronze', 'hull'], rivets: [0.07, 0.006, 'trim'] }],                    // fore hatch
      ['plate', { m: 'hull', y: [0.07, 0.108], b: 0.012, shape: [[0.27, -0.145], [0.4, -0.13], [0.4, 0.13], [0.27, 0.145]], rivets: [0.08, 0.0075, 'bronze'] }],
      // snout and jaws
      ['hull', { m: 'bronze', prof: [[0, 1], [0.7, 1], [1, 0.45], [1, -0.3], [0.7, -1], [0, -1]], lin: 1, secs: [[0.6, 0.155, 0.08, 0.12], [0.67, 0.165, 0.075, 0.115], [0.69, 0.13, 0.065, 0.1], [0.75, 0.115, 0.05, 0.08]], cols: [0.6, 0.67, 0.69, 0.75] }],
      ['plate', { m: 'hull', y: [0.05, 0.092], b: 0.01, shape: [[0.65, -0.07], [0.725, -0.06], [0.725, 0.06], [0.65, 0.07]] }],
      ['plate', { m: 'bronze', sym: 1, y: [-0.045, 0.035], b: 0.009, shape: [[0.73, 0.025], [0.775, 0.04], [0.785, 0.058], [0.815, 0.05], [0.825, 0.068], [0.85, 0.058], [0.885, 0.075], [0.878, 0.1], [0.845, 0.102], [0.835, 0.116], [0.8, 0.108], [0.785, 0.126], [0.73, 0.132]] }],
      ['lathe', { m: 'tooth', sym: 1, fine: 1, at: [0.755, 0.0, 0.03], prof: [[0, 0.016], [0.055, 0]], seg: 8 }],
      // aft block, fins, cage lamp
      ['plate', { m: 'hull', y: [-0.1, 0.13], b: 0.018, shape: box(-0.475, -0.35, -0.215, 0.215), rivets: [0.07, 0.0075, 'trim'] }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.02, 0.05], b: 0.012, shape: [[-0.475, 0.19], [-0.32, 0.19], [-0.41, 0.292], [-0.475, 0.268]] }],
      ['lathe', { m: 'trim', at: [0, 0.13, 0], prof: [[-0.468, 0.03, 'bronze'], [-0.468, 0.078, 'trim'], [-0.435, 0.084, 'trim'], [-0.435, 0.05, 'cage'], [-0.385, 0.05, 'cage'], [-0.385, 0.084, 'trim'], [-0.352, 0.08, 'trim'], [-0.35, 0.03, 'bronze'], [-0.35, 0]] }],
      ['tube', { m: 'trim', r: 0.0095, pts: [[-0.44, 0.205, 0.022], [-0.38, 0.205, 0.022]], sym: 1 }], ['tube', { m: 'trim', r: 0.0095, pts: [[-0.44, 0.17, 0.062], [-0.38, 0.17, 0.062]], sym: 1 }],
      // sponsons with armoured shoulders and gun drums
      ['plate', { m: 'hull', sym: 1, y: [-0.07, 0.1], b: 0.014, slope: 0.01, shape: [[-0.305, 0.17], [-0.03, 0.17], [-0.045, 0.375], [-0.1, 0.385], [-0.29, 0.33]], rivets: [0.08, 0.007, 'trim'] }],
      ['plate', { m: 'bronze', sym: 1, y: [-0.05, 0.115], b: 0.012, shape: [[-0.292, 0.305], [-0.11, 0.305], [-0.095, 0.37], [-0.14, 0.445], [-0.272, 0.445], [-0.275, 0.36]], frame: [0.02, 'bronze', 'hull'] }],
      ['lathe', { m: 'steel', axis: 'y', sym: 1, at: [-0.225, 0.09, 0.235], prof: [[0, 0.036, 'dark'], [0.05, 0.034], [0.052, 0.024], [0.02, 0.022, 'hole'], [0.02, 0]] }],
      ['plate', { m: 'trim', sym: 1, fine: 1, at: [-0.155, 0.1, 0.235], y: [0, 0.016], b: 0.004, shape: { gear: [8, 0.026, 0.018] } }],
      ['gun', { kind: 'twin', sym: 1, at: [-0.045, 0.02, 0.305], r: 0.076, len: 0.15, bar: 0.105, gap: 0.027 }],
      // lights and pipes
      ['lathe', { on: [0.02, 0.32, 0], sym: 1, axis: 'y', repeat: [6, 0.09, 0, 0], prof: [[0, 0.021, 'trim'], [0.014, 0.018, 'trim'], [0.014, 0.013, 'lamp'], [0.022, 0]] }],
      ['plate', { m: 'lamp', at: [0.247, 0.112, -0.056], repeat: [3, 0, 0, 0.056], y: [0, 0.022], b: 0.006, shape: box(-0.011, 0.011, -0.016, 0.016) }],
      ['tube', { m: 'bronze', sym: 1, r: 0.014, pts: [[0.0, 0.03, 0.225], [0.05, 0.03, 0.25], [0.15, 0.02, 0.25], [0.2, 0.0, 0.215]] }],
      ['plate', { m: 'bronze', sym: 1, on: [0.48, 0.52, -0.004], y: [0, 0.022], b: 0.005, shape: { gear: [11, 0.062, 0.049] } }], ['lathe', { m: 'trim', sym: 1, on: [0.48, 0.52, 0.018], axis: 'y', prof: [[0, 0.028, 'dark'], [0.004, 0.018, 'trim'], [0.014, 0.014, 'trim'], [0.018, 0]] }],
      ['plate', { m: 'bronze', sym: 1, at: [-0.41, 0.0, 0.213], rot: [90, 0, 0], y: [0, 0.022], b: 0.005, shape: { gear: [12, 0.075, 0.06] } }],
      ['engine', { at: [-0.555, -0.0, 0.155], sym: 1, r: 0.056, len: 0.085, flute: 9 }], ['engine', { at: [-0.56, 0.02, 0], r: 0.056, len: 0.09, flute: 9 }],
    ] },

    vex_saber: { name: 'Vex Saber', family: 'vex', aspect: 232 / 383, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.42, 0.93], [0.86, 0.42], [1, 0.02], [0.8, -0.5], [0, -1]], lin: 1, rivet: 1, secs: [[-0.12, 0.21, 0.11, 0.12], [-0.04, 0.222, 0.115, 0.13], [0.2, 0.196, 0.11, 0.13], [0.4, 0.168, 0.1, 0.115], [0.6, 0.13, 0.08, 0.09], [0.735, 0.082, 0.05, 0.055], [0.81, 0.012, 0.012, 0.012]],
        cols: [-0.12, 0.08, 0.28, 0.48, 0.6, 0.735, 0.81], key: { h: 'hull', d: 'hull2', b: 'belly', s: 'silver' }, paint: 'hhhhhs hhhhhs dhdhds bbbbbs bbbbbs',
        bands: [{ m: 'trim', x: [0.172, 0.196], q: [0, 0.62], h: 0.008 }, { m: 'trim', x: [0.374, 0.396], q: [0, 0.4], h: 0.008 }, { m: 'red', x: [0.35, 0.371], q: [0.2, 0.58], h: 0.007 }, { m: 'trim', x: [0.585, 0.61], q: [0, 1], h: 0.01 }, { m: 'silver', x: [0.613, 0.632], q: [0, 0.4], h: 0.009 }, { m: 'silver', x: [0.63, 0.73], q: [0.42, 0.52], h: 0.008 }, { m: 'trim', x: [0.72, 0.742], q: [0, 1], h: 0.008 }, { m: 'red', x: [0.0, 0.06], q: [0.5, 0.56], h: 0.006 }, { m: 'red', x: [0.085, 0.135], q: [0.5, 0.56], h: 0.006 }] }],
      ['plate', { m: 'hull', y: [0.07, 0.142], b: 0.01, slope: 0.018, shape: [[-0.08, -0.1], [0.3, -0.088], [0.54, -0.062], [0.54, 0.062], [0.3, 0.088], [-0.08, 0.1]], tilt: -0.075 }],                            // spine
      ['plate', { m: 'red', y: [0.09, 0.112], b: 0.004, shape: box(0.563, 0.582, -0.045, 0.045) }],
      ['plate', { m: 'hull2', y: [0.08, 0.17], b: 0.012, slope: 0.012, shape: [[-0.2, -0.082], [-0.055, -0.082], [-0.055, 0.082], [-0.2, 0.082]] }],
      ['plate', { m: 'red', y: [0.13, 0.178], b: 0.006, shape: box(-0.03, 0.05, -0.066, 0.066), frame: [0.013, 'red', 'hull2'] }], ['plate', { m: 'silver', y: [0.13, 0.2], b: 0.007, slope: 0.006, shape: box(0.045, 0.072, -0.058, 0.058) }],
      ['gun', { kind: 'turret', at: [0.085, 0.165, 0], len: 0.2 }],
      // three engine nacelles
      ['lathe', { m: 'hull', at: [0, 0.03, 0.155], sym: 1, sq: [0.92, 1], seg: 10, prof: [[-0.49, 0.06, 'dark'], [-0.48, 0.078, 'dark'], [-0.46, 0.086], [-0.392, 0.088, 'red'], [-0.366, 0.088], [-0.215, 0.08, 'trim'], [-0.196, 0.08], [-0.05, 0.062], [0.02, 0]] }],
      ['lathe', { m: 'hull', at: [0, 0.075, 0], sq: [0.92, 1], seg: 10, prof: [[-0.49, 0.05, 'dark'], [-0.48, 0.062, 'dark'], [-0.46, 0.066], [-0.232, 0.082, 'trim'], [-0.212, 0.083], [-0.08, 0.08], [-0.04, 0]] }],
      ['plate', { m: 'silver', at: [0, 0.128, 0], y: [0, 0.018], b: 0.005, shape: box(-0.475, -0.35, -0.0085, 0.0085) }],
      ['plate', { m: 'red', sym: 1, at: [0, 0.098, 0.19], rot: [28, 0, 0], y: [0, 0.018], b: 0.004, shape: [[-0.31, -0.013], [-0.255, -0.02], [-0.262, 0.012], [-0.31, 0.016]] }], ['plate', { m: 'steel', sym: 1, at: [0, 0.098, 0.19], rot: [28, 0, 0], y: [0, 0.018], b: 0.004, shape: box(-0.343, -0.325, -0.022, 0.022) }],
      ['plate', { m: 'trim', sym: 1, y: [0.02, 0.08], b: 0.008, shape: box(-0.17, -0.152, 0.14, 0.245) }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.05, 0.065], b: 0.012, slope: 0.014, shape: [[-0.42, 0.18], [-0.03, 0.16], [-0.04, 0.218], [-0.16, 0.243], [-0.4, 0.243]] }],
      // wings with gold frames, tip rails, tail fins
      ['plate', { m: 'trim', sym: 1, y: [-0.02, 0.028], b: 0.008, taper: [0.2, 0.45, 0.6], frame: [0.021, 'trim', 'hull'], shape: [[-0.478, 0.235], [-0.175, 0.235], [-0.285, 0.44], [-0.39, 0.44]] }],
      ['plate', { m: 'silver', sym: 1, y: [-0.018, 0.031], b: 0.006, taper: [0.2, 0.45, 0.6], shape: [[-0.198, 0.243], [-0.172, 0.235], [-0.28, 0.443], [-0.306, 0.443]] }],
      ['plate', { m: 'red', sym: 1, y: [-0.014, 0.028], b: 0.005, shape: [[-0.41, 0.39], [-0.385, 0.39], [-0.366, 0.43], [-0.394, 0.43]] }],
      ['lathe', { m: 'steel', sym: 1, at: [0, 0.005, 0.462], prof: [[-0.425, 0], [-0.422, 0.014], [-0.41, 0.018], [-0.27, 0.018], [-0.258, 0.014], [-0.255, 0]] }],
      ['plate', { m: 'trim', sym: 1, at: [0, 0.1, 0.16], rot: [-78, 0, 0], y: [-0.009, 0.009], b: 0.004, frame: [0.01, 'trim', 'hull'], shape: [[-0.46, 0], [-0.33, 0], [-0.42, 0.105], [-0.475, 0.105]] }],
      ['gun', { kind: 'twin', sym: 1, at: [-0.155, 0.0, 0.3], r: 0.044, len: 0.12, bar: 0.11, gap: 0.022, tip: 'silver' }],
      ['plate', { m: 'dark', sym: 1, y: [-0.02, 0.015], b: 0.006, shape: box(-0.13, -0.06, 0.2, 0.28) }],
      ['tube', { m: 'silver', sym: 1, r: 0.0075, pts: [[0.42, 0.07, 0.145], [0.425, 0.075, 0.172], [0.505, 0.07, 0.155], [0.51, 0.062, 0.125]] }],
      ['engine', { at: [-0.59, 0.03, 0.155], sym: 1, r: 0.05, len: 0.1, lip: 'red' }], ['engine', { at: [-0.59, 0.075, 0], r: 0.05, len: 0.1, lip: 'red' }],
    ] },

    nox_veil: { name: 'Nox Veil', family: 'nox', aspect: 232 / 376, parts: [
      ['hull', { m: 'hull', round: 2.3, secs: [[-0.42, 0.1, 0.09, 0.1], [-0.3, 0.2, 0.12, 0.14], [-0.1, 0.285, 0.135, 0.17], [0.03, 0.27, 0.133, 0.17], [0.16, 0.205, 0.13, 0.17], [0.34, 0.185, 0.125, 0.16], [0.5, 0.2, 0.12, 0.15], [0.63, 0.175, 0.1, 0.13], [0.75, 0.105, 0.065, 0.08], [0.85, 0.012, 0.015, 0.015]],
        cols: [-0.42, -0.1, 0.15, 0.36, 0.63, 0.85], rows: [0, 0.3, 0.55, 0.78, 1], key: { h: 'hull', l: 'hull2', b: 'belly', v: 'violet' }, paint: 'hhhhl hhhll bbbbb bbbbb', groove: 0.4 }],
      // manta wings: a pointed blade swept back, gold along the trailing edge
      ['plate', { m: 'hull2', sym: 1, y: [-0.055, 0.06], b: 0.024, taper: [0.15, 0.46, 0.35], shape: [[0.17, 0.14], [0.13, 0.225], [0.05, 0.318], [-0.01, 0.35], [-0.08, 0.362], [-0.2, 0.432], [-0.34, 0.462], [-0.425, 0.44], [-0.35, 0.395], [-0.3, 0.34], [-0.27, 0.26], [-0.33, 0.14]] }],
      ['plate', { m: 'violet', sym: 1, y: [0.02, 0.078], b: 0.02, taper: [0.15, 0.46, 0.4], shape: [[0.1, 0.13], [0.05, 0.25], [-0.03, 0.305], [-0.14, 0.33], [-0.22, 0.27], [-0.2, 0.14]] }],
      ['tube', { m: 'trim', sym: 1, r: [0.021, 0.012], pts: [[-0.18, 0.085, 0.27], [-0.215, 0.065, 0.33], [-0.27, 0.045, 0.385], [-0.34, 0.028, 0.428], [-0.43, 0.018, 0.445]] }],
      ['tube', { m: 'trim', sym: 1, r: [0.013, 0.019], pts: [[-0.225, 0.04, 0.437], [-0.29, 0.036, 0.452], [-0.345, 0.032, 0.462]] }], ['tube', { m: 'trim', sym: 1, r: 0.014, pts: [[-0.345, 0.03, 0.478], [-0.375, 0.03, 0.42]] }],
      // the two dream lenses
      ['lathe', { m: 'gem', sym: 1, axis: 'y', at: [-0.095, 0.075, 0.21], flat: 1, seg: 6, twist: 1, prof: [[-0.02, 0.125], [0.045, 0.117], [0.095, 0.082], [0.122, 0.04, 'teal'], [0.128, 0]] }], ['tube', { m: 'trim', sym: 1, closed: 1, r: 0.013, circle: [[-0.095, 0.083, 0.21], 0.124] }],
      // the light channel along the spine
      ['plate', { m: 'deck', y: [0.09, 0.142], b: 0.01, shape: [[-0.05, -0.068], [0.5, -0.068], [0.575, -0.04], [0.595, 0], [0.575, 0.04], [0.5, 0.068], [-0.05, 0.068]] }], ['tube', { m: 'cyan', r: 0.0145, pts: [[-0.03, 0.142, 0], [0.2, 0.144, 0], [0.45, 0.14, 0]] }],
      ['tube', { m: 'trim', closed: 1, r: 0.0145, pts: [[-0.06, 0.138, -0.076], [0.24, 0.143, -0.079], [0.5, 0.135, -0.078], [0.585, 0.125, -0.045], [0.607, 0.122, 0], [0.585, 0.125, 0.045], [0.5, 0.135, 0.078], [0.24, 0.143, 0.079], [-0.06, 0.138, 0.076], [-0.1, 0.138, 0.0]] }],
      ['lathe', { m: 'trim', axis: 'y', at: [0.5, 0.12, 0], seg: 6, flat: 1, prof: [[0, 0.036], [0.055, 0.033], [0.075, 0.018], [0.075, 0]] }],
      // bow: gold gunwale, band and cabochon
      ['tube', { m: 'trim', sym: 1, r: [0.012, 0.019], pts: [[0.43, 0.06, 0.2], [0.53, 0.055, 0.205], [0.63, 0.045, 0.184], [0.72, 0.035, 0.137], [0.79, 0.022, 0.083], [0.85, 0.01, 0.006]] }], ['tube', { m: 'trim', sym: 1, r: 0.016, pts: [[0.625, 0.108, 0], [0.63, 0.1, 0.08], [0.632, 0.065, 0.15], [0.63, 0.02, 0.18]] }],
      ['lathe', { m: 'trim', sym: 1, fine: 1, repeat: [4, 0.052, -0.006, -0.031], axis: 'z', at: [0.6, 0.045, 0.195], seg: 8, prof: [[0, 0.013], [0.012, 0.01], [0.018, 0]] }],
      ['lathe', { m: 'cyan2', axis: 'y', at: [0.71, 0.045, 0], seg: 5, flat: 1, sq: [1.05, 0.82], turn: 0, prof: [[0, 0.098], [0.04, 0.09], [0.072, 0.045], [0.078, 0]] }],
      ['lathe', { sym: 1, axis: 'y', on: [0.54, 0.23, 0], prof: [[-0.01, 0.034, 'trim'], [0.014, 0.032, 'trim'], [0.014, 0.02, 'hole'], [0.004, 0]] }], ['lathe', { m: 'trim', sym: 1, fine: 1, on: [0.595, 0.16, 0], axis: 'y', prof: [[-0.005, 0.015], [0.01, 0.011], [0.014, 0]] }],
      // vines
      ['tube', { m: 'trim', sym: 1, r: [0.013, 0.01], pts: [[0.105, 0.085, 0.235], [0.12, 0.12, 0.17], [0.19, 0.127, 0.142], [0.28, 0.12, 0.138], [0.34, 0.118, 0.135]] }], ['tube', { m: 'trim', sym: 1, r: 0.01, pts: [[0.24, 0.123, 0.14], [0.3, 0.128, 0.12], [0.33, 0.13, 0.08]] }],
      ['tube', { m: 'trim', sym: 1, r: [0.012, 0.018], pts: [[-0.17, 0.13, 0.07], [-0.22, 0.13, 0.115], [-0.29, 0.13, 0.15], [-0.32, 0.12, 0.2], [-0.315, 0.09, 0.255]] }], ['tube', { m: 'trim', sym: 1, r: 0.012, pts: [[-0.06, 0.138, 0.076], [-0.11, 0.142, 0.045], [-0.17, 0.14, 0.03]] }],
      // engine pods, tail crystal and feelers
      ['lathe', { m: 'hull', sym: 1, at: [0, 0.02, 0.155], seg: 14, prof: [[-0.48, 0.07, 'dark'], [-0.475, 0.09, 'trim'], [-0.448, 0.096, 'dark'], [-0.4, 0.1, 'trim'], [-0.365, 0.108], [-0.32, 0.116], [-0.2, 0.11], [-0.12, 0.05], [-0.1, 0]] }],
      ['plate', { m: 'cyan', sym: 1, at: [-0.424, 0.114, 0.165], rot: [12, 0, 0], y: [0, 0.01], b: 0.004, shape: box(-0.015, 0.015, -0.017, 0.017) }],
      ['lathe', { m: 'blue', at: [0, 0.1, 0], seg: 7, flat: 1, twist: 1, sq: [0.8, 1], prof: [[-0.56, 0, 'trim'], [-0.535, 0.02, 'trim'], [-0.51, 0.03], [-0.42, 0.074], [-0.28, 0.08], [-0.18, 0.052], [-0.16, 0]] }], ['tube', { m: 'trim', r: 0.014, pts: [[-0.19, 0.07, -0.085], [-0.185, 0.14, -0.05], [-0.18, 0.165, 0], [-0.185, 0.14, 0.05], [-0.19, 0.07, 0.085]] }],
      ['tube', { m: 'violet', sym: 1, r: [0.032, 0.006], flat: 0.7, pts: [[-0.3, -0.03, 0.25], [-0.4, -0.02, 0.3], [-0.5, 0.0, 0.335], [-0.58, 0.02, 0.345], [-0.63, 0.03, 0.33]] }],
      ['gun', { kind: 'lance', sym: 1, at: [0.15, 0.0, 0.265] }],
      ['engine', { at: [-0.535, 0.02, 0.155], sym: 1, r: 0.062, len: 0.07 }],
    ] },

    vex_fighter: { name: 'Vex Fighter', family: 'vex', aspect: 79 / 214, parts: [
      ['hull', { m: 'black', prof: [[0, 1], [0.45, 0.9], [0.95, 0.3], [1, -0.1], [0.7, -0.7], [0, -1]], lin: 1, secs: [[-0.79, 0.105, 0.09, 0.09], [-0.7, 0.155, 0.12, 0.11], [-0.3, 0.178, 0.135, 0.125], [0.2, 0.165, 0.13, 0.115], [0.66, 0.112, 0.095, 0.09], [0.855, 0.06, 0.055, 0.055], [0.96, 0.008, 0.008, 0.008]],
        cols: [-0.79, -0.65, -0.28, -0.05, 0.2, 0.6, 0.66, 0.855, 0.96], key: { k: 'black', d: 'dark', s: 'silver', t: 'steel' }, paint: 'kkkkkdss kkkkkdts kkkkkdts kkkkkdss kkkkkdss',
        bands: [{ m: 'red', x: [0.06, 0.52], q: [0.215, 0.262], h: 0.007 }, { m: 'red', x: [0.72, 0.745], q: [0, 0.75], h: 0.007 }, { m: 'silver', x: [0.655, 0.69], q: [0, 1], h: 0.007 }] }],
      // chevron on the back, cockpit slit, running lights
      ['plate', { m: 'red', sym: 1, y: [0.1, 0.142], b: 0.004, shape: [[-0.12, 0.058], [0.03, 0.058], [0.15, 0.022], [0.15, 0.0], [0.18, 0.0], [0.18, 0.034], [0.04, 0.08], [-0.12, 0.08]] }],
      ['plate', { m: 'glass', y: [0.06, 0.142], b: 0.014, slope: 0.012, shape: [[0.27, -0.03], [0.42, -0.022], [0.47, 0], [0.42, 0.022], [0.27, 0.03]] }],
      ['lathe', { m: 'white', sym: 1, axis: 'y', on: [0.08, 0.42, 0], repeat: [4, 0.145, 0, 0], prof: [[-0.005, 0.012], [0.006, 0.01], [0.01, 0]], seg: 8 }],
      // framed wings: the old side-on fin, now a pair, and one fin on the back
      ['plate', { m: 'silver', sym: 1, y: [-0.02, 0.022], b: 0.007, taper: [0.12, 0.31, 0.7], frame: [0.03, 'silver', 'black'], shape: [[-0.69, 0.1], [-0.12, 0.1], [-0.265, 0.312], [-0.555, 0.312]] }],
      ['plate', { m: 'silver', at: [0, 0.105, 0], rot: [-90, 0, 0], y: [-0.012, 0.012], b: 0.005, frame: [0.018, 'silver', 'black'], shape: [[-0.7, 0], [-0.4, 0], [-0.52, 0.16], [-0.66, 0.16]] }],
      ['plate', { m: 'silver', sym: 1, y: [0.05, 0.115], b: 0.008, shape: [[-0.65, 0.085], [-0.3, 0.1], [-0.28, 0.128], [-0.65, 0.118]] }],
      ['gun', { kind: 'twin', sym: 1, at: [-0.13, -0.01, 0.215], r: 0.034, len: 0.12, bar: 0.14, gap: 0.013, tip: 'silver' }],
      ['engine', { at: [-0.92, 0.0, 0], r: 0.1, len: 0.14, lip: 'red', shell: 'silver', flute: 10 }],
    ] },

    pirate_raider: { name: 'Pirate Raider', family: 'pirate', aspect: 273 / 384, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [1, 0.12], [0.98, -0.2], [0.5, -0.9], [0, -1]], lin: 1, ridge: 1, rivet: 1, secs: [[-0.43, 0.105, 0.12, 0.1], [-0.24, 0.155, 0.155, 0.13], [-0.13, 0.292, 0.17, 0.16], [0.27, 0.302, 0.18, 0.17], [0.5, 0.235, 0.155, 0.15], [0.74, 0.12, 0.09, 0.1], [0.965, 0.006, 0.008, 0.01]],
        cols: [-0.43, -0.13, 0.1, 0.3, 0.52, 0.965], rake: 0.13, key: { h: 'hull', b: 'belly' }, paint: 'hhhhh hhhhh bbbbb bbbbb',
        bands: [{ m: 'crimson', x: [0.0, 0.1], q: [0.0, 0.245], h: 0.0035, slant: -0.17, side: 1 }, { m: 'crimson', x: [0.35, 0.42], q: [0.02, 0.245], h: 0.0035, slant: -0.1, side: 1 }, { m: 'crimson', x: [0.0, 0.13], q: [0.0, 0.245], h: 0.0035, slant: -0.17, side: -1 }, { m: 'crimson', x: [0.33, 0.45], q: [0.02, 0.245], h: 0.0035, slant: -0.12, side: -1 }] }],
      ['plate', { m: 'plate', at: [-0.19, 0.168, 0], rot: [0, 4, -4], y: [0, 0.03], b: 0.006, shape: box(-0.1, 0.095, -0.115, 0.115), rivets: [0.2, 0.012, 'trim'] }],
      ['plate', { m: 'plate', at: [0.36, 0.03, 0.262], rot: [30, 8, 0], y: [0, 0.022], b: 0.006, shape: box(-0.09, 0.09, -0.05, 0.05), rivets: [0.2, 0.011, 'trim'] }],
      ['studs', { m: 'trim', sym: 1, r: 0.0125, pts: [[-0.405, 0.2], [-0.405, 0.05], [-0.1, 0.225], [-0.07, 0.03], [0.075, 0.03], [0.07, 0.225], [0.12, 0.225], [0.25, 0.225], [0.31, 0.025], [0.36, 0.025], [0.49, 0.03], [0.46, 0.22], [0.565, 0.035], [0.565, 0.21], [0.76, 0.05], [0.8, 0.2]] }],
      // slanted cockpit eyes
      ['plate', { m: 'trim', sym: 1, on: [0.655, 0.125, 0], y: [-0.004, 0.018], b: 0.005, frame: [0.012, 'trim', 'glass'], shape: [[-0.08, 0.058], [-0.055, -0.058], [0.03, -0.055], [0.095, 0.03]] }],
      // wings: rusty plate, two crimson slashes, bolted patches
      ['plate', { m: 'hull', sym: 1, y: [-0.028, 0.03], b: 0.01, taper: [0.3, 0.69, 0.55], shape: [[-0.205, 0.27], [0.27, 0.27], [0.25, 0.345], [0.02, 0.58], [-0.07, 0.69], [-0.375, 0.69], [-0.27, 0.45]], rivets: [0.42, 0.013, 'trim'] }],
      ['plate', { m: 'crimson', sym: 1, y: [0.0, 0.0315], b: 0.003, taper: [0.3, 0.69, 0.6], shape: [[-0.225, 0.325], [-0.165, 0.315], [0.045, 0.53], [0.0, 0.58]] }], ['plate', { m: 'crimson', sym: 1, y: [0.0, 0.032], b: 0.003, taper: [0.3, 0.69, 0.6], shape: [[-0.235, 0.5], [-0.17, 0.5], [-0.03, 0.635], [-0.07, 0.68]] }],
      ['plate', { m: 'plate', sym: 1, at: [-0.29, 0.016, 0.485], rot: [0, -14, 0], y: [0, 0.026], b: 0.005, shape: box(-0.07, 0.07, -0.058, 0.058), rivets: [0.2, 0.01, 'trim'] }], ['plate', { m: 'plate', sym: 1, at: [0.13, 0.022, 0.47], rot: [0, 40, 0], y: [0, 0.024], b: 0.005, shape: box(-0.055, 0.055, -0.05, 0.05), rivets: [0.2, 0.01, 'trim'] }],
      ['gun', { kind: 'cannon', at: [0.0, 0.235, -0.24] }], ['plate', { m: 'dark', at: [0.24, 0.12, -0.235], y: [0, 0.075], b: 0.01, slope: 0.02, shape: box(-0.13, 0.13, -0.055, 0.055), rivets: [0.12, 0.009, 'trim'] }],
      // crumpled two-stage engines
      ['lathe', { m: 'steel', sym: 1, at: [0, 0.02, 0.235], flute: [7, 0.05], prof: [[-0.45, 0.07, 'dark'], [-0.455, 0.092], [-0.42, 0.084], [-0.28, 0.07], [-0.19, 0.052], [-0.13, 0.02], [-0.125, 0]] }],
      ['engine', { at: [-0.62, 0.02, 0.235], sym: 1, r: 0.086, len: 0.165, flute: 7, waist: 0.6 }], ['engine', { at: [-0.52, 0.02, -0.01], r: 0.07, len: 0.09, flute: 6, waist: 0.7, small: 1 }],
    ] },
  };
  for (const id in SHIPS) SHIPS[id].id = id;

  // ── building ────────────────────────────────────────────────────────────
  const rnd = seed => () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; };
  const ID = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], O: [0, 0, 0] };
  const lin = (T, v) => add(add(mul(T.X, v[0]), mul(T.Y, v[1])), mul(T.Z, v[2])), put = (T, p) => add(T.O, lin(T, p));
  const join = (A, B) => ({ X: lin(A, B.X), Y: lin(A, B.Y), Z: lin(A, B.Z), O: put(A, B.O) });
  const turn = ([r, y, p]) => { const Rx = { X: [1, 0, 0], Y: [0, cos(r * RAD), sin(r * RAD)], Z: [0, -sin(r * RAD), cos(r * RAD)], O: [0, 0, 0] }, Ry = { X: [cos(y * RAD), 0, -sin(y * RAD)], Y: [0, 1, 0], Z: [sin(y * RAD), 0, cos(y * RAD)], O: [0, 0, 0] }, Rz = { X: [cos(p * RAD), sin(p * RAD), 0], Y: [-sin(p * RAD), cos(p * RAD), 0], Z: [0, 0, 1], O: [0, 0, 0] }; return join(Ry, join(Rz, Rx)); };
  const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

  // Outlines are [x, z] lists, turned so that the outside is on the right of every edge.
  function outline(s) {
    if (s.gear) { const [n, R, r] = s.gear, p = []; for (let i = 0; i < n; i++) for (const [t, q] of [[-0.27, r], [-0.17, R], [0.17, R], [0.27, r]]) p.push([q * cos((i + t) * TAU / n), q * sin((i + t) * TAU / n)]); s = p; }
    let a = 0; s.forEach((p, i) => { const q = s[(i + 1) % s.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a > 0 ? s : s.slice().reverse();
  }
  const edges = p => p.map((a, i) => { const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz) || 1; return { d: [dx / l, dz / l], n: [dz / l, -dx / l], l }; });
  function inset(p, d) { const e = edges(p); return p.map((v, i) => { const a = e[(i + p.length - 1) % p.length].n, b = e[i].n, k = d / max(0.3, 1 + a[0] * b[0] + a[1] * b[1]); return [v[0] - (a[0] + b[0]) * k, v[1] - (a[1] + b[1]) * k]; }); }
  function ears(p) {                                                 // triangles of a simple outline
    const ix = p.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); let guard = 999;
    while (ix.length > 3 && guard-- > 0) { let cut = -1; for (let i = 0; i < ix.length && cut < 0; i++) { const a = p[ix[(i + ix.length - 1) % ix.length]], b = p[ix[i]], c = p[ix[(i + 1) % ix.length]]; if (area(a, b, c) <= 1e-9) continue; if (ix.every(j => { const q = p[j]; return q === a || q === b || q === c || !(area(a, b, q) >= 0 && area(b, c, q) >= 0 && area(c, a, q) >= 0); })) cut = i; } if (cut < 0) cut = 0; out.push([ix[(cut + ix.length - 1) % ix.length], ix[cut], ix[(cut + 1) % ix.length]]); ix.splice(cut, 1); }
    out.push(ix.slice()); return out;
  }

  function kit(def, close) {
    const F = FAMILIES[def.family], mats = Object.assign({ jet: [0xffffff, 'jet', 1, 0], jetwall: [0xffffff, 'jet', 0.35, 0] }, F.mats, def.mats), rand = rnd(def.id.length * 7919 + 77);
    const pos = [], nrm = [], col = [], mat = [], cell = [], lit = [], idx = [], jets = [], muz = []; let T = ID, back = 0, hull = null, bolts = 0;
    const style = m => { const s = mats[m]; if (!s) throw Error(def.id + ': no material ' + m); return s; };
    const tone = s => 1 + (rand() - 0.5) * 2 * (s[4] || 0);          // panels of one colour differ a little
    function V(p, n, s, t, c) { const q = put(T, p), m = norm(lin(T, n)), h = rgb(s[0]), g = t || 1; pos.push(q[0], q[1], q[2]); nrm.push(m[0], m[1], m[2]); col.push(min(1, h[0] * g), min(1, h[1] * g), min(1, h[2] * g), 1); mat.push(s[2] || 0, KIND[s[1]] / 15, s[3] || 0, 0); if (c) cell.push(c[0], c[1], c[2], c[3]); else cell.push(0, 0, 0, 0); lit.push(0, 0, back, bolts); return pos.length / 3 - 1; }
    const tri = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); }, quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    // A grid over f(u, v). Normals from differences, held inside the sheet where clamp says so; inner(p) is a point below p.
    function sheet(us, vs, f, s, t, w, h, inner, clampU, clampV, deck) {   // deck: one panel with its mirror image, no seam at v = 0
      const E = 0.01, at = us.map(u => vs.map(v => { const u0 = clampU ? max(0, u - E) : u - E, u1 = clampU ? min(1, u + E) : u + E, v0 = clampV ? max(0, v - E) : v - E, v1 = clampV ? min(1, v + E) : v + E, p = f(u, v); let n = norm(cross(sub(f(u1, v), f(u0, v)), sub(f(u, v1), f(u, v0)))); const o = sub(p, inner(p)); if (dot(n, o) < 0) n = mul(n, -1); if (len(n) < 0.5) n = norm(o); return V(p, n, s, t, deck ? [u * w, (1 + v) * h, w, 2 * h] : [u * w, v * h, w, h]); }));
      for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) quad(at[i][j], at[i + 1][j], at[i + 1][j + 1], at[i][j + 1]);
    }

    const PART = {
      hull(o) {
        const S = o.secs, N = S.length, x0 = S[0][0], x1 = S[N - 1][0], pf = o.prof, B = o.round || 2.5;
        const slope = S.map((s, i) => s.map((_, c) => { const d = j => (S[j + 1][c] - S[j][c]) / (S[j + 1][0] - S[j][0]); if (i === 0) return d(0); if (i === N - 1) return d(N - 2); const a = d(i - 1), b = d(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }));
        const sec = x => { x = clamp(x, x0, x1); let i = 0; while (i < N - 2 && x > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], h = b[0] - a[0], t = (x - a[0]) / h; return [1, 2, 3, 4].map(c => { const p = a[c] || 0, q = b[c] || 0; if (o.lin) return lerp(p, q, t); const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * h * (slope[i][c] || 0) + (3 * t2 - 2 * t3) * q + (t3 - t2) * h * (slope[i + 1][c] || 0); }); };
        const rim = q => { if (pf) { const n = pf.length - 1, i = clamp(floor(q * n), 0, n - 1), t = q * n - i; return [lerp(pf[i][0], pf[i + 1][0], t), lerp(pf[i][1], pf[i + 1][1], t)]; } const a = q * PI, s = sin(a), c = cos(a), r = pow(pow(abs(s), B) + pow(abs(c), B), -1 / B); return [r * s, r * c]; };
        const P = (x, q, side) => { const [w, t, b, y] = sec(x), [z, h] = rim(q); return [clamp(x, x0, x1), y + (h > 0 ? h * t : h * b), side * z * w]; }, core = p => { const s = sec(p[0]); return [p[0] - 0.02 * (p[0] > x1 - 0.1 ? 1 : 0), s[3], 0]; };
        const nor = (x, q, side) => { const e = 0.006, xa = clamp(x, x0 + e, x1 - e), a = P(xa - e, q, side), b = P(xa + e, q, side), c = P(xa, max(q - e, pf ? 0 : -1), side), d = P(xa, min(q + e, pf ? 1 : 2), side); let n = norm(cross(sub(b, a), sub(d, c))); const m = P(xa, q, side); if (dot(n, sub(m, core(m))) < 0) n = mul(n, -1); return n; };
        const body = { P, nor }; if (!hull) hull = body;
        const cols = o.cols || S.map(s => s[0]), rows = o.rows || (pf ? pf.map((_, i) => i / (pf.length - 1)) : [0, 0.25, 0.5, 0.75, 1]), words = o.paint && o.paint.split(' '), port = o.port && o.port.split(' ');
        const tint = {}; for (const side of [1, -1]) for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < cols.length; c++) {
          const w = (side < 0 && port || words || [])[r], s = style(w ? (o.key || {})[w[c]] || o.m : o.m), qa = rows[r], qb = rows[r + 1], lean = (i, q) => i === 0 || i === cols.length - 1 ? cols[i] : cols[i] + (o.rake || 0) * (0.5 - abs(q * 2 - 0.5) * 1.6);
          const deck = qa === 0 && !o.ridge, f = (u, v) => { const q = lerp(qa, qb, v); return P(lerp(lean(c, q), lean(c + 1, q), u), q, side); }, m0 = f(0.5, 0), m1 = f(0.5, 0.5), m2 = f(0.5, 1), W = cols[c + 1] - cols[c], H = len(sub(m1, m0)) + len(sub(m2, m1));
          bolts = o.rivet && !(s[1] === 'glow') ? 1 : 0; sheet(steps(0, 1, max(1, ceil(W / (close ? 0.045 : 0.1)))), steps(0, 1, max(1, ceil(pf ? H / 0.12 : (qb - qa) * (close ? 26 : 12)))), f, s, side > 0 || !deck ? (tint[c + ',' + r] = tone(s)) : tint[c + ',' + r], W, H, core, !!o.lin, !!pf, deck); bolts = 0;
        }
        for (const [x, d] of [[x0, -1], [x1, 1]]) { const s = sec(x); if (s[0] < 0.02) continue; const m = style(o.cap || 'dark'), mid = V([x, s[3], 0], [d, 0, 0], m); for (const side of [1, -1]) { const q = steps(0, 1, 16).map(t => V(P(x, t, side), [d, 0, 0], m)); for (let i = 0; i < 16; i++) tri(mid, q[i], q[i + 1]); } }
        for (const b of o.bands || []) for (const side of b.side ? [b.side] : [1, -1]) {
          const [xa, xb] = b.x, [qa, qb] = b.q, s = style(b.m), W = xb - xa, a = P((xa + xb) / 2, qa, side), z = P((xa + xb) / 2, qb, side), H = max(0.02, len(sub(a, z))), eu = min(0.3, 0.005 / W), ev = min(0.3, 0.005 / H), cloth = s[1] === 'cloth';
          const f = (u, v) => { const q = lerp(qa, qb, v), x = lerp(xa, xb, u) + (b.slant || 0) * v, up = min(u, 1 - u) < eu * 0.5 || (qa > 0 && v < ev * 0.5) || (qb < 1 && 1 - v < ev * 0.5) ? -0.006 : b.h; return add(P(x, q, side), mul(nor(x, q, side), up)); };
          const vs = [0, ev]; for (let i = 1, n = max(2, ceil((qb - qa) * (close ? 30 : 14))); i < n; i++) vs.push(lerp(ev, 1 - ev, i / n)); if (pf) for (let i = 1; i < pf.length - 1; i++) { const v = (i / (pf.length - 1) - qa) / (qb - qa); if (v > 2 * ev && v < 1 - 2 * ev) vs.push(v - 0.02, v + 0.02); } vs.push(1 - ev, 1); vs.sort((p, q) => p - q);
          sheet([0, eu, ...steps(eu, 1 - eu, max(1, ceil(W / 0.08))).slice(1, -1), 1 - eu, 1], vs, f, s, tone(s), cloth ? W : 0, cloth ? H : 0, core, true, true);
        }
      },

      plate(o) {
        const s = style(o.m), t = tone(s), b = o.b || 0.01, [y0, y1] = o.y, sl = o.slope || 0, p = outline(o.shape), n = p.length, e = edges(p), xm = min(...p.map(q => q[0])), S1 = inset(p, sl), top = inset(p, sl + b), bot = inset(p, b);
        const at = (q, y) => { if (o.taper) { const [z0, z1, k] = o.taper; y *= lerp(1, k, clamp((abs(q[1]) - z0) / (z1 - z0), 0, 1)); } return [q[0], y + (o.tilt || 0) * (q[0] - xm), q[1]]; }, up = [0, 1, 0], down = [0, -1, 0], tilt = o.tilt ? norm([-o.tilt, 1, 0]) : up;
        const side = e.map((q, i) => { const j = (i + 1) % n, c = min(b * 0.8, q.l * 0.3), d = [q.d[0] * c, q.d[1] * c], N = norm([q.n[0], sl / max(0.01, y1 - y0), q.n[1]]), A = (r, k) => [r[0] + d[0] * k, r[1] + d[1] * k]; return { a0: V(at(A(p[i], 1), y0 + b), N, s, t), b0: V(at(A(p[j], -1), y0 + b), N, s, t), a1: V(at(A(S1[i], 1), y1 - b), N, s, t), b1: V(at(A(S1[j], -1), y1 - b), N, s, t) }; });
        const face = (q, y, N, m, k) => { const v = q.map(r => V(at(r, y), N, m, k)); for (const [a, c, d] of ears(q)) tri(v[a], v[c], v[d]); return v; }, ring = (A, B) => { for (let i = 0; i < n; i++) quad(A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]); };
        const lid = (q, y, N, d) => {                                // a flat face, or a frame round a sunk panel; d: 1 top, -1 bottom
          if (!o.frame) return face(q, y, N, s, t); const [fw, fm, pm] = o.frame, fs = style(fm), ps = style(pm), i1 = inset(q, fw), i2 = inset(q, fw + 0.006), y2 = y - d * min(0.012, (y1 - y0) * 0.3), En = edges(i1), wall = i1.map((_, i) => { const a = En[(i + n - 1) % n].n, c = En[i].n; return norm([-(a[0] + c[0]), 1.1 * d, -(a[1] + c[1])]); });
          const v = q.map(r => V(at(r, y), N, fs, t)); ring(v, i1.map(r => V(at(r, y), N, fs, t))); ring(i1.map((r, i) => V(at(r, y), wall[i], fs, t * 0.8)), i2.map((r, i) => V(at(r, y2), wall[i], fs, t * 0.6))); face(i2, y2, N, ps, tone(ps)); return v; };
        const Bt = lid(bot, y0, down, -1), Tp = lid(top, y1, tilt, 1);
        for (let i = 0; i < n; i++) { const q = side[i], j = (i + 1) % n, r = side[j]; quad(q.a0, q.b0, q.b1, q.a1); quad(q.b0, r.a0, r.a1, q.b1); quad(q.a1, q.b1, Tp[j], Tp[i]); tri(q.b1, r.a1, Tp[j]); quad(q.a0, q.b0, Bt[j], Bt[i]); tri(q.b0, r.a0, Bt[j]); }
        if (o.rivets) { const [gap, r, m] = o.rivets, q = inset(p, sl + b + (o.frame ? o.frame[0] / 2 : r * 1.9)); edges(q).forEach((g, i) => { const k = max(1, round(g.l / gap)); for (let j = 0; j < k; j++) rivet(at([q[i][0] + g.d[0] * g.l * j / k, q[i][1] + g.d[1] * g.l * j / k], y1), tilt, r, style(m)); }); }
      },

      lathe(o) {
        const ax = o.axis || 'x', M = ax === 'x' ? (a, r, c, s) => [a, r * c, r * s] : ax === 'y' ? (a, r, c, s) => [r * c, a, r * s] : (a, r, c, s) => [r * c, r * s, a], [s0, s1] = o.sq || [1, 1], P = o.prof, R = max(...P.map(q => q[1])), seg = o.flute ? o.flute[0] * (close ? 6 : 3) : o.seg || (close ? clamp(ceil(R * 260), 12, 40) : clamp(ceil(R * 110), 7, 16)), off = (o.turn || 0) * RAD;
        const segs = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; segs.push({ a, b, l, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], s: style(a[2] || o.m || 'trim'), t: 1 }); } segs.forEach((g, i) => { g.t = i && segs[i - 1].s === g.s ? segs[i - 1].t : tone(g.s); });
        if (o.flat) {
          const A = (q, i, j) => { const a = (j + (o.twist && i % 2 ? 0.5 : 0) + 0.5) * TAU / seg + off; return M(q[0], q[1], cos(a) * s0, sin(a) * s1); }, mid = M((P[0][0] + P[P.length - 1][0]) / 2, 0, 0, 0);
          const facet = (g, pts) => { let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))); const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length); if (dot(n, sub(c, mid)) < 0) n = mul(n, -1); const t = tone(g.s), w = len(sub(pts[1], pts[0])), h = len(sub(pts[pts.length - 1], pts[0])), v = pts.map((p, i) => V(p, n, g.s, t, pts.length === 4 ? [[0, 0, w, h], [w, 0, w, h], [w, h, w, h], [0, h, w, h]][i] : null)); tri(v[0], v[1], v[2]); if (v[3] !== undefined) tri(v[0], v[2], v[3]); };
          segs.forEach((g, i) => { for (let j = 0; j < seg; j++) { const a = A(g.a, i, j), b = A(g.a, i, j + 1), k = i % 2 && o.twist ? 1 : 0, c = A(g.b, i + 1, j + k), d = A(g.b, i + 1, j + 1 + k); if (g.b[1] < 1e-4) facet(g, [a, b, c]); else if (g.a[1] < 1e-4) facet(g, [a, d, c]); else if (o.twist) { const c2 = A(g.b, i + 1, j + (k ? 1 : 0)), p0 = A(g.b, i + 1, j - 1 + (k ? 1 : 0)); facet(g, [a, b, c2]); facet(g, [a, c2, p0]); } else facet(g, [a, b, d, c]); } }); return;
        }
        // corners sharper than 30 degrees get a narrow bevel between the two face normals, others are smoothed
        const rings = [], bv = o.bevel || 0.006; segs.forEach((g, i) => { const p = segs[i - 1], q = segs[i + 1], sm = (u, w) => u[0] * w[0] + u[1] * w[1] > 0.87, d = [(g.b[0] - g.a[0]) / g.l, (g.b[1] - g.a[1]) / g.l], cut = min(bv, g.l * 0.3), A = p && !sm(p.n, g.n) ? cut : 0, B = q && !sm(g.n, q.n) ? cut : 0, mean = (u, w) => { const v = [u[0] + w[0], u[1] + w[1]], l = hypot(...v) || 1; return [v[0] / l, v[1] / l]; }; rings.push({ p: [g.a[0] + d[0] * A, g.a[1] + d[1] * A], n: p && !A ? mean(p.n, g.n) : g.n, g, start: 1 }, { p: [g.b[0] - d[0] * B, g.b[1] - d[1] * B], n: q && !B ? mean(g.n, q.n) : g.n, g }); });
        const fl = o.flute, VV = (r, k) => { const a = k * TAU / seg + off, c = cos(a), s = sin(a); let R1 = r.p[1], tn = 0; if (fl) { const w = fl[0] * k * TAU / seg; R1 *= 1 - fl[1] * (0.5 - 0.5 * cos(w)); tn = -fl[1] * 0.5 * sin(w) * fl[0]; } const n = M(r.n[0], r.n[1], (c + tn * s) / s0, (s - tn * c) / s1); return V(M(r.p[0], R1, c * s0, s * s1), n, r.g.s, r.g.t); };
        let prev = null; for (const r of rings) { const cur = steps(0, seg, seg).map(k => VV(r, k)); if (prev && !(r.start && hypot(prev.p[0] - r.p[0], prev.p[1] - r.p[1]) < 1e-5)) for (let k = 0; k < seg; k++) quad(prev.v[k], prev.v[k + 1], cur[k + 1], cur[k]); prev = { v: cur, g: r.g, p: r.p }; }
        for (const b of o.bands || []) {                              // patches lying on the round body
          const rad = x => { for (const g of segs) if (g.b[0] > g.a[0] && x >= g.a[0] && x <= g.b[0]) return lerp(g.a[1], g.b[1], (x - g.a[0]) / (g.b[0] - g.a[0])); return R; }, s = style(b.m), W = b.x[1] - b.x[0], H = (b.a[1] - b.a[0]) * RAD * R, eu = 0.005 / W, ev = 0.005 / H;
          sheet([0, eu, ...steps(eu, 1 - eu, 4).slice(1, -1), 1 - eu, 1], [0, ev, ...steps(ev, 1 - ev, close ? 8 : 4).slice(1, -1), 1 - ev, 1], (u, v) => { const x = lerp(b.x[0], b.x[1], u), a = lerp(b.a[0], b.a[1], v) * RAD, h = min(u, 1 - u) < eu / 2 || min(v, 1 - v) < ev / 2 ? -0.006 : b.h; return M(x, rad(x) + h, cos(a) * s0, sin(a) * s1); }, s, tone(s), W, H, p => [p[0], 0, 0], true, true);
        }
      },

      tube(o) {
        let p = o.pts; if (o.circle) { const [c, R] = o.circle; p = steps(0, 1, 8).slice(0, 8).map(t => [c[0] + R * cos(t * TAU), c[1], c[2] + R * sin(t * TAU)]); }
        const n = p.length, k = close ? 5 : n < 4 ? 3 : 2, get = i => o.closed ? p[(i + n) % n] : i < 0 ? sub(mul(p[0], 2), p[1]) : i >= n ? sub(mul(p[n - 1], 2), p[n - 2]) : p[i], line = [];
        for (let i = 0; i < (o.closed ? n : n - 1); i++) for (let j = 0; j < (n === 2 ? 1 : k); j++) { const t = j / (n === 2 ? 1 : k), [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]; line.push([0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } if (!o.closed) line.push(p[n - 1]);
        const L = line.length, s = style(o.m), t = tone(s), seg = close ? 10 : 5, r = [].concat(o.r), rad = i => lerp(r[0], r[r.length - 1], i / (L - 1)), rows = []; let ref = [0, 1, 0.01];
        const ringAt = (c, d, R, lean) => { ref = norm(sub(ref, mul(d, dot(ref, d)))); const x = ref, y = cross(d, x); return steps(0, seg, seg).map(j => { const a = j * TAU / seg, e = add(mul(x, cos(a) * (o.flat || 1)), mul(y, sin(a))); return V(add(c, mul(e, R)), add(mul(e, 1 - abs(lean)), mul(d, lean)), s, t); }); };
        for (let i = 0; i < L; i++) { const d = norm(sub(line[o.closed ? (i + 1) % L : min(L - 1, i + 1)], line[o.closed ? (i + L - 1) % L : max(0, i - 1)])), R = rad(i); if (!o.closed && i === 0) rows.push(ringAt(sub(line[0], mul(d, R * 0.7)), d, R * 0.45, -0.8)); rows.push(ringAt(line[i], d, R, 0)); if (!o.closed && i === L - 1) rows.push(ringAt(add(line[i], mul(d, R * 0.7)), d, R * 0.45, 0.8)); }
        if (o.closed) rows.push(rows[0]); for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < seg; j++) quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
        if (!o.closed) for (const q of [rows[0], rows[rows.length - 1]]) for (let j = 1; j + 1 < seg; j++) tri(q[0], q[j], q[j + 1]);
      },

      studs(o) { for (const [x, q] of o.pts) rivet(hull.P(x, q, 1), hull.nor(x, q, 1), o.r, style(o.m)); },

      dome(o) {
        const [rx, ry, rz] = o.r, n = close ? 9 : 5; PART.lathe({ m: o.m, axis: 'y', sq: [rx, rz], seg: close ? 36 : 16, prof: steps(0, 90, n).map(a => [ry * sin(a * RAD), cos(a * RAD)]) });
        for (let i = 0; i < (o.ribs || 0); i++) { const f = i * PI / o.ribs; PART.tube({ m: o.rim, r: 0.0125, pts: steps(-90, 90, 6).map(a => [rx * 1.01 * cos(f) * sin(a * RAD), ry * 1.02 * cos(a * RAD), rz * 1.01 * sin(f) * sin(a * RAD)]) }); }
        PART.tube({ m: o.rim, closed: 1, r: 0.018, pts: steps(0, 360, 10).slice(0, 10).map(a => [rx * 1.03 * cos(a * RAD), 0.005, rz * 1.03 * sin(a * RAD)]) });
      },

      engine(o) {
        const { r, len: l } = o, w = o.waist, bell = o.shell || F.bell; jets.push({ p: put(T, [0, 0, 0]), r: r * 0.86, small: o.small ? 1 : 0 });
        PART.lathe({ m: bell, flute: o.flute && [o.flute, w ? 0.1 : 0.16], prof: [[l * 0.5, 0, 'jet'], [l * 0.48, r * 0.6, 'jetwall'], [0, r * 0.84, o.lip || bell], [0, r], ...(o.lip ? [[r * 0.34, r * 1.02, bell]] : []), ...(w ? [[l * 0.3, r * lerp(1, w, 0.55)], [l * 0.62, r * w], [l * 0.66, r * w * 1.18], [l, r * w * 1.1]] : [[l * 0.4, r * 1.04, bell], [l, r * 1.1]])] });
      },

      gun(o) {
        const fire = p => muz.push(put(T, p)), barrel = (m, x, l, r, tip) => { back = 1; PART.lathe({ m, prof: [[x - 0.01, 0], [x - 0.01, r * 1.25], [x + 0.012, r * 1.25], [x + 0.014, r], [x + l - 0.024, r, tip || m], [x + l - 0.022, r * 1.35, tip || m], [x + l, r * 1.3, tip || m], [x + l, r * 0.7, 'hole'], [x + l - 0.02, 0]], seg: close ? 12 : 6 }); back = 0; };
        const shift = (y, z, f) => { const t = T; T = join(T, { ...ID, O: [0, y, z] }); f(); T = t; };
        if (o.kind === 'twin') {
          const { r, len: l } = o; PART.lathe({ m: 'hull2', prof: [[0, 0, 'dark'], [0, r * 0.8, 'dark'], [l * 0.12, r * 0.95], [l * 0.2, r, 'trim'], [l * 0.32, r * 1.03, 'hull2'], [l * 0.34, r * 0.98], [l * 0.62, r * 0.98, 'trim'], [l * 0.74, r * 0.94, 'dark'], [l, r * 0.62, 'dark'], [l, 0]] });
          for (const s of [-1, 1]) shift(0, s * o.gap, () => { PART.lathe({ m: 'trim', prof: [[l * 0.9, 0.018], [l + 0.028, 0.017], [l + 0.03, 0]], seg: close ? 12 : 6 }); barrel('steel', l + 0.02, o.bar - 0.02, 0.0105, o.tip); fire([l + o.bar, 0, 0]); });
        } else if (o.kind === 'turret') { PART.lathe({ m: 'steel', prof: [[-0.02, 0.03, 'dark'], [0.02, 0.027], [0.05, 0.018], [0.052, 0]], seg: close ? 14 : 7 }); barrel('steel', 0.03, o.len, 0.0115, 'silver'); fire([0.03 + o.len, 0, 0]); }
        else if (o.kind === 'tool') {
          PART.lathe({ m: 'belly', axis: 'y', prof: [[-0.1, 0.045, 'trim'], [-0.055, 0.042, 'trim'], [-0.05, 0.02], [0, 0.018], [0, 0]] }); PART.plate({ m: 'steel', y: [-0.012, 0.045], b: 0.009, shape: box(-0.03, 0.062, -0.026, 0.026) }); PART.lathe({ m: 'steel', prof: [[-0.052, 0], [-0.052, 0.014], [-0.03, 0.016], [-0.028, 0]] });
          shift(0.017, 0, () => { barrel('trim', 0.06, 0.105, 0.0125); PART.lathe({ m: 'trim', prof: [[0.06, 0.023], [0.095, 0.021], [0.1, 0.013], [0.101, 0]] }); fire([0.165, 0, 0]); });
        } else if (o.kind === 'lance') { PART.lathe({ m: 'steel', prof: [[0, 0], [0.002, 0.013], [0.07, 0.015, 'trim'], [0.075, 0.021, 'trim'], [0.1, 0.021, 'trim'], [0.103, 0.014], [0.14, 0.015, 'hull2'], [0.145, 0.019, 'hull2'], [0.162, 0.019, 'hull2'], [0.166, 0.013], [0.2, 0.013], [0.202, 0]], seg: close ? 14 : 7 }); PART.tube({ m: 'dark', r: 0.012, pts: [[0.09, 0, 0], [0.06, 0.02, -0.07]] }); back = 1; PART.lathe({ m: 'steel', prof: [[0.18, 0.012], [0.212, 0.013, 'cyan'], [0.236, 0.014, 'cyan'], [0.24, 0]], seg: close ? 12 : 6 }); back = 0; fire([0.24, 0, 0]); }
        else if (o.kind === 'cannon') { back = 0.6; PART.lathe({ m: 'steel', prof: [[0.0, 0], [0.0, 0.05, 'dark'], [0.0, 0.066], [0.03, 0.062], [0.05, 0.052], [0.11, 0.053], [0.112, 0.07, 'dark'], [0.16, 0.07, 'dark'], [0.162, 0.055], [0.23, 0.056], [0.232, 0.076, 'trim'], [0.29, 0.076, 'trim'], [0.292, 0.056], [0.375, 0.056], [0.377, 0.071, 'dark'], [0.42, 0.071, 'dark'], [0.422, 0.056], [0.5, 0.066], [0.585, 0.086], [0.61, 0.09], [0.612, 0.066, 'hole'], [0.45, 0.045, 'hole'], [0.449, 0]] }); for (const x of [0.136, 0.262, 0.4]) for (const a of close ? [-70, -25, 20, 65] : [-40, 25]) rivet([x, 0.074 * cos(a * RAD), 0.074 * sin(a * RAD)], [0, cos(a * RAD), sin(a * RAD)], 0.0085, style('trim')); back = 0; fire([0.62, 0, 0]); }
        else throw Error(def.id + ': no gun ' + o.kind);
      },
    };
    function rivet(p, n, r, s) { const x = norm(cross(n, abs(n[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0])), y = cross(n, x), seg = close ? 8 : 5, ring = (k, h, l) => steps(0, seg - 1, seg - 1).map(j => { const a = j * TAU / seg, e = add(mul(x, cos(a)), mul(y, sin(a))); return V(add(p, add(mul(e, r * k), mul(n, h * r))), add(mul(e, 1 - l), mul(n, l)), s, 1); }), A = ring(1, -0.1, 0.25), t = V(add(p, mul(n, r * 0.62)), n, s, 1), B = close ? ring(0.72, 0.42, 0.6) : A; for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (close) quad(A[j], A[k], B[k], B[j]); tri(B[j], B[k], t); } }

    for (const [type, o] of def.parts) {
      if (o.fine && !close) continue; if (!PART[type]) throw Error(def.id + ': no part ' + type); const rep = o.repeat || [1, 0, 0, 0];
      for (const side of o.sym ? [1, -1] : [1]) for (let i = 0; i < rep[0]; i++) {
        T = side > 0 ? ID : { ...ID, Z: [0, 0, -1] }; const d = mul(rep.slice(1), i);
        if (o.on) { const [x, q, h] = add(o.on, d), n = hull.nor(x, q, 1), X = norm(sub(hull.P(x + 0.01, q, 1), hull.P(x - 0.01, q, 1))); T = join(T, { X, Y: n, Z: cross(X, n), O: add(hull.P(x, q, 1), mul(n, h || 0)) }); }
        if (o.at) T = join(T, { ...ID, O: add(o.at, d) }); if (o.rot) T = join(T, turn(o.rot)); PART[type](o);
      }
    }
    return { pos, nrm, col, mat, cell, lit, idx, jets, muz };
  }

  // Split long edges so that baked occlusion has somewhere to live. An edge is split by its length alone, so both sides agree.
  function refine(m, L) {
    const A = [['pos', 3], ['nrm', 3], ['col', 4], ['mat', 4], ['cell', 4], ['lit', 4]];
    for (let pass = 0; pass < 4; pass++) {
      const mids = new Map(), out = [], P = m.pos, mid = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a, got = mids.get(k); if (got !== undefined) return got; const i = P.length / 3; for (const [n, w] of A) for (let c = 0; c < w; c++) m[n].push((m[n][a * w + c] + m[n][b * w + c]) / 2); mids.set(k, i); return i; }, long = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > L;
      for (let i = 0; i < m.idx.length; i += 3) { let a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2], x = long(a, b), y = long(b, c), z = long(c, a); const n = x + y + z; if (!n) { out.push(a, b, c); continue; } if (n === 3) { const p = mid(a, b), q = mid(b, c), r = mid(c, a); out.push(a, p, r, p, b, q, r, q, c, p, q, r); continue; }
        while (!(x && !z)) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; } const p = mid(a, b); if (n === 1) out.push(a, p, c, p, b, c); else { const q = mid(b, c); out.push(p, b, q, a, p, q, a, q, c); } }
      if (!mids.size) break; m.idx = out;
    }
  }

  // One ship's mesh, a step at a time: shape, then occlusion from 48 directions by small depth pictures made on the CPU.
  function* make(def, close) {
    const m = kit(def, close); yield; refine(m, close ? 0.075 : 0.13); yield;
    const P = m.pos, N = m.nrm, I = m.idx, n = P.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], q = cross(u, v); if (q[0] * (N[a] + N[b] + N[c]) + q[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + q[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    for (let i = 0; i < n; i++) { const l = hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) { N[i * 3 + a] /= l; lo[a] = min(lo[a], P[i * 3 + a]); hi[a] = max(hi[a], P[i * 3 + a]); } }
    const mid = mul(add(lo, hi), 0.5); let R = 0; for (let i = 0; i < n; i++) R = max(R, hypot(P[i * 3] - mid[0], P[i * 3 + 1] - mid[1], P[i * 3 + 2] - mid[2]));
    const D = 48, S = close ? 160 : 112, Z = new Float32Array(S * S), sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n), sum = new Float32Array(n), wt = new Float32Array(n), kr = (S / 2 - 2) / R, bias = 2.4 / kr, golden = PI * (3 - sqrt(5));
    for (let d = 0; d < D; d++) {
      const y = 1 - 2 * (d + 0.5) / D, r = sqrt(1 - y * y), dir = [r * cos(d * golden), y, r * sin(d * golden)], u = norm(cross(abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], dir)), v = cross(dir, u); Z.fill(-9);
      for (let i = 0; i < n; i++) { const a = P[i * 3] - mid[0], b = P[i * 3 + 1] - mid[1], c = P[i * 3 + 2] - mid[2]; sx[i] = (a * u[0] + b * u[1] + c * u[2]) * kr + S / 2; sy[i] = (a * v[0] + b * v[1] + c * v[2]) * kr + S / 2; sz[i] = a * dir[0] + b * dir[1] + c * dir[2]; }
      for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], x0 = sx[a], y0 = sy[a], x1 = sx[b] - x0, y1 = sy[b] - y0, x2 = sx[c] - x0, y2 = sy[c] - y0, det = x1 * y2 - x2 * y1; if (det < 1e-4 && det > -1e-4) continue; const xa = ceil(min(0, x1, x2) + x0 - 0.5), xb = floor(max(0, x1, x2) + x0 - 0.5), ya = ceil(min(0, y1, y2) + y0 - 0.5), yb = floor(max(0, y1, y2) + y0 - 0.5), z0 = sz[a], z1 = sz[b] - z0, z2 = sz[c] - z0;
        for (let q = ya; q <= yb; q++) for (let p = xa; p <= xb; p++) { const X = p + 0.5 - x0, Y = q + 0.5 - y0, s = (X * y2 - x2 * Y) / det, t = (x1 * Y - X * y1) / det; if (s < 0 || t < 0 || s + t > 1) continue; const z = z0 + s * z1 + t * z2, k = q * S + p; if (z > Z[k]) Z[k] = z; } }
      for (let i = 0; i < n; i++) { const c = N[i * 3] * dir[0] + N[i * 3 + 1] * dir[1] + N[i * 3 + 2] * dir[2]; if (c < 0.02) continue; const k = floor(sy[i] + (N[i * 3] * v[0] + N[i * 3 + 1] * v[1] + N[i * 3 + 2] * v[2]) * 1.2) * S + floor(sx[i] + (N[i * 3] * u[0] + N[i * 3 + 1] * u[1] + N[i * 3 + 2] * u[2]) * 1.2); wt[i] += c; if (sz[i] + bias > Z[k]) sum[i] += c; }
      if (d % 4 === 3) yield;
    }
    // light that flames and muzzles throw on the hull, and the places where damage shows
    const rand = rnd(def.id.length * 131 + def.parts.length), glow = (list, i, r, dx) => { let s = 0; for (const q of list) { const p = q.p || q, d = [p[0] + dx - P[i * 3], p[1] + 0.02 - P[i * 3 + 1], p[2] - P[i * 3 + 2]], l = hypot(...d) || 1, c = (d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2]) / l; s += max(0, c * 0.8 + 0.2) / (1 + l * l / (r * r)); } return min(1, s); }, hurt = [];
    for (let i = 0; i < n; i++) { m.col[i * 4 + 3] = pow(wt[i] ? sum[i] / wt[i] : 1, 1.5); m.lit[i * 4] = glow(m.jets, i, 0.09, -0.07); m.lit[i * 4 + 1] = glow(m.muz, i, 0.08, 0.03); }
    for (let k = 0; k < 4000 && hurt.length < 5; k++) { const i = floor(rand() * n), kind = round(m.mat[i * 4 + 1] * 15); if (N[i * 3 + 1] < 0.6 || m.col[i * 4 + 3] < 0.7 || (kind !== 0 && kind !== 6) || hurt.some(h => hypot(h[0] - P[i * 3], h[2] - P[i * 3 + 2]) < 0.24)) continue; hurt.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); } while (hurt.length < 5) hurt.push([9, 9, 9]);
    // shield: the hull's outline seen from above, grown and domed
    const M = 64, far = steps(0, M - 1, M - 1).map(k => { const c = cos(k * TAU / M), s = sin(k * TAU / M); let r = 0; for (let i = 0; i < n; i++) r = max(r, (P[i * 3] - mid[0]) * c + (P[i * 3 + 2] - mid[2]) * s); return r; }); let rr = far.map((_, k) => { let r = 9; for (let j = -15; j <= 15; j++) r = min(r, far[(k + j + M) % M] / cos(j * TAU / M)); return r + 0.06; }); for (let t = 0; t < 2; t++) rr = rr.map((v, k) => (rr[(k + M - 1) % M] + 2 * v + rr[(k + 1) % M]) / 4);
    const sp = [], sn = [], si = [], hy = (hi[1] - lo[1]) / 2 + 0.07, rows = 14, at = (j, k) => { const a = j * PI / rows, s = pow(sin(a), 0.72), f = rr[(k + M) % M], t = k * TAU / M; return [mid[0] + f * s * cos(t), mid[1] + hy * cos(a), mid[2] + f * s * sin(t)]; };
    for (let j = 0; j <= rows; j++) for (let k = 0; k < M; k++) { const e = min(j + 0.3, rows - 0.01), f = max(j - 0.3, 0.01), q = at(clamp(j, 0.01, rows - 0.01), k), nn = norm(cross(sub(at(clamp(j, 0.4, rows - 0.4), k + 1), at(clamp(j, 0.4, rows - 0.4), k - 1)), sub(at(e, k), at(f, k)))), o = dot(nn, sub(q, mid)) < 0 ? -1 : 1; sp.push(...q); sn.push(...mul(nn, o)); if (j < rows) { const a = j * M + k, b = j * M + (k + 1) % M; si.push(a, b, a + M, b, b + M, a + M); } }
    return { pos: new Float32Array(P), nrm: new Int8Array(N.map(v => round(v * 127))), col: new Uint8Array(m.col.map(v => round(v * 255))), mat: new Uint8Array(m.mat.map(v => round(v * 255))), cell: new Float32Array(m.cell), lit: new Uint8Array(m.lit.map(v => round(v * 255))), idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), ball: [...mid, R * 1.04], lo, hi, jets: m.jets, muz: m.muz, hurt, shield: { pos: new Float32Array(sp), nrm: new Float32Array(sn), idx: new Uint16Array(si) } };
  }

  // ── drawing ─────────────────────────────────────────────────────────────
  // Per frame: one pass of depth from the key light (a small square per ship), then one pass that draws every ship
  // into its own rectangle of the shared canvas, flames and flashes last. The result is copied once into a 2D canvas.
  const v3 = a => `vec3(${a.map(v => v.toFixed(5)).join(',')})`, LU = norm(cross([0, 1, 0], KEY)), LV = cross(KEY, LU), SHADOW = 2048;
  const HEAD = `uniform mat3 uR; uniform vec3 uC; uniform vec4 uCell; uniform vec2 uAtlas; uniform float uShear; uniform float uRecoil; uniform vec4 uBall; uniform vec4 uSh;
    vec4 place(vec3 v) { float s = uCell.z / (1.0 - v.z * uCell.w); return vec4((vec2(v.x, v.y + uShear * v.z) * s + uCell.xy) / uAtlas * 2.0 - 1.0, -v.z * 0.3, 1.0); }`;
  const VERT = `${HEAD} attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aCell; attribute vec4 aLit; varying vec3 vN; varying vec3 vL; varying vec4 vC; varying vec4 vM; varying vec4 vP; varying vec4 vG; varying vec3 vS;
    void main() { vec3 p = position; p.x -= aLit.z * uRecoil; vN = uR * normal; vL = position; vC = aCol; vM = aMat; vP = aCell; vG = aLit; gl_Position = place(uR * (p - uC));
      vec3 q = uR * (p - uBall.xyz) / uBall.w + vN * 0.012; vS = vec3((uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z) * 0.5 + 0.5, 0.5 - 0.5 * dot(q, ${v3(KEY)}) - 0.004); }`;
  const VERT_D = `${HEAD} attribute vec4 aLit; void main() { vec3 p = position; p.x -= aLit.z * uRecoil; vec3 q = uR * (p - uBall.xyz) / uBall.w; gl_Position = vec4(uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z, -dot(q, ${v3(KEY)}), 1.0); }`;
  const NOISE = `float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  const FRAG = `precision highp sampler2DShadow;
    uniform sampler2DShadow uDepth; uniform vec3 uV; uniform float uPx; uniform float uT; uniform vec3 uJet; uniform float uPower; uniform vec4 uFlash; uniform float uShield; uniform float uDamage; uniform vec3 uHurt[5]; uniform vec4 uSh; uniform vec4 uBall;
    varying vec3 vN; varying vec3 vL; varying vec4 vC; varying vec4 vM; varying vec4 vP; varying vec4 vG; varying vec3 vS;
    ${NOISE}
    const vec3 L = ${v3(KEY)};
    float shade() { float r = (0.014 + 0.6 * uPx) / uBall.w * uSh.z * 0.5, a = 0.0; for (int i = 0; i < TAPS; i++) { float t = float(i) * 2.4 + 0.7; a += texture(uDepth, vec3(vS.xy + vec2(cos(t), sin(t)) * r * sqrt((float(i) + 0.5) / float(TAPS)), vS.z)); } return a / float(TAPS); }
    vec3 room(vec3 r) {                                              // what shiny metal sees: dark below, a big warm lamp, a violet nebula
      vec3 c = mix(vec3(0.05, 0.05, 0.09), vec3(0.33, 0.35, 0.42), smoothstep(-0.5, 0.95, dot(r, vec3(-0.2, 0.62, 0.62)))); c += vec3(1.7, 1.5, 1.2) * smoothstep(0.80, 0.97, dot(r, L));
      return c + vec3(0.20, 0.18, 0.40) * smoothstep(0.45, 0.95, dot(r, ${v3(norm([0.8, -0.5, 0.25]))})); }
    void main() {
      float kind = floor(vM.y * 15.0 + 0.5), gl = vM.x, wear = vM.z, b = 0.0, line = 0.0, lip = 0.0; vec3 n0 = normalize(vN), n = n0, col = vC.rgb;
      float mid = vn(vL * 17.0), fine = FINE, big = BIG;                // the far version leaves out what is smaller than a pixel
      if (vP.z > 0.0) {                                              // panel: groove, rolled edge, bolts. Line width follows the size on screen
        vec2 e = min(vP.xy, vP.zw - vP.xy); float d = min(e.x, e.y), g = max(0.0042, uPx * 0.42), soft = max(uPx * 0.8, 0.002);
        if (kind == 5.0) { line = (1.0 - smoothstep(g, g + soft, d)) * 0.6; vec2 q = vP.xy; float along = e.x < e.y ? q.y : q.x; float st = smoothstep(0.35, 0.22, abs(fract(along / 0.022) - 0.5)) * smoothstep(0.017, 0.014, d); if (uPx < 0.006) line = max(line, st * 0.85); }
        else { line = 1.0 - smoothstep(g * 0.6, g * 0.6 + soft, d); lip = smoothstep(g * 0.6, g + soft, d) * (1.0 - smoothstep(g * 2.2 + soft, g * 4.0 + soft, d)); b += smoothstep(0.0, 0.016, d) * 0.55 * smoothstep(0.02, 0.006, uPx); }
        if (vG.w > 0.5 && uPx < 0.011) { vec2 cnt = max(vec2(1.0), floor(vP.zw / 0.052)), sp = vP.zw / cnt, near = (floor(vP.xy / sp) + 0.5) * sp, at = vec2(e.x < e.y ? (vP.x < vP.z * 0.5 ? 0.0155 : vP.z - 0.0155) : near.x, e.x < e.y ? near.y : (vP.y < vP.w * 0.5 ? 0.0155 : vP.w - 0.0155)); float r = length(vP.xy - at) / 0.0058; b += sqrt(max(0.0, 1.0 - r * r)) * 0.55; line = max(line, smoothstep(0.7, 1.0, r) * (1.0 - smoothstep(1.0, 1.0 + 0.5 + uPx * 80.0, r)) * 0.5); col = mix(col, col * 1.15 + 0.03, 1.0 - smoothstep(0.8, 1.0, r)); }
      }
      if (kind == 0.0) { col *= 0.93 + 0.09 * big + 0.06 * mid; b += fine * 0.05 + mid * 0.10; float chip = smoothstep(0.66, 0.74, mid * 0.62 + fine * 0.22 + lip * 0.24) * wear; col = mix(col, vec3(0.62, 0.58, 0.55), chip * 0.30); col = mix(col, col * vec3(0.62, 0.55, 0.52), smoothstep(0.52, 0.86, vn(vL * vec3(7.0, 11.0, 13.0) + 4.0)) * wear * 0.42); }
      else if (kind == 1.0) { col *= 0.88 + 0.2 * mid; b += fine * 0.05; }
      else if (kind == 5.0) { b += vn(vL * vec3(150.0, 60.0, 150.0)) * 0.10; col *= 0.9 + 0.16 * mid; }
      else if (kind == 6.0) { float dent = vn(vL * 11.0 + 2.0) * 0.7 + mid * 0.45; float near = smoothstep(0.011, 0.003, uPx); b += dent * 1.9 * near; col *= mix(0.80, 0.46 + 0.86 * dent * dent + 0.16 * fine, 0.35 + 0.65 * near); float r = smoothstep(0.55, 0.72, vn(vL * 9.0 + 7.0) * 0.75 + fine * 0.3) * wear; col = mix(col, vec3(0.70, 0.34, 0.16), r * 0.42); col = mix(col, col * 0.45, smoothstep(0.62, 0.8, vn(vL * 6.0 + 13.0) * 0.8 + fine * 0.2) * wear * 0.6); }
      else if (kind == 7.0) b += mid * 0.05;
      float burn = 0.0, ember = 0.0;
      if (uDamage > 0.0 && kind < 9.0) for (int i = 0; i < 5; i++) { float on = smoothstep(float(i) * 0.19, float(i) * 0.19 + 0.16, uDamage); if (on <= 0.0) continue; float r = length((vL - uHurt[i]) * vec3(1.0, 0.7, 1.0)) / (0.085 + 0.075 * on) + (vn(vL * 26.0 + float(i) * 9.0) - 0.5) * 0.75; burn = max(burn, (1.0 - smoothstep(0.55, 1.15, r)) * on); ember = max(ember, smoothstep(0.22, 0.31, r) * (1.0 - smoothstep(0.31, 0.42, r)) * on * (0.35 + 0.65 * vn(vL * 40.0 + uT * 0.6))); b -= (1.0 - smoothstep(0.2, 0.36, r)) * on * 0.8; line = max(line, (1.0 - smoothstep(0.22, 0.34, r)) * on); }
      if (BUMP && kind != 3.0 && kind != 4.0) {                      // bump: height b in hundredths of a unit
        vec3 dx = dFdx(vL), dy = dFdy(vL), m = normalize(cross(dx, dy)); vec3 r1 = cross(dy, m), r2 = cross(m, dx); float det = dot(dx, r1); vec3 g = (dFdx(b) * r1 + dFdy(b) * r2) * 0.01 / (abs(det) < 1e-9 ? 1e-9 : det); g *= min(1.0, 0.8 / max(length(g), 1e-4)); n = normalize(n0 - ROT * g); }
      vec3 alb = pow(clamp(col, 0.0, 1.0), vec3(2.2)); alb *= 1.0 - 0.72 * line; alb = mix(alb, alb * 1.3 + 0.03, lip * 0.5); alb = mix(alb, vec3(0.016, 0.013, 0.014), burn * 0.93);
      float ao = vC.a * (1.0 - 0.35 * line), nl = dot(n, L), sh = shade(), k = smoothstep(-0.20, 0.95, nl) * mix(0.06, 1.0, sh), nv = max(dot(n, uV), 0.0), fr = pow(1.0 - nv, 3.0), up = 0.5 + 0.5 * dot(n, vec3(0.0, 0.55, 0.835)), sp = mix(0.2, 1.0, sh) * ao;
      vec3 amb = mix(vec3(0.08, 0.06, 0.10), vec3(0.21, 0.22, 0.28), up) * mix(vec3(ao), vec3(sqrt(ao), ao, ao * 0.96), 0.45);
      vec3 rim = vec3(0.30, 0.34, 0.62) * smoothstep(0.1, 0.9, dot(n, ${v3(norm([0.72, -0.62, 0.2]))})) * (0.35 + 0.65 * ao);
      vec3 c, R = reflect(-uV, n); float nh = max(dot(n, normalize(L + uV)), 0.0);
      if (kind == 1.0 || kind == 6.0) { float m = (kind == 1.0 ? 1.0 : 0.42) * (1.0 - burn); vec3 cm = alb * (room(R) * mix(0.7, 1.3, gl) * mix(0.45, 1.0, sh) * ao + amb * 0.6 + k * vec3(0.70, 0.62, 0.50)); vec3 cp = alb * (k * vec3(1.32, 1.18, 0.97) + amb); c = mix(cp, cm, m) + pow(nh, mix(14.0, 90.0, gl)) * mix(0.08, 0.5, gl) * sp * vec3(1.0, 0.95, 0.86); }
      else if (kind == 2.0) { float core = pow(nv, 1.5), glow = smoothstep(0.30, 0.95, core * (0.55 + 0.75 * vn(vL * 15.0 + vec3(0.0, uT * 0.25, 2.0)))); c = mix(alb * vec3(0.30, 0.17, 0.16), alb * 1.25 + pow(alb, vec3(0.5)) * 0.16, glow); c = mix(c * (1.0 - 0.5 * uDamage), room(R) * 0.8, 0.14 + 0.6 * fr); c += pow(nh, 220.0) * 1.6 * sh + smoothstep(0.86, 0.9, dot(R, normalize(vec3(-0.75, 0.5, 0.45)))) * 0.16; }
      else if (kind == 7.0) { c = alb * (k * vec3(1.3, 1.25, 1.25) + amb * 0.9) + alb * pow(alb, vec3(0.35)) * (0.5 + 0.4 * vn(vL * 9.0 + uT * 0.12)) + room(R) * (0.10 + 0.4 * fr) * ao + pow(nh, 60.0) * 0.6 * sp; }
      else if (kind == 8.0) c = alb * 0.25 * ao;
      else c = alb * (k * vec3(1.32, 1.18, 0.97) * mix(ao, 1.0, 0.25) + amb) + (pow(nh, mix(10.0, 95.0, gl)) * mix(0.035, 0.75, gl * gl) + pow(nh, 5.0) * 0.045) * sp * vec3(1.0, 0.96, 0.9) * (1.0 - burn);
      c += fr * (0.05 + 0.2 * smoothstep(-0.1, 0.8, n.y)) * mix(vec3(0.85, 0.92, 1.0), alb * 2.2, 0.5) * ao + rim * (alb * 1.1 + 0.05);
      c += alb * uJet * vG.x * uPower * 2.6 + (alb + 0.02) * uFlash.rgb * vG.y * uFlash.a * 3.4;
      if (kind == 3.0) { float alive = uDamage > 0.3 ? step(uDamage * 0.75 - 0.15, vn(vec3(floor(uT * 9.0), floor(vL.xz * 7.0)))) : 1.0; c = mix(alb * 0.25, pow(vC.rgb, vec3(2.2)) * (0.75 + 0.4 * nv) + 0.02, 0.15 + 0.85 * alive); }
      if (kind == 4.0) c = mix(uJet * (0.35 + 0.9 * uPower), vec3(1.0), 0.45 * gl * min(1.0, uPower)) * mix(0.35, 1.4, gl) + 0.02;
      c += vec3(1.0, 0.34, 0.06) * ember * (0.8 + 0.7 * sin(uT * 7.0 + vL.x * 30.0)) * 0.9;
      if (uShield > 0.0) { float z = abs(vn(vL * 7.0 + vec3(0.0, uT * 3.0, uT * 1.7)) - 0.5); c = mix(c, c * 0.55 + vec3(0.10, 0.38, 0.80) * (0.35 + 0.65 * k) , uShield * 0.42) + vec3(0.35, 0.8, 1.0) * uShield * (fr * 1.1 + smoothstep(0.035, 0.0, z) * 0.7); }
      c = c / (1.0 + max(c - 0.72, 0.0) * 0.55); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
    }`.replace('n0 - ROT * g', 'n0 - uR * g').replace('uniform vec3 uV;', 'uniform vec3 uV; uniform mat3 uR;');
  // Shield bubble: bright at the rim, cells that light up where the hit landed, a ring running out from it.
  const FRAG_S = `uniform float uShield; uniform float uT; uniform vec3 uV; uniform vec4 uHit; varying vec3 vN; varying vec3 vL; ${NOISE}
    float hexes(vec2 p) { p *= 13.0; vec2 s = vec2(1.0, 1.732), a = mod(p, s) - s * 0.5, b = mod(p + s * 0.5, s) - s * 0.5, g = abs(dot(a, a) < dot(b, b) ? a : b); return smoothstep(0.40, 0.49, max(g.x, dot(g, normalize(s)))); }
    void main() { float nv = abs(dot(normalize(vN), uV)), fr = pow(1.0 - nv, 2.2), d = distance(vL.xz, uHit.xy), age = 1.0 - uShield, near = exp(-d * d * 7.0), ring = smoothstep(0.12, 0.0, abs(d - age * 1.7)) * (1.0 - age);
      float a = uShield * (fr * 0.95 + 0.03 + hexes(vL.xz) * (0.07 + 0.7 * near + 0.45 * ring) + near * 0.30 + ring * 0.25) * (0.85 + 0.3 * vn(vL * 6.0 + uT * 2.0)); a = clamp(a, 0.0, 0.95); vec3 c = mix(vec3(0.16, 0.55, 1.0), vec3(0.85, 0.98, 1.0), clamp(fr * fr * 0.8 + near * 0.6 + ring * 0.4, 0.0, 1.0)); gl_FragColor = vec4(c * a, a * max(max(c.r, c.g), c.b)); }`;
  const VERT_S = `${HEAD} varying vec3 vN; varying vec3 vL; void main() { vN = uR * normal; vL = position; gl_Position = place(uR * (position - uC)); }`;
  // Flames, flashes and smoke: flat pictures that always face the viewer, all ships in one mesh.
  // aQ = u, v, type, seed + time; aA colour and strength; aB second colour and a free number.
  const VERT_F = 'attribute vec4 aQ; attribute vec4 aA; attribute vec4 aB; uniform vec2 uAtlas; varying vec4 vQ; varying vec4 vA; varying vec4 vB; void main() { vQ = aQ; vA = aA; vB = aB; gl_Position = vec4(position.xy / uAtlas * 2.0 - 1.0, -position.z * 0.3, 1.0); }';
  const FRAG_F = `varying vec4 vQ; varying vec4 vA; varying vec4 vB; ${NOISE}
    void main() { float x = vQ.x, y = vQ.y, ty = vQ.z, t = vQ.w, a = 0.0; vec3 c = vA.rgb;
      if (ty < 0.5) {                                                // flame: x 0 nozzle to 1 tip, y -1..1
        float push = vB.w, n = vn(vec3(x * 3.2 - t * 9.0, y * 1.6 + t, t * 0.7)) - 0.5, m = vn(vec3(x * 7.0 - t * 15.0, y * 3.0, t)) - 0.5; y += (n * 0.62 + m * 0.28) * x * 0.8;
        float w = 0.66 * pow(max(0.0, 1.0 - x), 0.55) * (0.78 + 0.5 * sin(min(1.0, x * 1.9) * 3.14159)), d = abs(y) / max(w, 0.001), body = (1.0 - smoothstep(0.62, 1.0, d)) * (1.0 - smoothstep(0.80, 1.0, x + n * 0.25)), mid = 1.0 - smoothstep(0.35, 0.72, d + x * 0.62), core = 1.0 - smoothstep(0.15, 0.55, d + x * 1.25);
        core += push * 0.5 * smoothstep(0.55, 1.0, sin(x * 26.0 - 1.0)) * (1.0 - smoothstep(0.1, 0.55, d)) * (1.0 - x);
        c = mix(vB.rgb, mix(vB.rgb, vA.rgb, 0.62) + 0.04, mid); c = mix(c, vA.rgb * 0.75 + 0.27, clamp(core, 0.0, 1.0)); a = clamp(body * (0.55 + 0.45 * mid + core), 0.0, 1.0) * vA.a; }
      else if (ty < 1.5) { float d = length(vQ.xy); a = pow(max(0.0, 1.0 - d), 2.4) * vA.a; }
      else if (ty < 2.5) { float d = length(vQ.xy), s = exp(-abs(y) * 16.0) * exp(-abs(x) * 3.6) + exp(-abs(x) * 16.0) * exp(-abs(y) * 5.5) * 0.6; a = clamp(s + exp(-d * 7.5) * 1.3, 0.0, 1.0) * (1.0 - smoothstep(0.7, 1.0, d)) * vA.a; c = mix(vA.rgb, vec3(1.0), smoothstep(0.4, 1.0, a)); }
      else if (ty < 3.5) { float age = vB.w, d = length(vQ.xy) / (0.45 + 0.45 * sqrt(age)), n = vn(vec3(vQ.xy * 2.6, t)) * 0.7 + vn(vec3(vQ.xy * 6.0, t + 3.0)) * 0.3; d += (n - 0.5) * 0.95; float heat = 1.0 - smoothstep(0.1, 0.9, d + age * 0.7); c = mix(vB.rgb * 0.5, vB.rgb, heat); c = mix(c, vA.rgb, smoothstep(0.45, 0.85, heat)); a = (1.0 - smoothstep(0.7, 1.0, d)) * (1.0 - smoothstep(0.35, 1.0, age)) * vA.a; }
      else if (ty < 4.5) { float n = vn(vec3(vQ.xy * 1.9, t)) * 0.65 + vn(vec3(vQ.xy * 4.7, t * 1.3)) * 0.35, d = length(vQ.xy) + (n - 0.5) * 0.7, l = clamp(dot(normalize(vec3(vQ.xy, 0.75)), vec3(-0.55, 0.6, 0.55)) * 0.6 + 0.45 + (n - 0.5) * 0.5, 0.0, 1.0); c = vA.rgb * (0.4 + 0.85 * l) + vB.rgb * vB.w * smoothstep(0.55, 0.1, d); a = (1.0 - smoothstep(0.62, 0.95, d)) * vA.a; gl_FragColor = vec4(c * a, a); return; }
      else { float w = (1.0 - smoothstep(0.0, 1.0, abs(y))) * smoothstep(0.0, 0.06, x) * pow(max(0.0, 1.0 - x), 0.7); a = clamp(w * 1.4, 0.0, 1.0) * vA.a; c = mix(vA.rgb, vec3(1.0), smoothstep(0.45, 1.0, w)); }
      gl_FragColor = vec4(c * a, a * max(max(c.r, c.g), max(c.b, 0.001))); }`;

  let gpu = null; const cache = {}, jobs = {}, key = (id, close) => id + (close ? '+' : '');
  const available = () => typeof CharRig !== 'undefined' && CharRig.available();
  function open() {
    const r = available() ? CharRig.renderer() : null; if (!r) return null; if (gpu) return gpu;
    const depth = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth, format: THREE.RedFormat }), U = v => ({ value: v });
    const u = { uDepth: U(depth), uR: U([1, 0, 0, 0, 1, 0, 0, 0, 1]), uC: U([0, 0, 0]), uCell: U([0, 0, 1, 0]), uAtlas: U([1, 1]), uShear: U(0), uRecoil: U(0), uBall: U([0, 0, 0, 1]), uSh: U([0, 0, 1, 0]), uV: U([0, 0, 1]), uPx: U(0.01), uT: U(0), uJet: U([0, 0, 0]), uPower: U(0), uFlash: U([0, 0, 0, 0]), uShield: U(0), uDamage: U(0), uHurt: U(new Float32Array(15)), uHit: U([0, 0, 0, 0]) };
    const mat = (vertexShader, fragmentShader, o) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, ...o }), veil = { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100 };   // CustomBlending: One, OneMinusSrcAlpha
    const g = gpu = { r, canvas: r.domElement, was: [r.domElement.width, r.domElement.height], rt, u, cam: new THREE.OrthographicCamera(), scene: new THREE.Scene(), lit: mat(VERT, '#define TAPS 6\n#define BUMP true\n#define FINE vn(vL * 60.0)\n#define BIG vn(vL * 5.0)\n' + FRAG), far: mat(VERT, '#define TAPS 3\n#define BUMP false\n#define FINE 0.5\n#define BIG 0.5\n' + FRAG), deep: mat(VERT_D, 'void main() { gl_FragColor = vec4(1.0); }'), veil: mat(VERT_S, FRAG_S, veil), fx: mat(VERT_F, FRAG_F, { ...veil, side: THREE.DoubleSide }), copy: document.createElement('canvas'), pool: [], frame: 0, fxN: 0 };
    g.ctx = g.copy.getContext('2d'); g.scene.matrixWorldAutoUpdate = false; g.fxMesh = new THREE.Mesh(new THREE.BufferGeometry(), g.fx); g.fxMesh.frustumCulled = false; g.fxMesh.renderOrder = 3; g.scene.add(g.fxMesh); return g;
  }
  // Give the shared canvas back at the size it was found and free the shadow map. Meshes stay; keep() drops those.
  function release() { if (!gpu) return; const g = gpu; gpu = null; g.rt.depthTexture.dispose(); g.rt.dispose(); g.fxMesh.geometry.dispose(); for (const m of [g.lit, g.far, g.deep, g.veil, g.fx]) m.dispose(); g.copy.width = g.copy.height = 0; g.r.setSize(...g.was, false); }
  function keep(ids) { for (const k in cache) if (!ids.includes(k.replace('+', ''))) { cache[k].geo.dispose(); cache[k].bubble.dispose(); delete cache[k]; } for (const k in jobs) delete jobs[k]; }

  function geometry(d) {
    const A = (a, n, q) => new THREE.BufferAttribute(a, n, q), geo = new THREE.BufferGeometry(), bubble = new THREE.BufferGeometry();
    geo.setAttribute('position', A(d.pos, 3)); geo.setAttribute('normal', A(d.nrm, 3, true)); geo.setAttribute('aCol', A(d.col, 4, true)); geo.setAttribute('aMat', A(d.mat, 4, true)); geo.setAttribute('aCell', A(d.cell, 4)); geo.setAttribute('aLit', A(d.lit, 4, true)); geo.setIndex(A(d.idx, 1));
    bubble.setAttribute('position', A(d.shield.pos, 3)); bubble.setAttribute('normal', A(d.shield.nrm, 3)); bubble.setIndex(A(d.shield.idx, 1));
    const bytes = [d.pos, d.nrm, d.col, d.mat, d.cell, d.lit, d.idx, d.shield.pos, d.shield.nrm, d.shield.idx].reduce((s, a) => s + a.byteLength, 0); return { geo, bubble, bytes, tris: d.idx.length / 3, verts: d.pos.length / 3, ball: d.ball, lo: d.lo, hi: d.hi, jets: d.jets, muz: d.muz, hurt: d.hurt };
  }
  function step(id, close, until) { const k = key(id, close); while (!cache[k]) { const j = jobs[k] || (jobs[k] = make(SHIPS[id], close)), r = j.next(); if (r.done) { cache[k] = geometry(r.value); delete jobs[k]; } else if (performance.now() > until) return false; } return true; }
  const prepare = (id, close = false) => { step(id, close, Infinity); return cache[key(id, close)]; }, ready = (id, close = false) => !!cache[key(id, close)];
  function prepareStep(ids, ms = 4, close = false) { const end = performance.now() + ms; let left = 0; for (const id of ids) if (performance.now() > end ? !ready(id, close) : !step(id, close, end)) left++; return left; }

  // ── a ship in flight ────────────────────────────────────────────────────
  const FLASH = { laser: 0.16, cannon: 0.34, missile: 0.55 }; let born = 0;
  class Ship {
    constructor(id, o = {}) {
      if (!SHIPS[id]) throw Error('no ship ' + id); this.def = SHIPS[id]; this.fam = FAMILIES[this.def.family]; this.width = 80; this.heading = 0; this.pitch = PI / 2; this.persp = 0; this.bank = 0; this.nose = 0; this.auto = true;
      this.thrust = 0; this.boost = 0; this.damage = 0; this.shield = 0; this.hitAt = [0.6, 0, 0]; this.shot = null; this.shotAge = 0; this.power = 0; this.push = 0; this.t = born++ * 1.7; this.last = null; this.vb = 0; this.vn = 0; Object.assign(this, o);
    }
    fire(type) { this.shot = type; this.shotAge = 0; }
    hit(angle) { this.shield = 1; const a = (angle === undefined ? this.heading : angle) - this.heading; this.hitAt = [cos(a) * 0.7, sin(a) * 0.45, 0]; }
    advance(dt) {
      this.t += dt; if (this.shot && (this.shotAge += dt / FLASH[this.shot]) >= 1) this.shot = null; this.shield = max(0, this.shield - dt * 1.9);
      const ease = r => 1 - exp(-dt * r); this.power += (this.thrust - this.power) * ease(9); this.push += (this.boost - this.push) * ease(7);
      const rate = this.last === null || dt <= 0 ? 0 : wrap(this.heading - this.last) / dt; this.last = this.heading; if (!this.auto) return;
      // banks into the turn, lifts the nose under power: two springs
      const want = clamp(rate * 0.24, -0.62, 0.62) + 0.025 * sin(this.t * 1.3), lift = 0.05 * this.power + 0.07 * this.push + 0.012 * sin(this.t * 0.9 + 1); for (let i = 0; i < 2; i++) { const h = min(dt, 0.05) / 2; this.vb += ((want - this.bank) * 90 - this.vb * 15) * h; this.bank += this.vb * h; this.vn += ((lift - this.nose) * 60 - this.vn * 13) * h; this.nose += this.vn * h; }
    }
    // Rows of model to view: x right, y up the screen, z to the viewer.
    turnMatrix() {
      const cb = cos(this.bank), sb = sin(this.bank), cn = cos(this.nose), sn = sin(this.nose), ch = cos(this.heading), sh = sin(this.heading), cp = cos(this.pitch), sp = sin(this.pitch);
      const col = ([x, y, z]) => { const y1 = y * cb - z * sb, z1 = y * sb + z * cb, x2 = x * cn - y1 * sn, y2 = x * sn + y1 * cn, a = x2 * ch - z1 * sh, d = x2 * sh + z1 * ch; return [a, y2 * cp - d * sp, d * cp + y2 * sp]; }; return [...col([1, 0, 0]), ...col([0, 1, 0]), ...col([0, 0, 1])];
    }
    view(p) { const m = this.m, c = this.centre, a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2]; return [m[0] * a + m[3] * b + m[6] * d, m[1] * a + m[4] * b + m[7] * d, m[2] * a + m[5] * b + m[8] * d]; }
    get flat() { return abs(this.pitch - PI / 2) < 0.01; }
    // Muzzle or engine positions in px from the point the ship is drawn at.
    points(what) { const g = prepare(this.def.id); this.centre = this.flat ? [0, 0, 0] : this.centre || [0, 0, 0]; this.m = this.turnMatrix(); const k = this.flat ? SHEAR : 0; return (what === 'engine' ? g.jets.map(j => j.p) : g.muz).map(p => { const v = this.view(p); return { x: v[0] * this.width / 2, y: -(v[1] + k * v[2]) * this.width / 2 }; }); }
    draw(ctx, x, y) { const q = this.cell; if (!gpu || !q || this.frame !== gpu.frame) return false; const s = q.scale; ctx.drawImage(gpu.copy, q.x, q.y, q.w, q.h, x - q.ox / s, y - q.oy / s, q.w / s, q.h / s); return true; }
  }

  // Everything that glows or smokes, as flat pictures around the ship. put(view point, axis on screen, half width, ...)
  function effects(c, g, S, out) {
    const k = c.flat ? SHEAR : 0, to = p => { const v = c.view(p), s = S / (1 - v[2] * c.persp); return [v[0] * s, (v[1] + k * v[2]) * s, v[2], s]; }, d = c.damage, t = c.t, J = c.fam.jet, hot = clamp(c.power * 1.25, 0, 1), mixc = (a, b, f) => { const p = rgb(a), q = rgb(b); return p.map((v, i) => lerp(v, q[i], f)); };
    const spot = (p, r, type, A, a, B, b, seed, lift) => out.push({ x: p[0], y: p[1], z: p[2] + (lift || 0), ax: r * p[3], ay: 0, w: r * p[3], mid: 1, type, seed, A, a, B: B || A, b: b || 0 });
    const beam = (p, q, w, type, A, a, B, b, seed, lift) => { let ax = q[0] - p[0], ay = q[1] - p[1]; const l = hypot(ax, ay), m = w * p[3] * 1.1; if (l < m) { if (l < 1e-3) { ax = m; ay = 0; } else { ax *= m / l; ay *= m / l; } } out.push({ x: p[0], y: p[1], z: (p[2] + q[2]) / 2 + (lift || 0), ax, ay, w: w * p[3], mid: 0, type, seed, A, a, B: B || A, b: b || 0 }); };
    const core = mixc(J.idle[0], J.hot[0], hot), rim = mixc(J.idle[1], J.hot[1], hot); c.jetColour = rim.map(v => pow(v, 2.2));
    // smoke first: flames and flashes go over it
    if (d > 0.12) g.hurt.forEach((h, i) => { const on = ss(i * 0.19 + 0.05, i * 0.19 + 0.2, d); if (on <= 0 || h[0] > 5) return; for (let j = 0; j < 6; j++) { const f = (t * 0.42 + j / 6 + i * 0.37) % 1, w = sin(j * 2.4 + i + t * 0.8) * 0.05 * f; spot(to([h[0] - f * (0.34 + 0.2 * c.power), h[1] + 0.02 + f * 0.24, h[2] + w]), 0.028 + 0.1 * f, 4, [0.46, 0.42, 0.42], on * 0.7 * min(1, f * 7) * pow(1 - f, 1.1), [1, 0.42, 0.1], (1 - ss(0, 0.2, f)) * 0.8, j * 5 + i * 9 + floor(t * 0.42 + j / 6 + i * 0.37) * 3 + f * 1.5, 0.1); } if ((t * 1.7 + i * 0.31) % 1 < 0.10 * d) spot(to(h), 0.08, 2, [1, 0.8, 0.45], 0.9, null, 0, t * 9, 0.12); });
    const cough = d > 0.55 ? (sin(t * 23) * sin(t * 7.3) > 0.25 ? 0.35 : 1) : 1; c.live = (0.42 + 0.58 * c.power + 0.5 * c.push) * cough;
    for (const j of g.jets) { if (j.small && c.power < 0.3) { spot(to(j.p), j.r * 1.6, 1, rim, 0.5, null, 0, 0, 0.02); continue; } const pw = c.power + c.push * 0.55, l = (0.13 + 0.23 * pw) * (0.8 + 2.6 * j.r) * cough * (1 + 0.07 * sin(t * 31 + j.p[2] * 40)), p = to([j.p[0] + 0.012, j.p[1], j.p[2]]), q = to([j.p[0] - l, j.p[1], j.p[2]]); spot(to([j.p[0] - l * 0.2, j.p[1], j.p[2]]), j.r * (2.6 + 2.4 * pw), 1, rim, (0.34 + 0.24 * pw) * cough, null, 0, 0, -0.1); beam(p, q, j.r * (1.75 + 0.6 * pw + 0.2 * c.push), 0, core, 1, rim, c.push, j.p[2] * 13 + t); spot(to([j.p[0] - 0.01, j.p[1], j.p[2]]), j.r * 1.25, 1, core, 0.55 * cough, null, 0, 0, 0.01); }
    c.flash = [0, 0, 0, 0]; c.kick = 0; if (!c.shot) return;
    const f = c.shotAge, n = 1 - f, beamc = rgb(c.fam.beam), dir = (p, l) => to([p[0] + l, p[1], p[2]]);
    if (c.shot === 'laser') { c.flash = [...beamc, n]; c.kick = 0.012 * n; for (const p of g.muz) { beam(to(p), dir(p, 0.16 + 0.36 * f), 0.024, 5, beamc, sqrt(n), null, 0, 0, 0.05); spot(to(p), 0.105 + 0.03 * n, 2, beamc, sqrt(n), null, 0, 0, 0.06); spot(to(p), 0.13, 1, beamc, 0.55 * n, null, 0, 0, 0.05); } }
    else if (c.shot === 'cannon') { c.flash = [1, 0.62, 0.22, pow(n, 1.6)]; c.kick = 0.045 * pow(n, 2) * min(1, f * 12); const big = g.muz.length === 1 ? 1.5 : 1; g.muz.forEach((p, i) => { spot(dir(p, 0.05 + 0.12 * f), (0.07 + 0.07 * f) * big, 4, [0.42, 0.39, 0.38], 0.75 * n, null, 0, i * 3 + f * 2, 0.04); beam(to(p), dir(p, (0.1 + 0.12 * sqrt(f)) * big), 0.05 * big * n, 5, [1, 0.72, 0.3], pow(n, 1.5), null, 0, 0, 0.05); spot(dir(p, 0.03 + 0.03 * f), 0.105 * big, 3, [1, 0.95, 0.7], 1, [1, 0.45, 0.08], f, i * 7 + f * 2, 0.06); spot(dir(p, 0.02), 0.17 * big, 1, [1, 0.6, 0.2], 0.6 * n, null, 0, 0, 0.05); }); }
    else { c.flash = [1, 0.7, 0.35, n * 0.8]; c.kick = 0.02 * pow(n, 3); g.muz.forEach((p, i) => { if (g.muz.length > 2 && i % 2) return; const x = 0.02 + 0.55 * f * f + 0.05 * f, a = to([p[0] + x, p[1], p[2]]), tail = to([p[0] + x - 0.12, p[1], p[2]]); for (let j = 0; j < 5; j++) { const h = max(0, f - j * 0.09), e = 0.02 + 0.55 * h * h + 0.05 * h; if (h > 0) spot(to([p[0] + e - 0.07, p[1], p[2]]), 0.03 + 0.045 * (f - h) * 3, 4, [0.62, 0.6, 0.6], 0.55 * n, [1, 0.5, 0.15], max(0, 0.6 - j * 0.3), j * 4 + i + f, 0.02); } beam(a, tail, 0.032, 0, [1, 0.95, 0.7], min(1, n * 2), [1, 0.5, 0.1], 0.5, c.t + i, 0.05); spot(to(p), 0.12, 1, [1, 0.65, 0.3], 0.7 * n * n, null, 0, 0, 0.04); beam(tail, to([p[0] + x + 0.055, p[1], p[2]]), 0.013, 4, [0.95, 0.93, 0.96], min(1, n * 3), null, 0, 1.7, 0.06); }); }
  }

  const FXA = [['position', 3], ['aQ', 4], ['aA', 4], ['aB', 4]];
  function flushEffects(g, list) {
    if (list.length > g.fxN) { const n = g.fxN = max(128, ceil(list.length * 1.5)), old = g.fxMesh.geometry, geo = new THREE.BufferGeometry(), ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) ix.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); for (const [k, w] of FXA) { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * w), w); a.usage = 35048; geo.setAttribute(k, a); } geo.setIndex(new THREE.BufferAttribute(ix, 1)); g.fxMesh.geometry = geo; old.dispose(); }   // 35048 = DYNAMIC_DRAW
    const [P, Q, A, B] = FXA.map(a => g.fxMesh.geometry.attributes[a[0]].array); let v = 0;
    for (const q of list) { const l = hypot(q.ax, q.ay) || 1, nx = -q.ay / l * q.w, ny = q.ax / l * q.w; for (const [u, w] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { const f = q.mid ? u * 2 - 1 : u; P[v * 3] = q.px + q.ax * f + nx * w; P[v * 3 + 1] = q.py + q.ay * f + ny * w; P[v * 3 + 2] = q.z; Q[v * 4] = f; Q[v * 4 + 1] = w; Q[v * 4 + 2] = q.type; Q[v * 4 + 3] = q.seed % 97; for (let i = 0; i < 3; i++) { A[v * 4 + i] = q.A[i]; B[v * 4 + i] = q.B[i]; } A[v * 4 + 3] = q.a; B[v * 4 + 3] = q.b; v++; } }
    for (const [k, w] of FXA) { const a = g.fxMesh.geometry.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, v * w); a.needsUpdate = true; } g.fxMesh.geometry.setDrawRange(0, list.length * 6); g.fxMesh.visible = list.length > 0;
  }

  // The uniforms of one ship, set just before each of its meshes is drawn.
  function dress(o) {
    const { u } = gpu, c = o.c, g = o.g; u.uR.value = c.m; u.uC.value = c.centre; u.uCell.value = o.cell; u.uShear.value = c.flat ? SHEAR : 0; u.uRecoil.value = c.kick; u.uBall.value = g.ball; u.uSh.value = o.sh; u.uV.value = o.eye; u.uPx.value = o.px; u.uT.value = c.t; u.uJet.value = c.jetColour; u.uPower.value = c.live; u.uFlash.value = c.flash; u.uShield.value = c.shield * c.shield; u.uDamage.value = c.damage; g.hurt.forEach((h, i) => u.uHurt.value.set(h, i * 3)); u.uHit.value = c.hitAt;
  }
  function slot(g, i) {
    if (g.pool[i]) return g.pool[i]; const o = g.pool[i] = {}, mesh = (m, order) => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; q.onBeforeRender = (r, s, c, geo, mat) => { dress(o); mat.uniformsNeedUpdate = true; }; g.scene.add(q); return q; };
    o.hull = mesh(g.lit, 1); o.bubble = mesh(g.veil, 2); return o;
  }

  const CLOSE = 440;                                                 // px of frame width from which the finer mesh is used
  function render(list, scale = 1) {
    const g = open(); if (!g) return false; list = list.filter(Boolean); let W, H, cells;
    for (;;) {                                                       // smaller until it fits a phone's texture limit
      cells = list.map(c => {
        const S = c.width / 2 * scale, close = c.close !== undefined ? c.close : c.width * scale >= CLOSE, m = prepare(c.def.id, close), k = c.flat ? SHEAR : 0, fx = []; c.m = c.turnMatrix(); c.centre = c.flat ? [0, 0, 0] : [(m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, 0]; effects(c, m, S, fx);
        let x0 = 0, x1 = 0, y0 = 0, y1 = 0; const grow = (x, y, r) => { x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r); }, pad = c.shield > 0.01 ? 0.09 : 0; for (let i = 0; i < 8; i++) { const v = c.view([i & 1 ? m.hi[0] + pad : m.lo[0] - pad, i & 2 ? m.hi[1] + pad : m.lo[1] - pad, i & 4 ? m.hi[2] + pad : m.lo[2] - pad]), s = S / (1 - v[2] * c.persp); grow(v[0] * s, (v[1] + k * v[2]) * s, 2); }
        for (const q of fx) { grow(q.x, q.y, q.w); if (!q.mid) grow(q.x + q.ax, q.y + q.ay, q.w); } x0 = floor(x0) - 1; y1 = ceil(y1) + 1; return { c, g: m, close, S, fx, ox: -x0, oy: y1, w: ceil(x1) - x0 + 2, h: y1 - floor(y0) + 2, x: 0, y: 0, scale };
      }).sort((a, b) => b.h - a.h);
      const area = cells.reduce((s, q) => s + q.w * q.h, 0), wide = max(ceil(sqrt(area) * 1.12), ...cells.map(q => q.w), 1); let x = 0, y = 0, row = 0; W = H = 1; for (const q of cells) { if (x + q.w > wide && x > 0) { x = 0; y += row; row = 0; } q.x = x; q.y = y; x += q.w; row = max(row, q.h); W = max(W, x); H = max(H, y + row); } if (max(W, H) <= 4096) break; scale *= 0.8;
    }
    const cv = g.canvas; if (cv.width < W || cv.height < H) g.r.setSize(max(cv.width, W + 63 & ~63), max(cv.height, H + 63 & ~63), false); if (g.copy.width < W || g.copy.height < H) { g.copy.width = cv.width; g.copy.height = cv.height; }
    // sz: side of one shadow square as a part of the map, no finer than the ships are drawn
    const n = max(1, ceil(sqrt(cells.length))), sz = min(1 / n, 0.5, max(96, ...cells.map(q => 2.8 * q.S)) / SHADOW), all = []; g.u.uAtlas.value = [W, H];
    cells.forEach((q, i) => {
      const o = slot(g, i), c = q.c, k = c.flat ? SHEAR : 0; o.c = c; o.g = q.g; o.cell = [q.x + q.ox, H - q.y - q.oy, q.S, c.persp]; o.sh = [(i % n * 2 + 1) * sz - 1, (floor(i / n) * 2 + 1) * sz - 1, sz * 0.985, 0]; o.eye = norm([0, -k, 1]); o.px = 1 / q.S;
      o.hull.geometry = q.g.geo; o.hull.material = q.close ? g.lit : g.far; o.bubble.geometry = q.g.bubble; o.hull.visible = true; o.bubble.visible = c.shield > 0.01; for (const e of q.fx) { e.px = e.x + o.cell[0]; e.py = e.y + o.cell[1]; all.push(e); } c.cell = q; });
    for (let i = cells.length; i < g.pool.length; i++) g.pool[i].hull.visible = g.pool[i].bubble.visible = false; flushEffects(g, all);
    const { r } = g, veils = g.pool.filter(o => o.bubble.visible), fx = g.fxMesh.visible; for (const o of veils) o.bubble.visible = false; g.fxMesh.visible = false; g.scene.overrideMaterial = g.deep; g.rt.scissor.set(0, 0, ceil(n * sz * SHADOW), ceil(n * sz * SHADOW)); g.rt.scissorTest = true; r.setRenderTarget(g.rt); r.clear(); r.render(g.scene, g.cam);
    for (const o of veils) o.bubble.visible = true; g.fxMesh.visible = fx; g.scene.overrideMaterial = null; r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, cv.width, cv.height); r.clear(); r.setViewport(0, cv.height - H, W, H); r.render(g.scene, g.cam);
    if (!CharRig.available()) return false; g.ctx.clearRect(0, 0, W + 2, H + 2); g.ctx.drawImage(cv, 0, 0, W, H, 0, 0, W, H); g.frame++; for (const q of cells) q.c.frame = g.frame; g.size = [W, H]; return true;
  }
  const memory = () => { const g = gpu; let mesh = 0; for (const k in cache) mesh += cache[k].bytes; return { mesh, shadow: g ? SHADOW * SHADOW * 3 : 0, canvas: g ? g.canvas.width * g.canvas.height * 4 * 9 : 0, copy: g ? g.copy.width * g.copy.height * 4 : 0, atlas: g ? g.size : null }; };   // canvas: 4x colour and depth, plus the resolved picture
  const sculpt = (id, close = false) => { const j = make(SHIPS[id], close); for (;;) { const r = j.next(); if (r.done) return r.value; } };   // typed arrays; runs without a DOM
  return { available, create: (id, o) => new Ship(id, o), prepare, prepareStep, ready, keep, render, release, sculpt, memory, SHIPS, FAMILIES };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ShipRig;
