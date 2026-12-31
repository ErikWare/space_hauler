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
//   Beams: s.beam = { type: 'repair' | 'shield' | 'both', x, y, r, key }, the friend measured from the ship; a new key starts a new
//   beam. s.side = 'friend' | 'foe': tells sides apart by the light round a small ship and the colour of the beams.
//   Drones: ids 'drone_<attack|tank|repair>_t<0|1|2>'; s.fit(d.loadout) puts its modules on the mounts.
//   Guns: the player's hulls have a mount for each gun slot; s.fit(ship.slots) puts the guns there, s.fire(type, slot) fires one,
//   s.points('gun', slot) is where that shot left. ShipRig.wears(id => slots or null): what a hull wears that is made without a loadout.
//   Towing: s.towing([{ key, x, y, r, leash }, ...]) every frame before advance(): the loads as the game has them, nearest
//   first, measured from the ship. Grab, release, weight and the bow of the line follow from that; nothing is moved.
//   s.drawLines(ctx, x, y) draws both, after the ships and the loads.
//   ShipRig.release();                               // when flight ends: gives the shared canvas back as it was
//
// Units: a model is written in the frame of its old picture. x = 0, z = 0 is the picture's middle (the pivot), 1 = half
// its width, x forward (nose), y up to the viewer, z starboard (screen down at heading 0). Numbers read off the picture.
// Camera: straight down, with height sheared up the screen by SHEAR (see there). create(id, {pitch}) with a pitch below
// 90 degrees gives the turning showroom view; persp adds a little perspective.
// s.bank and s.nose may be set by hand when auto is false. s.points('gun') gives muzzle offsets in px, for shots.
// ShipRig.DETAIL is the one place to turn the picture down when a frame costs too much.
// ShipRig.prepare(id) builds at once; prepareStep([ids], ms) a few ms at a time, until it returns 0.
const ShipRig = (() => {
  'use strict';
  const { sin, cos, atan2, sign, abs, min, max, sqrt, hypot, PI, exp, floor, ceil, round, pow } = Math, TAU = PI * 2, RAD = PI / 180;
  const { clamp, lerp, ss, add, sub, mul, dot, cross, norm, len } = CharRig.clay;
  const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; }, rgb = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

  // The flight camera looks straight down, but a point y above the deck is drawn SHEAR * y further up the screen.
  // Unlike a tilted camera this keeps every length in the flight plane: a ship is as long flying up as flying
  // right, so pictures, pivots and hit areas stay as they were, and still one flank and the turrets show.
  const SHEAR = 0.32;
  const KEY = norm([-0.5, 0.66, 0.62]);                              // view space (x right, y up, z to the viewer): upper left, as for the characters

  // ── materials ───────────────────────────────────────────────────────────
  const KIND = { paint: 0, metal: 1, glass: 2, glow: 3, jet: 4, cloth: 5, rust: 6, gem: 7, hole: 8, pearl: 9 };
  // A material is [colour, kind, gloss, wear, tone jitter between panels].
  // jet: flame colours [core, outer] when idling and under thrust. A ship may bring its own mats, jet and beam.
  const FAMILIES = {
    hauler: { name: 'Independent', mats: { hull: [0x52aaa0, 'paint', 0.34, 0.7, 0.09], cream: [0xe6d8b4, 'paint', 0.3, 0.7, 0.05], orange: [0xcf6535, 'paint', 0.34, 0.7, 0.09], belly: [0x86523c, 'paint', 0.3, 0.8, 0.1], hull2: [0x3a8580, 'paint', 0.34, 0.7, 0.09], pink: [0xb0746c, 'paint', 0.4, 0.4, 0.05], trim: [0xcd9448, 'metal', 0.55, 0.4, 0.04], steel: [0xa8a6ab, 'metal', 0.6, 0.4, 0.05], dark: [0x5a4448, 'metal', 0.4, 0.5, 0.05], port: [0x3a4650, 'glass', 0.8, 0], glass: [0xff8a22, 'glass', 0.9, 0], hole: [0x2a1416, 'hole', 0.1, 0], pOrange: [0xe0703c, 'cloth', 0.1, 0.5], pBlue: [0x3f5f94, 'cloth', 0.1, 0.5], pLilac: [0x8f8bb0, 'cloth', 0.1, 0.5], pPink: [0xa8616c, 'cloth', 0.1, 0.5], lamp: [0xffb648, 'glow', 0.4, 0] },
      jet: { idle: [0xe4fbff, 0x2a8cff], hot: [0xfff2b4, 0xff7a18] }, bell: 'dark', beam: 0x58d8ff },
    krag: { name: 'Krag', mats: { hull: [0xb95240, 'paint', 0.34, 0.85, 0.12], hull2: [0x95382d, 'paint', 0.36, 0.9, 0.12], belly: [0x6b3a35, 'paint', 0.3, 0.9, 0.16], bronze: [0xb27c52, 'metal', 0.45, 0.7, 0.06], trim: [0xe0a548, 'metal', 0.62, 0.3, 0.04], steel: [0x9b98a0, 'metal', 0.56, 0.5, 0.05], dark: [0x4c3a3e, 'metal', 0.45, 0.6, 0.05], hole: [0x150e12, 'hole', 0.1, 0], lamp: [0xffb440, 'glow', 0.4, 0], tooth: [0xe6dfd2, 'paint', 0.6, 0.2, 0.04], cage: [0xe04a18, 'glow', 0.3, 0], patch: [0x82705f, 'paint', 0.34, 0.9, 0.08], port: [0x34383c, 'glass', 0.8, 0] },
      jet: { idle: [0xbfe6ff, 0x2458d8], hot: [0xfff0a8, 0xff7612] }, bell: 'steel', beam: 0x55d4ff },
    vex: { name: 'Vex', mats: { hull: [0x3f4e68, 'paint', 0.62, 0.35, 0.1], hull2: [0x2e3a55, 'paint', 0.6, 0.35, 0.1], belly: [0x252e42, 'paint', 0.5, 0.4, 0.1], black: [0x343741, 'paint', 0.66, 0.3, 0.12], trim: [0xb79c6a, 'metal', 0.62, 0.35, 0.04], silver: [0xbfc4ce, 'metal', 0.74, 0.2, 0.03], steel: [0x8f9ab0, 'metal', 0.7, 0.35, 0.05], dark: [0x232a3a, 'metal', 0.5, 0.4, 0.05], red: [0xff3548, 'glow', 0.4, 0], white: [0xf2f6ff, 'glow', 0.4, 0], hole: [0x0e1118, 'hole', 0.1, 0], glass: [0x2c4064, 'glass', 0.9, 0] },
      jet: { idle: [0xffb0a8, 0xff2c3c], hot: [0xfffbe6, 0xff9a4a] }, bell: 'steel', beam: 0x4fa0ff },
    nox: { name: 'Nox', mats: { hull: [0x4042a0, 'paint', 0.55, 0.25, 0.1], hull2: [0x4862bc, 'paint', 0.6, 0.25, 0.1], belly: [0x2c2f70, 'paint', 0.5, 0.3, 0.1], violet: [0x7a4fc0, 'paint', 0.6, 0.2, 0.12], trim: [0xcf8a48, 'metal', 0.6, 0.35, 0.05], gem: [0x7c50cc, 'gem', 0.9, 0, 0.3], blue: [0x3f74cc, 'gem', 0.85, 0, 0.25], teal: [0x2ce0c0, 'gem', 1, 0, 0.1], cyan: [0x4aeaff, 'glow', 0.5, 0], cyan2: [0x25d8e0, 'gem', 1, 0, 0.18], dark: [0x2a2a52, 'metal', 0.45, 0.4, 0.05], steel: [0x5a5f9a, 'metal', 0.6, 0.3, 0.05], hole: [0x100c24, 'hole', 0.1, 0], deck: [0x5b48c4, 'gem', 0.4, 0] },
      jet: { idle: [0xffd8ff, 0xa040ff], hot: [0xffe4ff, 0xb43cff] }, bell: 'dark', beam: 0x58e0ff },
    pirate: { name: 'Pirate', mats: { hull: [0x8a5038, 'rust', 0.4, 1, 0.12], hull2: [0x5c5250, 'rust', 0.45, 0.6, 0.08], belly: [0x6a3c2c, 'rust', 0.3, 1, 0.1], crimson: [0x8f1f38, 'rust', 0.34, 0.6, 0.06], plate: [0x968a90, 'rust', 0.45, 0.5, 0.06], steel: [0x686c6e, 'rust', 0.72, 0.8, 0.06], dark: [0x3a3c42, 'metal', 0.5, 0.6, 0.05], trim: [0xa05a38, 'metal', 0.5, 0.7, 0.05], glass: [0xb8c02a, 'glass', 0.7, 0], hole: [0x17100f, 'hole', 0.1, 0] },
      jet: { idle: [0xffe25a, 0xd85a1c], hot: [0xfff08a, 0xff6a14] }, bell: 'steel', beam: 0xff7a4a },
    drone: { name: 'Drone', mats: { trim: [0xcd9448, 'metal', 0.55, 0.4, 0.04], steel: [0xa9adba, 'metal', 0.6, 0.4, 0.05], dark: [0x3d4352, 'metal', 0.45, 0.4, 0.05], hole: [0x10131c, 'hole', 0.1, 0], lamp: [0xfff0cc, 'glow', 0.4, 0], green: [0x62ff9c, 'glow', 0.4, 0], cyan: [0x4fdcff, 'glow', 0.4, 0], red: [0xff5a3c, 'glow', 0.4, 0], white: [0xf3efe2, 'paint', 0.4, 0.2, 0.02], orange: [0xe0703c, 'paint', 0.34, 0.5, 0.05] },
      jet: { idle: [0xe4fbff, 0x2a8cff], hot: [0xf0fbff, 0x3a9aff] }, bell: 'steel', beam: 0x58d8ff },
  };

  // ── ships ───────────────────────────────────────────────────────────────
  // Parts are [type, options]. Shared options: at [x, y, z]; rot [roll, yaw, pitch] in degrees; sym: also on the other
  // side; on: [x, q, lift] sits on the hull (q: 0 top middle, 1 keel); fine: only in the close-up mesh; each: a list of
  // [x, y, z, roll, yaw, pitch] in place of at (or of on, with on: 1), one copy of the part per entry.
  //   hull    secs [[x, half width, top, bottom, middle y], ...] from tail to nose; round: squareness (2 ellipse, 4 box) or
  //           prof [[z, y], ...] half outline from top to keel; rows: panel edges in q; cols: panel edges in x;
  //           paint: one word per row, one letter per column (port: the other side); key: letter to material;
  //           rivet: 1; bands: raised strips and patches { m, x: [from, to], q: [from, to], h, slant, side }
  //   plate   flat outline [[x, z], ...] or a shape { rect | disc | gear }, y [bottom, top], b bevel, slope,
  //           frame [width, material] with a sunk middle, taper [z0, z1, factor], rivets [spacing, radius, material]
  //   lathe   prof [[along, radius, material], ...] turned round axis x (default), y or z; seg, sq [y, z], flat facets, flute
  //   tube    pts, r (or [from, to]), closed    dome  r [x, y, z], ribs, rim
  //   studs   bolts or small lamps, the cheapest part: r, pts [[x, q] on the hull or [x, y, z], ...]
  //   engine  at = middle of the nozzle, r, len; adds a flame    gun  kind twin | cannon | turret | lance; adds muzzles
  const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const GRIM = { mats: { hull: [0xa04c3c, 'paint', 0.34, 0.95, 0.13], hull2: [0x7f3a30, 'paint', 0.34, 0.95, 0.12], line: [0xc9b99c, 'paint', 0.3, 0.8, 0.03] }, jet: { idle: [0xfff3c0, 0xffa42a], hot: [0xfff0a8, 0xff7612] } };   // Krag raiders: older paint, amber engines
  const SEA = { mats: { sea: [0x35b0ac, 'pearl', 0.6, 1, 0.05], slate: [0x575f96, 'pearl', 0.5, 0.35, 0.07], violet: [0x7a58b4, 'paint', 0.6, 0.2, 0.08], plum: [0x584f86, 'paint', 0.45, 0.4, 0.05], deep: [0x34335f, 'paint', 0.5, 0.3, 0.1], mint: [0x46dcc0, 'pearl', 1, 0.75, 0.04], mintl: [0x7dffe6, 'glow', 0.4, 0] } };   // Nox raiders: sea green running into violet
  const SCRAP = { mats: { red: [0xc4452c, 'paint', 0.3, 0.9, 0.06], rusty: [0xcf6a2c, 'paint', 0.3, 1, 0.12], tar: [0x47423f, 'paint', 0.36, 0.7, 0.12], spike: [0x3a3634, 'metal', 0.5, 0.5, 0.05], bone: [0xeadcb8, 'paint', 0.4, 0.3, 0.04], plank: [0x7b4c33, 'paint', 0.3, 0.9, 0.14], chalk: [0xe8e0d0, 'paint', 0.3, 0.9, 0.04], yellow: [0xf2be28, 'paint', 0.4, 0.5, 0.03], lampr: [0xff6a2a, 'glow', 0.4, 0] } };   // pirates
  const SHIPS = {
    vulture: { name: 'Vulture', family: 'hauler', aspect: 217 / 378, tow: [-0.3, 0.185, 0], mounts: [[0.05, 0.075, 0.24, 0.64], [0.05, 0.075, -0.24, 0.64]], parts: [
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
      ['plate', { m: 'belly', sym: 1, y: [0.0, 0.075], b: 0.012, slope: 0.006, shape: [[-0.03, 0.14], [0.13, 0.15], [0.115, 0.29], [0.08, 0.305], [0.01, 0.305], [-0.02, 0.29]] }],   // shoulders for the guns
      ['lathe', { m: 'trim', at: [0, 0.03, 0.2], prof: [[-0.02, 0], [-0.02, 0.02], [0.02, 0.02], [0.022, 0.011], [0.105, 0.011], [0.105, 0.018], [0.13, 0.017], [0.132, 0]] }],
      ['lathe', { on: [0.44, 0.44, 0.012], axis: 'y', prof: [[0, 0.045, 'trim'], [0.022, 0.04, 'trim'], [0.022, 0.026, 'port'], [0.028, 0]], sym: 1 }], ['lathe', { on: [0.58, 0.42, 0.012], axis: 'y', prof: [[0, 0.038, 'trim'], [0.02, 0.034, 'trim'], [0.02, 0.022, 'port'], [0.026, 0]], sym: 1 }],
      ['plate', { on: [0.3, 0.43, 0.012], sym: 1, m: 'trim', y: [0, 0.03], b: 0.008, shape: box(-0.02, 0.025, -0.045, 0.02), rivets: [0.04, 0.005, 'steel'] }],
      ['plate', { on: [0.665, 0.42, 0.012], sym: 1, m: 'trim', y: [0, 0.022], b: 0.008, shape: box(-0.022, 0.022, -0.045, 0.045) }],
      ['engine', { at: [-0.5, 0.1, -0.168], r: 0.072, len: 0.06 }], ['engine', { at: [-0.505, 0.0, 0.0], r: 0.075, len: 0.09 }], ['engine', { at: [-0.505, 0.06, 0.25], r: 0.078, len: 0.05 }],
    ] },

    krag_ironclad: { name: 'Krag Ironclad', family: 'krag', aspect: 193 / 342, tow: [-0.41, 0.2, 0], mounts: [[0.035, 0.045, 0.31, 0.6], [0.035, 0.045, -0.31, 0.6]], parts: [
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
      // sponsons with armoured shoulders and a shelf for the gun
      ['plate', { m: 'hull', sym: 1, y: [-0.07, 0.1], b: 0.014, slope: 0.01, shape: [[-0.305, 0.17], [-0.03, 0.17], [-0.045, 0.375], [-0.1, 0.385], [-0.29, 0.33]], rivets: [0.08, 0.007, 'trim'] }],
      ['plate', { m: 'bronze', sym: 1, y: [-0.05, 0.115], b: 0.012, shape: [[-0.292, 0.305], [-0.11, 0.305], [-0.095, 0.37], [-0.14, 0.445], [-0.272, 0.445], [-0.275, 0.36]], frame: [0.02, 'bronze', 'hull'] }],
      ['lathe', { m: 'steel', axis: 'y', sym: 1, at: [-0.225, 0.09, 0.235], prof: [[0, 0.036, 'dark'], [0.05, 0.034], [0.052, 0.024], [0.02, 0.022, 'hole'], [0.02, 0]] }],
      ['plate', { m: 'trim', sym: 1, fine: 1, at: [-0.155, 0.1, 0.235], y: [0, 0.016], b: 0.004, shape: { gear: [8, 0.026, 0.018] } }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.03, 0.045], b: 0.012, shape: [[-0.05, 0.2], [0.09, 0.2], [0.11, 0.24], [0.11, 0.35], [0.08, 0.38], [-0.05, 0.38]], rivets: [0.07, 0.006, 'trim'] }],
      // lights and pipes
      ['lathe', { on: [0.02, 0.32, 0], sym: 1, axis: 'y', repeat: [6, 0.09, 0, 0], prof: [[0, 0.021, 'trim'], [0.014, 0.018, 'trim'], [0.014, 0.013, 'lamp'], [0.022, 0]] }],
      ['plate', { m: 'lamp', at: [0.247, 0.112, -0.056], repeat: [3, 0, 0, 0.056], y: [0, 0.022], b: 0.006, shape: box(-0.011, 0.011, -0.016, 0.016) }],
      ['tube', { m: 'bronze', sym: 1, r: 0.014, pts: [[0.0, 0.03, 0.225], [0.05, 0.03, 0.25], [0.15, 0.02, 0.25], [0.2, 0.0, 0.215]] }],
      ['plate', { m: 'bronze', sym: 1, on: [0.48, 0.52, -0.004], y: [0, 0.022], b: 0.005, shape: { gear: [11, 0.062, 0.049] } }], ['lathe', { m: 'trim', sym: 1, on: [0.48, 0.52, 0.018], axis: 'y', prof: [[0, 0.028, 'dark'], [0.004, 0.018, 'trim'], [0.014, 0.014, 'trim'], [0.018, 0]] }],
      ['plate', { m: 'bronze', sym: 1, at: [-0.41, 0.0, 0.213], rot: [90, 0, 0], y: [0, 0.022], b: 0.005, shape: { gear: [12, 0.075, 0.06] } }],
      ['engine', { at: [-0.555, -0.0, 0.155], sym: 1, r: 0.056, len: 0.085, flute: 9 }], ['engine', { at: [-0.56, 0.02, 0], r: 0.056, len: 0.09, flute: 9 }],
    ] },

    vex_saber: { name: 'Vex Saber', family: 'vex', aspect: 232 / 383, tow: [-0.41, 0.145, 0], mounts: [[0.14, 0.142, 0.085, 0.64], [0.14, 0.142, -0.085, 0.64], [-0.13, 0.19, 0, 0.48]], parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.42, 0.93], [0.86, 0.42], [1, 0.02], [0.8, -0.5], [0, -1]], lin: 1, rivet: 1, secs: [[-0.12, 0.21, 0.11, 0.12], [-0.04, 0.222, 0.115, 0.13], [0.2, 0.196, 0.11, 0.13], [0.4, 0.168, 0.1, 0.115], [0.6, 0.13, 0.08, 0.09], [0.735, 0.082, 0.05, 0.055], [0.81, 0.012, 0.012, 0.012]],
        cols: [-0.12, 0.08, 0.28, 0.48, 0.6, 0.735, 0.81], key: { h: 'hull', d: 'hull2', b: 'belly', s: 'silver' }, paint: 'hhhhhs hhhhhs dhdhds bbbbbs bbbbbs',
        bands: [{ m: 'trim', x: [0.172, 0.196], q: [0, 0.62], h: 0.008 }, { m: 'trim', x: [0.374, 0.396], q: [0, 0.4], h: 0.008 }, { m: 'red', x: [0.35, 0.371], q: [0.2, 0.58], h: 0.007 }, { m: 'trim', x: [0.585, 0.61], q: [0, 1], h: 0.01 }, { m: 'silver', x: [0.613, 0.632], q: [0, 0.4], h: 0.009 }, { m: 'silver', x: [0.63, 0.73], q: [0.42, 0.52], h: 0.008 }, { m: 'trim', x: [0.72, 0.742], q: [0, 1], h: 0.008 }, { m: 'red', x: [0.0, 0.06], q: [0.5, 0.56], h: 0.006 }, { m: 'red', x: [0.085, 0.135], q: [0.5, 0.56], h: 0.006 }] }],
      ['plate', { m: 'hull', y: [0.07, 0.142], b: 0.01, slope: 0.018, shape: [[-0.08, -0.1], [0.3, -0.088], [0.54, -0.062], [0.54, 0.062], [0.3, 0.088], [-0.08, 0.1]], tilt: -0.075 }],                            // spine
      ['plate', { m: 'red', y: [0.09, 0.112], b: 0.004, shape: box(0.563, 0.582, -0.045, 0.045) }],
      ['plate', { m: 'hull2', y: [0.08, 0.17], b: 0.012, slope: 0.012, shape: [[-0.2, -0.082], [-0.055, -0.082], [-0.055, 0.082], [-0.2, 0.082]] }],
      ['plate', { m: 'red', y: [0.13, 0.178], b: 0.006, shape: box(-0.03, 0.05, -0.066, 0.066), frame: [0.013, 'red', 'hull2'] }], ['plate', { m: 'silver', y: [0.13, 0.2], b: 0.007, slope: 0.006, shape: box(0.045, 0.072, -0.058, 0.058) }],
      ['plate', { m: 'silver', sym: 1, y: [0.07, 0.142], b: 0.009, slope: 0.006, shape: [[0.05, 0.035], [0.47, 0.03], [0.5, 0.05], [0.47, 0.088], [0.22, 0.135], [0.07, 0.14], [0.05, 0.12]], frame: [0.013, 'silver', 'dark'] }],   // the cradles of the twin spinals
      ['plate', { m: 'hull2', y: [0.15, 0.19], b: 0.01, slope: 0.008, shape: box(-0.185, -0.075, -0.056, 0.056) }],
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
      ['tube', { m: 'silver', sym: 1, r: 0.0075, pts: [[0.42, 0.07, 0.145], [0.425, 0.075, 0.172], [0.505, 0.07, 0.155], [0.51, 0.062, 0.125]] }],
      ['engine', { at: [-0.59, 0.03, 0.155], sym: 1, r: 0.05, len: 0.1, lip: 'red' }], ['engine', { at: [-0.59, 0.075, 0], r: 0.05, len: 0.1, lip: 'red' }],
    ] },

    nox_veil: { name: 'Nox Veil', family: 'nox', aspect: 232 / 376, tow: [-0.18, 0.165, 0], mounts: [[0.36, 0.142, 0, 0.58]], parts: [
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
      ['plate', { m: 'deck', y: [0.09, 0.142], b: 0.01, shape: [[-0.05, -0.068], [0.5, -0.068], [0.575, -0.04], [0.595, 0], [0.575, 0.04], [0.5, 0.068], [-0.05, 0.068]] }], ['tube', { m: 'cyan', r: 0.0145, pts: [[-0.03, 0.142, 0], [0.13, 0.144, 0], [0.27, 0.142, 0]] }],
      ['tube', { m: 'trim', closed: 1, r: 0.0145, pts: [[-0.06, 0.138, -0.076], [0.24, 0.143, -0.079], [0.5, 0.135, -0.078], [0.585, 0.125, -0.045], [0.607, 0.122, 0], [0.585, 0.125, 0.045], [0.5, 0.135, 0.078], [0.24, 0.143, 0.079], [-0.06, 0.138, 0.076], [-0.1, 0.138, 0.0]] }],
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

    // ── independent traffic ──
    npc_miner: { name: 'Miner', family: 'hauler', aspect: 231 / 384, unarmed: 1, mats: { hull: [0xb0502f, 'paint', 0.3, 0.9, 0.1], hull2: [0x8c3d28, 'paint', 0.3, 0.9, 0.1], ochre: [0xbf7f3e, 'paint', 0.34, 0.8, 0.07], belly: [0x5e3226, 'paint', 0.3, 0.9, 0.1], rock: [0x7a6078, 'paint', 0.3, 0.3, 0.16], steel: [0x9c938c, 'metal', 0.56, 0.5, 0.05], cyan: [0x3cecff, 'glow', 0.4, 0], yellow: [0xf0c22c, 'paint', 0.4, 0.5, 0.03], black: [0x2c2624, 'paint', 0.4, 0.4, 0.03] }, jet: { idle: [0xe4fbff, 0x2ab4ff], hot: [0xf0fdff, 0x38c4ff] }, tow: [-0.5, 0.17, 0], parts: [
      ['hull', { m: 'hull', round: 3.6, rivet: 1, secs: [[-0.66, 0.17, 0.12, 0.14], [-0.58, 0.215, 0.15, 0.16], [-0.12, 0.225, 0.165, 0.18], [0.02, 0.355, 0.17, 0.19], [0.3, 0.335, 0.165, 0.18], [0.52, 0.28, 0.15, 0.16], [0.58, 0.24, 0.12, 0.13]], cols: [-0.66, -0.4, -0.02, 0.3, 0.46, 0.58], rows: [0, 0.24, 0.42, 0.62, 1], key: { r: 'hull', d: 'hull2', o: 'ochre', b: 'belly' }, paint: 'orrro orrrd dddod bbbbb', bands: [{ m: 'hull2', x: [-0.42, -0.38], q: [0, 0.6], h: 0.014 }] }],
      // the drill
      ['lathe', { m: 'steel', at: [0, 0, 0], prof: [[0.55, 0.2, 'dark'], [0.59, 0.19, 'dark'], [0.6, 0.15], [0.625, 0.165], [0.645, 0.125], [0.67, 0.142], [0.69, 0.102], [0.715, 0.118], [0.735, 0.082], [0.76, 0.096], [0.78, 0.062], [0.805, 0.076], [0.825, 0.046], [0.85, 0.058], [0.87, 0.032], [0.89, 0.04], [0.91, 0.02], [0.985, 0]] }],
      ['lathe', { m: 'trim', at: [0.585, 0, 0], prof: [[-0.02, 0.21], [0.015, 0.205], [0.02, 0.17], [0.02, 0]] }],
      // fore hatch with a grille, and the ore baskets
      ['plate', { m: 'ochre', at: [0.215, 0, 0], y: [0.12, 0.215], b: 0.018, slope: 0.012, shape: box(-0.19, 0.18, -0.18, 0.18), frame: [0.055, 'ochre', 'hole'], rivets: [0.12, 0.011, 'trim'] }],
      ['tube', { m: 'steel', repeat: [5, 0.05, 0, 0], r: 0.008, pts: [[0.115, 0.208, -0.12], [0.115, 0.208, 0.12]] }], ['tube', { m: 'steel', repeat: [5, 0, 0, 0.05], r: 0.008, pts: [[0.09, 0.212, -0.1], [0.34, 0.212, -0.1]] }],
      ['plate', { m: 'hull', y: [0.2, 0.232], b: 0.008, shape: box(0.275, 0.315, -0.185, 0.185) }],
      ['plate', { m: 'ochre', sym: 1, at: [-0.22, 0, 0.385], y: [-0.14, 0.15], b: 0.03, shape: box(-0.215, 0.215, -0.18, 0.18), frame: [0.05, 'ochre', 'hole'] }],
      ['lathe', { m: 'rock', axis: 'y', flat: 1, seg: 6, twist: 1, sq: [1.1, 0.95], each: [[-0.33, 0.1, -0.47], [-0.23, 0.13, -0.48, 20, 30, 0], [-0.13, 0.1, -0.47, 0, 70, 10], [-0.33, 0.12, -0.375, 10, 50, 0], [-0.235, 0.16, -0.375, 0, 15, 20], [-0.14, 0.12, -0.38, 0, 40, 0], [-0.33, 0.1, -0.285, 0, 80, 0], [-0.23, 0.13, -0.285, 25, 10, 0], [-0.14, 0.1, -0.29, 0, 35, 0]], prof: [[-0.05, 0], [-0.03, 0.052], [0.02, 0.06], [0.05, 0.035], [0.06, 0]] }],
      ['tube', { m: 'steel', repeat: [4, 0.062, 0, 0], r: 0.008, pts: [[-0.35, 0.135, 0.26], [-0.35, 0.135, 0.51]] }], ['tube', { m: 'steel', repeat: [5, 0, 0, 0.055], r: 0.008, pts: [[-0.385, 0.138, 0.275], [-0.11, 0.138, 0.275]] }], ['plate', { m: 'hull', at: [-0.17, 0, 0.385], y: [0.13, 0.172], b: 0.01, shape: box(-0.07, 0.07, -0.19, 0.19), rivets: [0.12, 0.01, 'trim'] }],
      ['plate', { m: 'yellow', sym: 1, at: [-0.035, 0.148, 0.385], y: [0, 0.012], b: 0.003, shape: box(-0.02, 0.022, -0.16, 0.16) }], ['plate', { m: 'black', sym: 1, at: [-0.034, 0.156, 0.255], repeat: [4, 0, 0, 0.085], y: [0, 0.008], b: 0.002, shape: [[-0.022, -0.02], [0.022, 0.0], [0.022, 0.03], [-0.022, 0.01]] }],
      ['lathe', { m: 'ochre', axis: 'y', at: [-0.5, 0.14, 0], prof: [[-0.02, 0.07], [0.025, 0.065, 'hull'], [0.05, 0.035, 'hull'], [0.055, 0]] }],
      ['plate', { m: 'cyan', sym: 1, on: 1, each: [[-0.57, 0.2, 0], [-0.35, 0.3, 0], [-0.17, 0.3, 0], [0.16, 0.36, 0], [0.44, 0.22, 0]], y: [-0.01, 0.018], b: 0.006, shape: box(-0.022, 0.022, -0.016, 0.016) }], ['plate', { m: 'steel', sym: 1, on: 1, each: [[0.22, 0.42, 0], [0.32, 0.42, 0]], y: [-0.01, 0.016], b: 0.006, shape: { gear: [6, 0.03, 0.026] } }],
      ['lathe', { m: 'ochre', sym: 1, at: [0, 0, 0.385], prof: [[-0.53, 0.08, 'dark'], [-0.51, 0.115], [-0.46, 0.125], [-0.42, 0.11], [-0.4, 0]] }], ['engine', { at: [-0.7, 0, 0.385], sym: 1, r: 0.115, len: 0.16, shell: 'hull', waist: 0.75, flute: 9 }],
    ] },
    npc_hauler: { name: 'Hauler', family: 'hauler', aspect: 208 / 384, unarmed: 1, mats: { hull: [0x5d9690, 'paint', 0.34, 0.7, 0.08], hull2: [0x41706e, 'paint', 0.34, 0.7, 0.08], belly: [0x355250, 'paint', 0.3, 0.8, 0.1], pod: [0x85787c, 'paint', 0.34, 0.8, 0.08], lime: [0x9fb83c, 'paint', 0.3, 0.7, 0.05], brick: [0xc85a38, 'paint', 0.3, 0.7, 0.05], ochre: [0xd29a3c, 'paint', 0.3, 0.7, 0.05], cyan: [0x3cecff, 'glow', 0.4, 0], amber: [0xffd34a, 'glow', 0.4, 0] }, jet: { idle: [0xe4fbff, 0x2ab4ff], hot: [0xf0fdff, 0x38c4ff] }, tow: [-0.5, 0.18, 0], parts: [
      ['hull', { m: 'hull', round: 3, secs: [[-0.54, 0.15, 0.13, 0.13], [-0.42, 0.2, 0.15, 0.16], [-0.16, 0.24, 0.13, 0.18], [-0.08, 0.325, 0.13, 0.18], [0.24, 0.33, 0.13, 0.18], [0.32, 0.305, 0.155, 0.17], [0.6, 0.27, 0.15, 0.15], [0.82, 0.18, 0.115, 0.115], [0.94, 0.09, 0.07, 0.07], [0.985, 0.02, 0.02, 0.02]], cols: [-0.54, -0.36, -0.08, 0.27, 0.6, 0.8, 0.985], rows: [0, 0.22, 0.4, 0.6, 1], key: { h: 'hull', d: 'hull2', b: 'belly' }, paint: 'hdhhhh hdhhdh hdhdhh bbbbbb', bands: [{ m: 'cyan', x: [-0.52, -0.49], q: [0, 0.5], h: 0.01 }, { m: 'hull2', x: [0.24, 0.3], q: [0, 0.5], h: 0.02 }, { m: 'hull2', x: [0.6, 0.63], q: [0, 0.5], h: 0.012 }, { m: 'hull2', x: [0.68, 0.9], q: [0.0, 0.12], h: 0.012 }] }],
      // three crates, strapped down in a well
      ['plate', { m: 'dark', y: [0.05, 0.14], b: 0.012, shape: box(-0.36, 0.26, -0.24, 0.24) }],
      ['plate', { m: 'ochre', at: [-0.05, 0, 0.12], y: [0.1, 0.25], b: 0.012, shape: box(-0.29, 0.29, -0.115, 0.115), frame: [0.022, 'ochre', 'belly'], rivets: [0.1, 0.009, 'trim'] }],
      ['plate', { m: 'brick', at: [0.12, 0, -0.035], y: [0.1, 0.3], b: 0.014, shape: box(-0.15, 0.15, -0.18, 0.12), frame: [0.028, 'brick', 'orange'] }],
      ['plate', { m: 'lime', at: [-0.08, 0, -0.14], rot: [0, 2, 0], y: [0.1, 0.36], b: 0.014, shape: box(-0.19, 0.19, -0.15, 0.15), frame: [0.03, 'lime', 'lime'], rivets: [0.4, 0.014, 'trim'] }], ['tube', { m: 'lime', at: [-0.08, 0.357, -0.14], r: 0.013, pts: [[-0.17, 0, -0.13], [0.17, 0, 0.13]] }], ['tube', { m: 'lime', at: [-0.08, 0.357, -0.14], r: 0.013, pts: [[-0.17, 0, 0.13], [0.17, 0, -0.13]] }],
      ['tube', { m: 'trim', r: 0.011, pts: [[0.09, 0.12, 0.245], [0.09, 0.262, 0.235], [0.09, 0.262, 0.08]] }], ['tube', { m: 'trim', r: 0.011, pts: [[-0.2, 0.12, 0.245], [-0.2, 0.262, 0.235], [-0.2, 0.262, 0.02]] }],
      // bridge, vents, lamps
      ['plate', { m: 'hull', at: [0.44, 0, 0], y: [0.12, 0.235], b: 0.024, slope: 0.03, shape: [[-0.14, -0.12], [0.08, -0.12], [0.15, -0.07], [0.15, 0.07], [0.08, 0.12], [-0.14, 0.12]] }], ['tube', { m: 'amber', r: 0.012, pts: [[0.47, 0.228, 0.087], [0.535, 0.22, 0.075], [0.563, 0.212, 0.03], [0.563, 0.212, -0.03], [0.535, 0.22, -0.075]] }], ['plate', { m: 'hull2', at: [0.385, 0, -0.04], y: [0.22, 0.262], b: 0.012, slope: 0.01, shape: box(-0.055, 0.055, -0.04, 0.04) }],
      ['plate', { m: 'dark', sym: 1, on: [0.44, 0.27, 0], y: [-0.01, 0.016], b: 0.006, shape: box(-0.07, 0.07, -0.028, 0.028), frame: [0.012, 'hull2', 'hole'] }], ['plate', { m: 'cyan', sym: 1, on: 1, each: [[-0.02, 0.45, 0], [0.06, 0.45, 0], [0.14, 0.45, 0], [0.4, 0.45, 0], [0.5, 0.45, 0]], y: [-0.005, 0.014], b: 0.004, shape: box(-0.022, 0.022, -0.01, 0.01) }],
      ['lathe', { m: 'pod', at: [0, 0, 0], prof: [[-0.6, 0.08, 'dark'], [-0.59, 0.125], [-0.54, 0.14], [-0.53, 0]] }], ['engine', { at: [-0.72, 0, 0], r: 0.1, len: 0.14, shell: 'pod', small: 1 }],
      // engine pods
      ['lathe', { m: 'pod', sym: 1, at: [0, 0.02, 0.345], prof: [[-0.56, 0.07, 'dark'], [-0.55, 0.1, 'dark'], [-0.52, 0.105], [-0.5, 0.125], [-0.34, 0.135, 'cyan'], [-0.32, 0.135], [-0.22, 0.12, 'dark'], [-0.18, 0.09, 'dark'], [-0.17, 0]] }],
      ['plate', { m: 'pod', sym: 1, at: [-0.42, 0.145, 0.35], y: [-0.02, 0.022], b: 0.01, shape: box(-0.08, 0.08, -0.028, 0.028) }], ['plate', { m: 'pod', sym: 1, y: [0, 0.03], b: 0.01, shape: [[-0.5, 0.44], [-0.36, 0.44], [-0.38, 0.51], [-0.5, 0.52]] }], ['tube', { m: 'dark', sym: 1, r: 0.017, pts: [[-0.2, 0.06, 0.36], [-0.13, 0.07, 0.36], [-0.09, 0.06, 0.3]] }],
      ['engine', { at: [-0.71, 0.02, 0.345], sym: 1, r: 0.11, len: 0.16, shell: 'pod', flute: 11 }],
    ] },
    npc_trader: { name: 'Trader', family: 'hauler', aspect: 184 / 384, unarmed: 1, mats: { hull: [0xefe6d2, 'paint', 0.36, 0.35, 0.02], hull2: [0xdccfb4, 'paint', 0.36, 0.4, 0.03], belly: [0xa89a86, 'paint', 0.3, 0.5, 0.05], trim: [0xdba63c, 'metal', 0.6, 0.35, 0.04], dark: [0x4c4a48, 'metal', 0.4, 0.5, 0.05], leather: [0xc87a34, 'paint', 0.3, 0.6, 0.05], rope: [0xa85c28, 'cloth', 0.2, 0.3], glass: [0x18b4d0, 'glass', 0.9, 0], white: [0xffffff, 'glow', 0.4, 0] }, jet: { idle: [0xd8fbff, 0x1aa4ff], hot: [0xeafdff, 0x28b4ff] }, tow: [-0.24, 0.17, 0], parts: [
      ['hull', { m: 'hull', round: 2.2, secs: [[-0.31, 0.12, 0.11, 0.11], [-0.2, 0.19, 0.15, 0.15], [0.2, 0.28, 0.17, 0.18], [0.42, 0.295, 0.165, 0.18], [0.66, 0.25, 0.14, 0.15], [0.84, 0.16, 0.1, 0.11], [0.95, 0.06, 0.05, 0.05], [0.985, 0.01, 0.01, 0.01]], cols: [-0.31, -0.02, 0.36, 0.74, 0.985], rows: [0, 0.5, 1], key: { h: 'hull', b: 'belly' }, paint: 'hhhh bbbb', bands: [{ m: 'trim', x: [0.44, 0.92], q: [0.36, 0.44], h: 0.012 }, { m: 'trim', x: [-0.18, -0.1], q: [0, 0.5], h: 0.012 }] }],
      ['lathe', { m: 'hull', sym: 1, at: [0, -0.01, 0.315], rot: [0, 6, 0], sq: [1, 1], seg: 20, prof: [[-0.225, 0.11, 'dark'], [-0.22, 0.132], [-0.15, 0.14, 'trim'], [-0.08, 0.142], [0.08, 0.135], [0.25, 0.09], [0.38, 0.03], [0.4, 0]] }],
      ['tube', { m: 'trim', sym: 1, r: 0.013, pts: [[-0.1, 0.125, 0.225], [0.1, 0.15, 0.19], [0.36, 0.13, 0.185]] }],
      // blue canopy, and the parcel tied on with rope
      ['lathe', { m: 'hull2', axis: 'y', at: [0.535, 0.09, 0], prof: [[0, 0.215], [0.03, 0.212], [0.045, 0.19], [0.05, 0]] }], ['dome', { m: 'glass', at: [0.535, 0.12, 0], r: [0.185, 0.15, 0.185], ribs: 0, rim: 'hull2' }],
      ['plate', { m: 'leather', at: [0.09, 0, 0], rot: [0, -2, 0], y: [0.12, 0.275], b: 0.028, slope: 0.01, shape: box(-0.19, 0.19, -0.155, 0.155) }], ['tube', { m: 'rope', r: 0.014, repeat: [2, 0.16, 0, 0], pts: [[0.015, 0.14, -0.175], [0.015, 0.268, -0.15], [0.015, 0.288, 0], [0.015, 0.268, 0.15], [0.015, 0.14, 0.175]] }], ['tube', { m: 'rope', r: 0.014, pts: [[-0.12, 0.14, 0.02], [-0.1, 0.268, 0.02], [0.09, 0.29, 0], [0.27, 0.268, -0.02], [0.3, 0.14, -0.02]] }], ['lathe', { m: 'rope', axis: 'y', at: [0.1, 0.27, 0], prof: [[0, 0.036], [0.035, 0.034], [0.045, 0]] }],
      ['lathe', { m: 'dark', prof: [[-0.41, 0.1], [-0.4, 0.112], [-0.3, 0.115], [-0.29, 0]] }], ['engine', { at: [-0.43, 0, 0], r: 0.085, len: 0.05, small: 1 }],
      ['engine', { at: [-0.5, -0.01, 0.34], sym: 1, r: 0.14, len: 0.27, shell: 'dark', lip: 'trim', waist: 0.52 }], ['lathe', { m: 'trim', sym: 1, at: [0, -0.01, 0.338], prof: [[-0.275, 0.075], [-0.27, 0.095], [-0.235, 0.095], [-0.23, 0.07]] }],
    ] },
    npc_tug: { name: 'Treasure tug', family: 'hauler', aspect: 252 / 384, mats: { hull: [0xe6e0d4, 'paint', 0.4, 0.6, 0.04], hull2: [0x1f6e72, 'paint', 0.44, 0.5, 0.07], belly: [0x54606a, 'paint', 0.3, 0.7, 0.08], trim: [0xcf9a44, 'metal', 0.62, 0.4, 0.05], dark: [0x3c4046, 'metal', 0.5, 0.5, 0.05], steel: [0x8c939c, 'metal', 0.6, 0.4, 0.05], cyan: [0x58f0ff, 'glow', 0.4, 0], amber: [0xffc23c, 'glow', 0.4, 0] }, jet: { idle: [0xdcfaff, 0x1e7cff], hot: [0xeefcff, 0x2c94ff] }, tow: [-0.52, 0.23, 0], parts: [
      ['hull', { m: 'hull', round: 2.7, secs: [[-0.62, 0.15, 0.14, 0.15], [-0.52, 0.19, 0.17, 0.18], [-0.24, 0.235, 0.19, 0.21], [0.02, 0.3, 0.2, 0.22], [0.24, 0.305, 0.195, 0.21], [0.5, 0.235, 0.17, 0.18], [0.76, 0.15, 0.12, 0.13], [0.93, 0.085, 0.075, 0.08], [0.98, 0.05, 0.04, 0.05]], cols: [-0.62, -0.48, -0.24, 0.1, 0.4, 0.52, 0.72, 0.98], rows: [0, 0.26, 0.5, 1], key: { w: 'hull', t: 'hull2', g: 'trim', b: 'belly' }, paint: 'twwwwww twwwwtw bbbbbbb', bands: [{ m: 'trim', x: [-0.5, -0.45], q: [0, 0.5], h: 0.014 }, { m: 'trim', x: [0.17, 0.215], q: [0, 0.5], h: 0.01 }, { m: 'trim', x: [0.505, 0.55], q: [0.12, 0.5], h: 0.012 }, { m: 'trim', x: [0.72, 0.765], q: [0.12, 0.5], h: 0.012 }] }],
      ['plate', { m: 'hull2', y: [0.14, 0.225], at: [-0.37, 0, 0], b: 0.016, slope: 0.012, shape: box(-0.17, 0.12, -0.05, 0.05) }], ['plate', { m: 'cyan', at: [-0.28, 0.22, 0], y: [0, 0.012], b: 0.004, shape: box(-0.017, 0.017, -0.035, 0.035) }],
      // the treasure chest
      ['plate', { m: 'dark', at: [0.1, 0, 0], y: [0.14, 0.23], b: 0.014, shape: [[-0.28, -0.13], [-0.2, -0.21], [0.2, -0.21], [0.28, -0.13], [0.28, 0.13], [0.2, 0.21], [-0.2, 0.21], [-0.28, 0.13]] }], ['plate', { m: 'hull2', at: [0.1, 0, 0], y: [0.18, 0.33], b: 0.03, slope: 0.024, shape: [[-0.255, -0.12], [-0.185, -0.185], [0.185, -0.185], [0.255, -0.12], [0.255, 0.12], [0.185, 0.185], [-0.185, 0.185], [-0.255, 0.12]], rivets: [0.085, 0.013, 'trim'] }],
      ['plate', { m: 'dark', each: [[-0.025, 0, 0], [0.225, 0, 0]], y: [0.2, 0.345], b: 0.014, slope: 0.012, shape: box(-0.026, 0.026, -0.19, 0.19), rivets: [0.12, 0.009, 'trim'] }], ['plate', { m: 'trim', each: [[-0.025, 0.34, 0], [0.225, 0.34, 0]], y: [0, 0.022], b: 0.006, shape: box(-0.036, 0.036, -0.036, 0.036), frame: [0.016, 'trim', 'hole'] }],
      ['plate', { m: 'cyan', sym: 1, at: [-0.06, 0.225, 0.2], repeat: [6, 0.065, 0, 0], y: [0, 0.014], b: 0.004, shape: box(-0.018, 0.018, -0.009, 0.009) }], ['plate', { m: 'cyan', sym: 1, on: 1, each: [[0.03, 0.34, 0], [0.13, 0.35, 0], [0.28, 0.32, 0], [0.46, 0.33, 0], [0.63, 0.33, 0]], y: [-0.01, 0.018], b: 0.007, shape: box(-0.026, 0.026, -0.016, 0.016) }],
      // bridge
      ['plate', { m: 'hull', at: [0.62, 0, 0], y: [0.1, 0.225], b: 0.02, slope: 0.03, shape: [[-0.16, -0.095], [0.09, -0.095], [0.165, -0.045], [0.165, 0.045], [0.09, 0.095], [-0.16, 0.095]] }], ['tube', { m: 'trim', r: 0.011, pts: [[0.67, 0.2, 0.083], [0.735, 0.19, 0.066], [0.765, 0.185, 0.022], [0.765, 0.185, -0.022], [0.735, 0.19, -0.066], [0.67, 0.2, -0.083]] }], ['plate', { m: 'cyan', sym: 1, each: [[0.7, 0.215, 0.045, 0, -35, 0], [0.63, 0.218, 0.055, 0, 0, 0]], y: [0, 0.012], b: 0.004, shape: box(-0.02, 0.02, -0.01, 0.01) }], ['plate', { m: 'amber', sym: 1, at: [0.53, 0.218, 0.05], y: [0, 0.012], b: 0.004, shape: box(-0.016, 0.016, -0.012, 0.012) }],
      // engine pods, banded in gold
      ['lathe', { m: 'hull2', sym: 1, at: [0, 0.02, 0.435], prof: [[-0.56, 0.12, 'dark'], [-0.55, 0.155, 'dark'], [-0.53, 0.175, 'trim'], [-0.45, 0.19], [-0.32, 0.198], [-0.14, 0.186, 'trim'], [-0.065, 0.17, 'hull'], [-0.01, 0.15], [0.08, 0.105, 'trim'], [0.13, 0.075, 'dark'], [0.15, 0.04, 'dark'], [0.16, 0]] }], ['plate', { m: 'dark', sym: 1, at: [-0.31, 0.212, 0.44], y: [-0.02, 0.012], b: 0.006, shape: box(-0.19, 0.19, -0.028, 0.028) }], ['plate', { m: 'trim', sym: 1, at: [-0.33, 0.212, 0.44], y: [-0.02, 0.026], b: 0.01, shape: box(-0.09, 0.09, -0.06, 0.06), frame: [0.018, 'trim', 'cyan'] }],
      ['plate', { m: 'trim', sym: 1, at: [-0.29, 0.03, 0.245], y: [-0.05, 0.1], b: 0.012, shape: box(-0.06, 0.06, -0.05, 0.05) }], ['tube', { m: 'trim', sym: 1, r: 0.026, pts: [[0.24, 0.04, 0.3], [0.25, 0.03, 0.42]] }], ['gun', { kind: 'twin', sym: 1, at: [0.18, 0.03, 0.425], r: 0.042, len: 0.12, bar: 0.13, gap: 0.018 }],
      ['engine', { at: [-0.69, 0.02, 0.435], sym: 1, r: 0.14, len: 0.14, shell: 'dark', lip: 'steel', flute: 14 }], ['engine', { at: [-0.67, 0, 0], r: 0.11, len: 0.07, shell: 'dark', small: 1 }],
    ] },
    reva: { name: 'Reva', family: 'hauler', aspect: 1, mats: { hull: [0xb4502f, 'paint', 0.36, 0.7, 0.07], hull2: [0x8f3c26, 'paint', 0.34, 0.8, 0.08], belly: [0x5c2c20, 'paint', 0.3, 0.8, 0.1], yellow: [0xf0ae24, 'paint', 0.4, 0.5, 0.03], steel: [0x86888e, 'metal', 0.6, 0.5, 0.05], glass: [0x3c3e44, 'glass', 0.9, 0], rivet: [0x7c3a28, 'metal', 0.5, 0.5, 0.05] }, jet: { idle: [0xe4feff, 0x2cc4ff], hot: [0xfff2b4, 0xff7a18] }, tow: [-0.45, 0.17, 0], parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.5, 0.94], [0.9, 0.5], [1, 0], [0.86, -0.6], [0, -1]], lin: 1, secs: [[-0.33, 0.2, 0.13, 0.13], [0.0, 0.21, 0.145, 0.14], [0.24, 0.195, 0.135, 0.13], [0.52, 0.145, 0.105, 0.1], [0.94, 0.02, 0.02, 0.02], [0.97, 0.005, 0.005, 0.005]], cols: [-0.33, 0.52, 0.97], rows: [0, 0.6, 1], key: { h: 'hull', b: 'belly' }, paint: 'hh bb', rake: 0.12 }],
      ['studs', { m: 'rivet', sym: 1, r: 0.0125, pts: [[-0.27, 0.34], [-0.16, 0.34], [-0.05, 0.34], [0.06, 0.34], [0.17, 0.34], [0.28, 0.34], [0.38, 0.34], [0.62, 0.3], [0.72, 0.28], [0.82, 0.24], [0.62, 0.08]] }],
      ['hull', { m: 'hull2', prof: [[0, 1], [0.8, 0.95], [1, 0.6], [1, -0.4], [0.7, -1], [0, -1]], lin: 1, secs: [[-0.55, 0.185, 0.12, 0.12], [-0.52, 0.2, 0.14, 0.135], [-0.335, 0.205, 0.14, 0.135]], cols: [-0.55, -0.335], rows: [0, 0.6, 1], key: { h: 'hull', b: 'belly' }, paint: 'h b', rivet: 1 }],
      ['plate', { m: 'hull', at: [-0.44, 0, 0], y: [0.11, 0.17], b: 0.012, shape: box(-0.08, 0.09, -0.12, 0.1), rivets: [0.2, 0.011, 'rivet'] }], ['plate', { m: 'hole', at: [-0.38, 0.165, -0.075], repeat: [4, 0, 0, 0.045], y: [0, 0.012], b: 0.004, shape: box(-0.045, 0.045, -0.013, 0.013) }],
      ['plate', { m: 'yellow', sym: 1, y: [-0.02, 0.03], b: 0.01, taper: [0.2, 0.55, 0.6], shape: [[-0.42, 0.18], [0.05, 0.18], [-0.38, 0.545], [-0.63, 0.545]] }], ['plate', { m: 'hull', sym: 1, y: [-0.024, 0.036], b: 0.008, taper: [0.2, 0.55, 0.65], shape: [[-0.425, 0.17], [-0.1, 0.17], [-0.415, 0.485], [-0.595, 0.485]] }],
      // canopy with its long fairing
      ['plate', { m: 'hull', at: [0.08, 0, 0], y: [0.1, 0.17], b: 0.018, slope: 0.02, shape: [[-0.13, -0.06], [-0.09, -0.1], [0.08, -0.1], [0.14, -0.05], [0.34, -0.022], [0.34, 0.022], [0.14, 0.05], [0.08, 0.1], [-0.09, 0.1], [-0.13, 0.06]] }], ['plate', { m: 'glass', at: [0.08, 0, 0], y: [0.14, 0.196], b: 0.02, slope: 0.012, shape: [[-0.1, -0.045], [-0.07, -0.076], [0.07, -0.076], [0.1, -0.045], [0.1, 0.045], [0.07, 0.076], [-0.07, 0.076], [-0.1, 0.045]] }],
      ['plate', { m: 'hull', at: [-0.125, 0, -0.24], y: [-0.03, 0.07], b: 0.014, shape: box(-0.06, 0.05, -0.05, 0.05) }], ['lathe', { m: 'lamp', axis: 'y', at: [-0.12, 0.07, -0.245], prof: [[-0.01, 0.034, 'trim'], [0.008, 0.026], [0.02, 0]] }],
      ['tube', { m: 'hull', sym: 1, r: 0.017, pts: [[0.08, 0.02, 0.2], [0.11, 0.02, 0.255], [0.26, 0.02, 0.24], [0.37, 0.02, 0.2], [0.38, 0.02, 0.17]] }], ['lathe', { m: 'lamp', at: [0.35, 0.05, -0.215], axis: 'y', prof: [[0, 0.02], [0.012, 0]] }],
      ['gun', { kind: 'twin', at: [0.08, 0.0, 0.285], r: 0.036, len: 0.12, bar: 0.29, gap: 0.016, tip: 'hull' }],
      ['lathe', { m: 'steel', prof: [[-0.65, 0.09, 'dark'], [-0.64, 0.115], [-0.56, 0.12, 'dark'], [-0.54, 0]] }], ['engine', { at: [-0.75, 0, 0], r: 0.09, len: 0.12, flute: 10 }],
    ] },

    // ── the player's other hulls ──
    atlas: { name: 'Atlas', family: 'hauler', aspect: 219 / 344, tow: [-0.36, 0.215, 0], mounts: [[0.06, 0.03, 0.33, 0.58], [0.06, 0.03, -0.33, 0.58]], parts: [
      ['hull', { m: 'hull', round: 3, secs: [[-0.5, 0.18, 0.12, 0.13], [-0.42, 0.225, 0.155, 0.16], [-0.1, 0.235, 0.17, 0.18], [0.06, 0.215, 0.165, 0.175], [0.44, 0.2, 0.155, 0.165], [0.62, 0.155, 0.125, 0.135], [0.76, 0.095, 0.08, 0.09], [0.81, 0.07, 0.06, 0.065]], cols: [-0.5, -0.36, 0.02, 0.16, 0.34, 0.44, 0.6, 0.81], rows: [0, 0.2, 0.36, 0.56, 1], key: { t: 'hull', c: 'cream', o: 'orange', b: 'belly', d: 'hull2' },
        paint: 'dtcoccc ttttccc ttottcc bbbbbbb', port: 'dtcoctc ttcctcc tttcttc bbbbbbb', bands: [{ m: 'trim', x: [0.0, 0.035], q: [0, 0.56], h: 0.012 }, { m: 'trim', x: [0.755, 0.79], q: [0, 1], h: 0.012 }, { m: 'pBlue', x: [0.07, 0.14], q: [0.24, 0.36], h: 0.006, side: 1 }, { m: 'pOrange', x: [-0.2, -0.12], q: [0.24, 0.36], h: 0.006, side: -1 }] }],
      // nose: docking ring, two eyes and the round canopy
      ['lathe', { m: 'trim', prof: [[0.79, 0.05], [0.83, 0.048], [0.835, 0.085], [0.865, 0.085], [0.87, 0.04], [0.895, 0.038], [0.895, 0]] }], ['dome', { m: 'glass', at: [0.5, 0.125, 0], r: [0.12, 0.085, 0.12], ribs: 1, rim: 'trim' }],
      ['plate', { m: 'trim', sym: 1, on: [0.68, 0.19, 0], y: [-0.01, 0.022], b: 0.008, shape: [[-0.075, -0.035], [0.04, -0.04], [0.065, 0.0], [0.03, 0.05], [-0.06, 0.05]], frame: [0.018, 'trim', 'port'] }],
      ['tube', { m: 'trim', sym: 1, r: 0.015, pts: [[0.56, 0.0, 0.17], [0.6, 0.0, 0.205], [0.73, 0.0, 0.205]] }], ['lathe', { m: 'trim', sym: 1, at: [0.75, 0, 0.205], prof: [[-0.02, 0.018], [-0.015, 0.03], [0.02, 0.028], [0.025, 0]] }],
      // square portholes, orange deck hatch
      ['plate', { m: 'trim', sym: 1, on: [0.3, 0.3, 0], y: [-0.01, 0.028], b: 0.01, shape: [[-0.08, -0.025], [-0.06, -0.045], [0.06, -0.045], [0.08, -0.025], [0.08, 0.025], [0.06, 0.045], [-0.06, 0.045], [-0.08, 0.025]], frame: [0.02, 'trim', 'port'] }], ['plate', { m: 'orange', at: [0.25, 0, 0], y: [0.145, 0.178], b: 0.01, shape: box(-0.075, 0.075, -0.07, 0.07), rivets: [0.07, 0.007, 'trim'] }], ['tube', { m: 'trim', r: 0.012, pts: [[0.22, 0.175, 0], [0.225, 0.205, 0], [0.275, 0.205, 0], [0.28, 0.175, 0]] }],
      // aft deck: two dark rails and the big brass gauge
      ['plate', { m: 'dark', sym: 1, at: [-0.33, 0, 0.095], y: [0.12, 0.215], b: 0.016, shape: [[-0.15, -0.018], [0.1, -0.018], [0.14, 0], [0.1, 0.018], [-0.15, 0.018]] }], ['plate', { m: 'trim', at: [-0.33, 0, 0], y: [0.12, 0.2], b: 0.02, slope: 0.012, shape: box(-0.12, 0.1, -0.055, 0.055), rivets: [0.08, 0.007, 'steel'] }], ['tube', { m: 'steel', closed: 1, r: 0.012, circle: [[-0.36, 0.215, 0], 0.035] }],
      ['lathe', { axis: 'y', at: [-0.11, 0.15, 0], prof: [[0, 0.085, 'trim'], [0.035, 0.08, 'trim'], [0.045, 0.062, 'trim'], [0.035, 0.05, 'port'], [0.045, 0]] }], ['plate', { m: 'trim', at: [0.025, 0, 0], y: [0.15, 0.19], b: 0.01, shape: box(-0.03, 0.03, -0.04, 0.04) }],
      // wings in three colours, brass tips
      ['plate', { m: 'cream', sym: 1, y: [-0.045, 0.045], b: 0.014, taper: [0.2, 0.45, 0.6], shape: [[0.06, 0.18], [-0.13, 0.4], [-0.16, 0.43], [-0.36, 0.43], [-0.45, 0.24], [-0.45, 0.16]] }], ['plate', { m: 'orange', sym: 1, y: [-0.05, 0.052], b: 0.01, taper: [0.2, 0.45, 0.62], shape: [[-0.03, 0.27], [-0.16, 0.42], [-0.265, 0.42], [-0.265, 0.27]] }], ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.052], b: 0.01, taper: [0.2, 0.45, 0.62], shape: [[-0.34, 0.27], [-0.34, 0.42], [-0.365, 0.42], [-0.43, 0.27]] }],
      ['plate', { m: 'orange', sym: 1, y: [-0.04, 0.054], b: 0.01, shape: [[0.07, 0.18], [-0.01, 0.25], [-0.05, 0.25], [-0.0, 0.18]] }], ['lathe', { m: 'trim', sym: 1, at: [0, 0, 0.44], prof: [[-0.375, 0], [-0.37, 0.022], [-0.35, 0.028], [-0.17, 0.028], [-0.15, 0.022], [-0.145, 0]] }],
      ['lathe', { m: 'trim', sym: 1, axis: 'y', at: [-0.23, 0.02, 0.235], prof: [[0, 0.075], [0.05, 0.07], [0.09, 0.05], [0.105, 0]] }], ['plate', { m: 'dark', sym: 1, at: [-0.355, 0, 0.245], y: [0.02, 0.09], b: 0.012, shape: box(-0.055, 0.05, -0.05, 0.05), frame: [0.018, 'trim', 'hole'] }], ['plate', { m: 'cream', sym: 1, at: [-0.105, 0.04, 0.24], rot: [0, 25, 0], y: [0, 0.05], b: 0.012, shape: box(-0.04, 0.04, -0.035, 0.035) }],
      // ribbed tanks along the hull, gun shelves before the wings
      ['lathe', { m: 'pink', sym: 1, at: [0, 0.03, 0.225], prof: [[0.02, 0], [0.02, 0.026, 'trim'], [0.06, 0.028, 'trim'], [0.065, 0.044], [0.15, 0.046], [0.155, 0.03, 'trim'], [0.19, 0.03, 'trim'], [0.195, 0.046], [0.24, 0.046, 'trim'], [0.25, 0.046, 'trim'], [0.26, 0.046], [0.32, 0.044], [0.325, 0.028, 'trim'], [0.38, 0.024, 'trim'], [0.385, 0]] }],
      ['plate', { m: 'belly', sym: 1, y: [-0.035, 0.03], b: 0.01, shape: [[-0.02, 0.19], [0.14, 0.19], [0.13, 0.37], [0.1, 0.39], [0.02, 0.39], [-0.01, 0.37]] }],
      ['lathe', { m: 'pink', sym: 1, at: [0, 0.01, 0.125], prof: [[-0.56, 0.07, 'dark'], [-0.55, 0.1], [-0.5, 0.108, 'trim'], [-0.47, 0.11, 'trim'], [-0.46, 0]] }], ['engine', { at: [-0.62, 0.01, 0.125], sym: 1, r: 0.085, len: 0.09, flute: 11 }],
    ] },

    aegis: { name: 'Aegis', family: 'hauler', aspect: 227 / 379, tow: [-0.2, 0.225, 0], mounts: [[0.44, 0.18, 0.1, 0.5], [0.11, 0.03, 0.29, 0.54], [0.11, 0.03, -0.29, 0.54]], parts: [
      ['hull', { m: 'cream', round: 3.4, secs: [[-0.34, 0.18, 0.13, 0.14], [-0.28, 0.205, 0.155, 0.165], [0.1, 0.215, 0.17, 0.18], [0.46, 0.205, 0.16, 0.17], [0.6, 0.175, 0.14, 0.145]], cols: [-0.34, -0.12, 0.03, 0.17, 0.35, 0.47, 0.6], rows: [0, 0.2, 0.38, 0.58, 1], key: { t: 'hull', c: 'cream', o: 'orange', b: 'belly', g: 'trim' }, rivet: 1,
        paint: 'ttcoct tcctoc tcotct bbbbbb', port: 'tctoct ttcccc ctctto bbbbbb', bands: [{ m: 'trim', x: [0.33, 0.37], q: [0, 0.58], h: 0.014 }, { m: 'pBlue', x: [0.22, 0.31], q: [0.22, 0.37], h: 0.006, side: 1 }, { m: 'pPink', x: [0.05, 0.13], q: [0.4, 0.54], h: 0.006, side: 1 }, { m: 'trim', x: [0.56, 0.6], q: [0, 1], h: 0.016 }] }],
      // the caged bow with lit windows
      ['lathe', { m: 'glass', sq: [0.84, 1], seg: 24, prof: [[0.59, 0.168, 'trim'], [0.63, 0.168], [0.72, 0.138, 'trim'], [0.745, 0.13, 'orange'], [0.77, 0.115, 'orange'], [0.795, 0.1, 'trim'], [0.83, 0.075, 'steel'], [0.865, 0.03, 'steel'], [0.87, 0]] }], ['tube', { m: 'trim', sym: 1, each: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 34, 0, 0], [0, 0, 0, 68, 0, 0], [0, 0, 0, -30, 0, 0]], r: 0.016, pts: [[0.6, 0.02, 0.166], [0.67, 0.02, 0.154], [0.74, 0.015, 0.132]] }],
      // raised cockpit to port, orange hatch with a gauge to starboard
      ['plate', { m: 'glass', at: [0.45, 0, -0.085], y: [0.11, 0.245], b: 0.02, slope: 0.03, shape: [[-0.09, -0.078], [0.065, -0.078], [0.125, -0.032], [0.125, 0.032], [0.065, 0.078], [-0.09, 0.078]] }], ['plate', { m: 'hull', at: [0.45, 0, -0.085], y: [0.11, 0.265], b: 0.02, slope: 0.024, shape: [[-0.1, -0.084], [-0.01, -0.084], [0.012, 0], [-0.01, 0.084], [-0.1, 0.084]] }], ['tube', { m: 'trim', each: [[0.45, 0, -0.11], [0.45, 0, -0.06]], r: 0.009, pts: [[-0.005, 0.25, 0], [0.075, 0.244, 0], [0.122, 0.17, 0]] }], ['tube', { m: 'trim', at: [0.45, 0.165, -0.085], closed: 1, r: 0.011, pts: [[-0.1, 0, -0.082], [0.065, 0, -0.082], [0.125, 0, -0.034], [0.125, 0, 0.034], [0.065, 0, 0.082], [-0.1, 0, 0.082]] }],
      ['plate', { m: 'orange', at: [0.25, 0, 0.03], y: [0.14, 0.2], b: 0.014, slope: 0.01, shape: box(-0.075, 0.075, -0.09, 0.09), rivets: [0.08, 0.0075, 'trim'] }], ['lathe', { axis: 'y', at: [0.255, 0.195, 0.02], prof: [[0, 0.052, 'trim'], [0.022, 0.048, 'trim'], [0.022, 0.036, 'cream'], [0.026, 0.008, 'dark'], [0.034, 0]] }],
      ['plate', { m: 'hull', at: [0.48, 0, 0.1], y: [0.12, 0.178], b: 0.014, slope: 0.012, shape: [[-0.1, -0.05], [0.08, -0.05], [0.1, 0], [0.08, 0.05], [-0.1, 0.05]] }],
      // engine-room deck: intake, brass boxes, hoses
      ['plate', { m: 'steel', at: [-0.16, 0, -0.135], rot: [0, -4, 0], y: [0.09, 0.2], b: 0.018, slope: 0.016, shape: [[-0.13, -0.055], [0.05, -0.055], [0.11, 0.0], [0.08, 0.05], [-0.13, 0.05]] }], ['plate', { m: 'trim', at: [-0.17, 0, 0.13], y: [0.09, 0.19], b: 0.018, slope: 0.012, shape: [[-0.12, -0.055], [0.06, -0.055], [0.1, 0], [0.06, 0.055], [-0.12, 0.055]], rivets: [0.08, 0.007, 'steel'] }], ['lathe', { axis: 'y', each: [[-0.22, 0.185, 0.13], [-0.135, 0.185, 0.13]], prof: [[0, 0.032, 'trim'], [0.015, 0.03, 'trim'], [0.015, 0.02, 'port'], [0.02, 0]] }],
      ['plate', { m: 'dark', at: [-0.27, 0, 0], y: [0.12, 0.17], b: 0.01, shape: box(-0.05, 0.05, -0.07, 0.07), frame: [0.014, 'trim', 'hole'] }], ['plate', { m: 'trim', at: [0.1, 0, -0.12], y: [0.12, 0.2], b: 0.012, shape: box(-0.065, 0.065, -0.042, 0.042), frame: [0.018, 'trim', 'port'] }], ['tube', { m: 'trim', closed: 1, r: 0.013, circle: [[-0.2, 0.225, 0], 0.036] }], ['lathe', { m: 'steel', axis: 'y', at: [-0.2, 0.14, 0], prof: [[0, 0.05], [0.05, 0.04], [0.085, 0.02], [0.09, 0]] }],
      ['tube', { m: 'pink', r: 0.017, pts: [[-0.13, 0.19, 0.02], [-0.02, 0.2, 0.03], [0.06, 0.2, 0.05], [0.12, 0.2, 0.11], [0.09, 0.16, 0.17]] }], ['tube', { m: 'dark', r: 0.012, pts: [[-0.12, 0.18, -0.02], [0.0, 0.2, -0.01], [0.09, 0.2, 0.03], [0.17, 0.19, 0.04]] }],
      // wings: orange root edge, teal patches, brass tip bars
      ['plate', { m: 'cream', sym: 1, y: [-0.045, 0.045], b: 0.013, taper: [0.2, 0.42, 0.6], shape: [[0.06, 0.18], [-0.07, 0.4], [-0.25, 0.4], [-0.29, 0.18]] }], ['plate', { m: 'orange', sym: 1, y: [-0.05, 0.05], b: 0.008, taper: [0.2, 0.42, 0.62], shape: [[-0.225, 0.2], [-0.21, 0.395], [-0.255, 0.395], [-0.295, 0.2]] }], ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.05], b: 0.008, taper: [0.2, 0.42, 0.62], shape: [[0.055, 0.19], [-0.065, 0.395], [-0.1, 0.395], [0.0, 0.19]] }],
      ['plate', { m: 'hull', sym: 1, at: [-0.15, 0, 0.29], rot: [0, 12, 0], y: [0, 0.047], b: 0.004, taper: [0, 0.2, 0.9], shape: [[-0.04, -0.035], [0.015, -0.045], [0.045, 0], [0.02, 0.045], [-0.035, 0.035]] }], ['lathe', { m: 'trim', sym: 1, at: [0, 0, 0.408], prof: [[-0.265, 0], [-0.26, 0.022], [-0.24, 0.027], [-0.08, 0.027], [-0.06, 0.022], [-0.055, 0]] }],
      // armour: side skirts, missile rack, gun shelves
      ['plate', { m: 'trim', sym: 1, y: [-0.07, 0.05], b: 0.012, shape: [[0.15, 0.17], [0.34, 0.17], [0.33, 0.25], [0.17, 0.25]], frame: [0.02, 'trim', 'hull'] }], ['plate', { m: 'dark', sym: 1, at: [0.47, 0.01, 0.205], y: [-0.04, 0.06], b: 0.01, shape: box(-0.08, 0.08, -0.035, 0.035) }], ['lathe', { m: 'steel', sym: 1, at: [0.4, 0.075, 0.21], repeat: [4, 0.046, 0, 0], axis: 'y', prof: [[-0.03, 0.021], [0.005, 0.02], [0.005, 0.013, 'hole'], [-0.01, 0]] }],
      ['plate', { m: 'belly', sym: 1, y: [-0.035, 0.03], b: 0.01, shape: [[0.04, 0.19], [0.19, 0.19], [0.18, 0.34], [0.15, 0.355], [0.07, 0.355], [0.05, 0.34]] }],
      ['engine', { at: [-0.45, 0.01, 0.135], sym: 1, r: 0.09, len: 0.12, flute: 10 }], ['engine', { at: [-0.41, 0.01, 0], r: 0.06, len: 0.08, small: 1 }],
    ] },

    krag_warbarge: { name: 'Krag Warbarge', family: 'krag', aspect: 206 / 381, tow: [-0.4, 0.2, 0], mounts: [[-0.06, 0.045, 0.295, 0.54], [-0.06, 0.045, -0.295, 0.54]], mats: { plum: [0x7a5250, 'paint', 0.36, 0.8, 0.1], plum2: [0x5f4046, 'paint', 0.36, 0.8, 0.1] }, parts: [
      ['hull', { m: 'plum', round: 2.7, rivet: 1, secs: [[-0.43, 0.215, 0.15, 0.17], [-0.36, 0.23, 0.165, 0.18], [0.0, 0.22, 0.165, 0.18], [0.12, 0.195, 0.155, 0.17], [0.58, 0.19, 0.15, 0.165], [0.72, 0.16, 0.125, 0.14], [0.81, 0.12, 0.09, 0.1], [0.84, 0.095, 0.07, 0.08]], cols: [-0.43, -0.2, 0.02, 0.11, 0.37, 0.58, 0.72, 0.84], rows: [0, 0.24, 0.44, 0.62, 1], key: { p: 'plum', q: 'plum2', r: 'hull', b: 'belly' }, paint: 'pqpppqp ppqqprp qppqqpp bbbbbbb',
        bands: [{ m: 'trim', x: [0.0, 0.035], q: [0, 0.62], h: 0.016 }, { m: 'trim', x: [0.35, 0.375], q: [0, 0.62], h: 0.012 }, { m: 'trim', x: [0.59, 0.66], q: [0, 1], h: 0.03 }, { m: 'trim', x: [0.8, 0.838], q: [0, 1], h: 0.016 }] }],
      // three funnels on hexagon flanges
      ['plate', { m: 'trim', each: [[-0.3, 0, -0.145], [-0.07, 0, -0.1], [-0.3, 0, 0.1]], y: [0.1, 0.2], b: 0.014, slope: 0.012, shape: [[0.105, 0], [0.053, 0.092], [-0.053, 0.092], [-0.105, 0], [-0.053, -0.092], [0.053, -0.092]] }], ['lathe', { m: 'bronze', axis: 'y', each: [[-0.3, 0, -0.145], [-0.07, 0, -0.1], [-0.3, 0, 0.1]], prof: [[0.19, 0.085], [0.22, 0.082], [0.225, 0.066, 'dark'], [0.25, 0.066, 'cage'], [0.268, 0.066, 'dark'], [0.31, 0.068, 'trim'], [0.312, 0.084, 'trim'], [0.345, 0.084, 'trim'], [0.348, 0.054, 'hole'], [0.23, 0.05, 'hole'], [0.23, 0]] }],
      // four deck hatches, deck house, pipes
      ['plate', { m: 'trim', each: [[0.24, 0, -0.08], [0.24, 0, 0.085], [0.47, 0, -0.08], [0.47, 0, 0.085]], y: [0.1, 0.17], b: 0.012, slope: 0.01, shape: box(-0.085, 0.085, -0.06, 0.06), rivets: [0.07, 0.007, 'bronze'] }], ['lathe', { m: 'bronze', axis: 'y', each: [[0.24, 0.165, -0.08], [0.24, 0.165, 0.085], [0.5, 0.165, -0.08], [0.5, 0.165, 0.085]], prof: [[0, 0.048], [0.03, 0.045], [0.032, 0.032, 'trim'], [0.05, 0.03, 'trim'], [0.052, 0.016, 'dark'], [0.045, 0]] }],
      ['plate', { m: 'plum2', at: [-0.08, 0, 0.09], y: [0.12, 0.215], b: 0.014, slope: 0.014, shape: box(-0.09, 0.08, -0.05, 0.05), rivets: [0.08, 0.007, 'trim'] }],
      ['tube', { m: 'trim', sym: 1, r: 0.017, pts: [[0.13, 0.04, 0.18], [0.14, 0.05, 0.235], [0.34, 0.05, 0.235], [0.35, 0.04, 0.18]] }], ['tube', { m: 'trim', sym: 1, r: 0.013, pts: [[0.42, 0.06, 0.17], [0.43, 0.07, 0.215], [0.53, 0.07, 0.212], [0.54, 0.06, 0.17]] }],
      ['lathe', { m: 'lamp', sym: 1, axis: 'y', on: 1, each: [[0.695, 0.22, 0], [0.69, 0.42, 0]], prof: [[-0.01, 0.034, 'trim'], [0.012, 0.03, 'trim'], [0.012, 0.022], [0.024, 0]] }], ['plate', { m: 'lamp', at: [-0.3, 0.185, 0.19], rot: [35, 0, 0], y: [0, 0.02], b: 0.006, shape: box(-0.026, 0.026, -0.015, 0.015) }], ['lathe', { m: 'steel', prof: [[0.835, 0.075, 'steel'], [0.86, 0.06, 'dark'], [0.862, 0]] }],
      // gold-framed wings with red panels, tip bars
      ['plate', { m: 'plum', sym: 1, y: [-0.06, 0.07], b: 0.014, taper: [0.2, 0.4, 0.7], shape: [[-0.13, 0.2], [-0.19, 0.3], [-0.41, 0.3], [-0.41, 0.2]], rivets: [0.09, 0.0075, 'trim'] }], ['plate', { m: 'trim', sym: 1, y: [-0.045, 0.052], b: 0.012, taper: [0.28, 0.4, 0.8], frame: [0.024, 'trim', 'hull'], shape: [[-0.18, 0.28], [-0.22, 0.39], [-0.4, 0.39], [-0.415, 0.28]] }], ['lathe', { m: 'trim', sym: 1, at: [0, 0.005, 0.395], prof: [[-0.42, 0], [-0.415, 0.025], [-0.4, 0.03], [-0.22, 0.03], [-0.205, 0.024], [-0.2, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.016, pts: [[-0.12, 0.06, 0.2], [-0.17, 0.05, 0.3]] }],
      ['plate', { m: 'plum2', sym: 1, y: [-0.03, 0.045], b: 0.01, shape: [[-0.14, 0.19], [0.01, 0.19], [0.02, 0.22], [0.02, 0.33], [-0.01, 0.36], [-0.12, 0.36], [-0.14, 0.34]], rivets: [0.07, 0.006, 'trim'] }],
      // two great engine drums and small pods beside them
      ['lathe', { m: 'plum', sym: 1, at: [0, 0.01, 0.115], prof: [[-0.575, 0.08, 'dark'], [-0.565, 0.115, 'trim'], [-0.53, 0.122, 'trim'], [-0.525, 0.112], [-0.47, 0.112, 'trim'], [-0.465, 0.122, 'trim'], [-0.42, 0.122, 'trim'], [-0.41, 0]] }], ['plate', { m: 'trim', sym: 1, y: [-0.05, 0.055], b: 0.012, frame: [0.018, 'trim', 'hull'], shape: [[-0.53, 0.19], [-0.42, 0.19], [-0.42, 0.25], [-0.46, 0.265], [-0.53, 0.255]] }],
      ['engine', { at: [-0.63, 0.01, 0.115], sym: 1, r: 0.085, len: 0.09, flute: 12 }],
    ] },

    krag_dreadnought: { name: 'Krag Dreadnought', family: 'krag', aspect: 223 / 349, tow: [-0.47, 0.16, 0], mounts: [[0.41, 0.172, 0, 0.52], [0.1, 0.05, 0.3, 0.5], [0.1, 0.05, -0.3, 0.5]], parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.72, 1], [1, 0.5], [0.98, -0.1], [0.62, -0.9], [0, -1]], lin: 1, rivet: 1, secs: [[-0.5, 0.2, 0.14, 0.17], [-0.42, 0.235, 0.15, 0.19], [0.05, 0.24, 0.155, 0.2], [0.09, 0.215, 0.14, 0.19], [0.28, 0.205, 0.135, 0.18], [0.35, 0.165, 0.125, 0.165], [0.58, 0.15, 0.11, 0.145]], cols: [-0.5, -0.36, -0.22, -0.06, 0.07, 0.2, 0.35, 0.47, 0.58], key: { r: 'hull', d: 'hull2', b: 'belly', z: 'bronze', s: 'steel' }, paint: 'rrdrrrrr drdrddrd rdrdrrdr bbdbbdbb bbbbbbbb',
        bands: [{ m: 'bronze', x: [0.05, 0.095], q: [0, 0.8], h: 0.018 }, { m: 'bronze', x: [0.325, 0.36], q: [0, 0.8], h: 0.016 }, { m: 'bronze', x: [0.44, 0.465], q: [0, 0.6], h: 0.012 }, { m: 'trim', x: [0.555, 0.585], q: [0, 1], h: 0.02 }] }],
      // bow: collar, armoured head and twin rams
      ['hull', { m: 'hull', prof: [[0, 1], [0.7, 1], [1, 0.45], [1, -0.3], [0.7, -1], [0, -1]], lin: 1, secs: [[0.58, 0.15, 0.1, 0.13], [0.74, 0.105, 0.08, 0.1], [0.79, 0.1, 0.075, 0.095]], cols: [0.58, 0.74, 0.79], key: { r: 'hull', z: 'bronze', b: 'belly' }, paint: 'rz zz rz bz bb', cap: 'bronze' }], ['tube', { m: 'trim', sym: 1, r: 0.018, pts: [[0.6, 0.095, 0.11], [0.76, 0.075, 0.08]] }],
      ['plate', { m: 'trim', at: [0.72, 0, 0], y: [0.07, 0.125], b: 0.01, shape: box(-0.05, 0.045, -0.05, 0.05), frame: [0.02, 'trim', 'hull'] }], ['lathe', { m: 'bronze', sym: 1, at: [0, -0.01, 0.07], prof: [[0.77, 0.036], [0.83, 0.034, 'trim'], [0.835, 0.045, 'trim'], [0.86, 0.045], [0.9, 0.034], [0.905, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.017, pts: [[0.62, 0.0, 0.14], [0.68, 0.0, 0.165], [0.74, 0.0, 0.14]] }],
      // twin funnels aft, a third on the bridge
      ['plate', { m: 'bronze', sym: 1, at: [-0.36, 0, 0.155], y: [0.1, 0.19], b: 0.014, slope: 0.012, shape: { gear: [12, 0.108, 0.092] } }], ['lathe', { m: 'steel', sym: 1, axis: 'y', at: [-0.36, 0, 0.155], prof: [[0.18, 0.088, 'bronze'], [0.225, 0.084, 'bronze'], [0.23, 0.068, 'dark'], [0.27, 0.067, 'cage'], [0.29, 0.067], [0.345, 0.066, 'trim'], [0.348, 0.08, 'trim'], [0.385, 0.08, 'trim'], [0.388, 0.055, 'hole'], [0.25, 0.05, 'hole'], [0.25, 0]] }],
      ['plate', { m: 'hull', at: [-0.06, 0, 0], y: [0.13, 0.225], b: 0.016, slope: 0.016, shape: [[-0.15, -0.09], [-0.1, -0.115], [0.11, -0.115], [0.13, -0.095], [0.13, 0.095], [0.11, 0.115], [-0.1, 0.115], [-0.15, 0.09]], rivets: [0.08, 0.0075, 'trim'] }], ['plate', { m: 'hull2', at: [-0.06, 0, 0], y: [0.21, 0.27], b: 0.014, slope: 0.014, shape: box(-0.09, 0.09, -0.075, 0.075) }], ['lathe', { m: 'bronze', axis: 'y', at: [-0.065, 0, 0], prof: [[0.26, 0.06], [0.3, 0.056], [0.302, 0.046, 'cage'], [0.318, 0.046, 'steel'], [0.36, 0.047, 'trim'], [0.362, 0.057, 'trim'], [0.385, 0.057, 'trim'], [0.386, 0.036, 'hole'], [0.3, 0.033, 'hole'], [0.3, 0]] }],
      ['plate', { m: 'trim', at: [-0.3, 0, 0], y: [0.12, 0.175], b: 0.012, frame: [0.02, 'trim', 'steel'], shape: [[-0.07, -0.025], [0.07, -0.11], [0.1, -0.11], [0.1, 0.11], [0.07, 0.11], [-0.07, 0.025]] }], ['lathe', { m: 'trim', prof: [[-0.55, 0.026], [-0.53, 0.04, 'steel'], [-0.49, 0.04, 'steel'], [-0.485, 0.022], [-0.38, 0.022], [-0.37, 0]], at: [0, 0.14, 0] }],
      // fore deck: steel hatches and the forward gun ring
      ['plate', { m: 'bronze', at: [0.17, 0, 0], y: [0.12, 0.175], b: 0.01, shape: box(-0.06, 0.06, -0.065, 0.065), frame: [0.018, 'bronze', 'steel'] }], ['plate', { m: 'trim', sym: 1, at: [0.17, 0, 0.13], y: [0.1, 0.155], b: 0.01, shape: box(-0.035, 0.035, -0.055, 0.055), frame: [0.014, 'trim', 'hull'] }],
      ['plate', { m: 'hull', at: [0.41, 0, 0], y: [0.1, 0.17], b: 0.014, slope: 0.02, shape: { gear: [6, 0.085, 0.075] } }],
      ['lathe', { on: [0.12, 0.3, 0], sym: 1, axis: 'y', repeat: [3, 0.07, 0, 0], prof: [[0, 0.019, 'trim'], [0.012, 0.016, 'trim'], [0.012, 0.012, 'lamp'], [0.02, 0]] }],
      // sponsons, fins with capped tips, outboard pods
      ['plate', { m: 'hull', sym: 1, y: [-0.08, 0.1], b: 0.016, slope: 0.012, shape: box(-0.19, 0.04, 0.2, 0.37), rivets: [0.09, 0.0075, 'trim'] }], ['plate', { m: 'bronze', sym: 1, at: [-0.14, 0, 0.255], y: [0.08, 0.155], b: 0.014, slope: 0.01, shape: [[-0.09, -0.045], [0.11, -0.045], [0.13, 0], [0.11, 0.045], [-0.07, 0.045], [-0.09, 0.02]], frame: [0.02, 'trim', 'steel'] }], ['lathe', { m: 'steel', sym: 1, axis: 'y', at: [-0.17, 0.145, 0.255], prof: [[0, 0.026], [0.016, 0.022], [0.018, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.017, pts: [[-0.18, 0.1, 0.33], [0.03, 0.1, 0.33]] }], ['lathe', { m: 'bronze', sym: 1, at: [0, 0, 0.375], prof: [[-0.06, 0], [-0.055, 0.03], [0.0, 0.03], [0.005, 0]] }],
      ['plate', { m: 'trim', sym: 1, y: [-0.045, 0.065], b: 0.013, taper: [0.25, 0.43, 0.65], frame: [0.024, 'trim', 'hull'], shape: [[-0.21, 0.24], [-0.27, 0.43], [-0.39, 0.43], [-0.48, 0.26], [-0.48, 0.22]] }], ['lathe', { m: 'bronze', sym: 1, at: [0, 0.005, 0.437], prof: [[-0.405, 0], [-0.4, 0.028], [-0.385, 0.034], [-0.28, 0.034], [-0.265, 0.028], [-0.26, 0]] }], ['plate', { m: 'bronze', sym: 1, y: [-0.05, 0.06], b: 0.012, frame: [0.018, 'trim', 'hull2'], shape: [[-0.59, 0.21], [-0.5, 0.21], [-0.5, 0.28], [-0.59, 0.265]] }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.03, 0.05], b: 0.012, shape: [[0.02, 0.2], [0.16, 0.2], [0.18, 0.23], [0.18, 0.34], [0.15, 0.37], [0.02, 0.37]], rivets: [0.07, 0.006, 'trim'] }],
      ['lathe', { m: 'bronze', sym: 1, at: [0, 0.01, 0.12], prof: [[-0.6, 0.07, 'dark'], [-0.59, 0.095], [-0.54, 0.1, 'trim'], [-0.5, 0.1, 'trim'], [-0.49, 0]] }], ['engine', { at: [-0.67, 0.01, 0.12], sym: 1, r: 0.075, len: 0.1, flute: 10 }], ['engine', { at: [-0.6, 0.02, 0], r: 0.055, len: 0.08, flute: 9 }],
    ] },

    vex_lance: { name: 'Vex Lance', family: 'vex', aspect: 187 / 384, tow: [-0.36, 0.155, 0], mounts: [[0.06, 0.03, 0.19, 0.5], [0.06, 0.03, -0.19, 0.5]], jet: { idle: [0xe8f4ff, 0x5a9cff], hot: [0xfffbe6, 0xff9a4a] }, mats: { amber: [0xffe2a0, 'glow', 0.4, 0] }, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.42, 0.93], [0.86, 0.42], [1, 0.02], [0.8, -0.5], [0, -1]], lin: 1, secs: [[-0.42, 0.075, 0.1, 0.1], [-0.3, 0.12, 0.115, 0.12], [-0.05, 0.142, 0.115, 0.125], [0.2, 0.125, 0.105, 0.115], [0.55, 0.085, 0.08, 0.085], [0.75, 0.055, 0.056, 0.06], [0.9, 0.006, 0.006, 0.006]], cols: [-0.42, -0.05, 0.16, 0.38, 0.58, 0.745, 0.9], key: { h: 'hull', d: 'hull2', b: 'belly', s: 'silver' }, paint: 'hhhhhs hhhhhs dhdhds bbbbbs bbbbbs',
        bands: [{ m: 'silver', x: [0.735, 0.765], q: [0, 1], h: 0.009 }, { m: 'red', x: [0.02, 0.06], q: [0.3, 0.38], h: 0.007 }, { m: 'red', x: [0.09, 0.13], q: [0.3, 0.38], h: 0.007 }, { m: 'red', x: [0.6, 0.63], q: [0.3, 0.4], h: 0.006 }, { m: 'red', x: [0.66, 0.7], q: [0.3, 0.4], h: 0.006 }, { m: 'dark', x: [-0.03, 0.72], q: [0, 0.1], h: 0.006 }] }],
      // the lance: a rail along the spine, in collars
      ['lathe', { m: 'silver', at: [0, 0.128, 0], prof: [[-0.02, 0.02, 'dark'], [0.02, 0.032, 'steel'], [0.09, 0.03, 'steel'], [0.095, 0.017], [0.17, 0.017, 'steel'], [0.175, 0.034, 'steel'], [0.21, 0.034, 'steel'], [0.215, 0.016], [0.355, 0.016, 'steel'], [0.36, 0.028, 'steel'], [0.4, 0.028, 'steel'], [0.405, 0.0135]] }], ['lathe', { m: 'silver', at: [0, 0.102, 0], rot: [0, 0, -2.6], prof: [[0.4, 0.014], [0.55, 0.0125, 'steel'], [0.555, 0.022, 'steel'], [0.585, 0.022, 'steel'], [0.59, 0.0115], [0.74, 0.01], [0.745, 0]], at: [0, 0.146, 0] }], ['plate', { m: 'steel', each: [[0.19, 0, 0], [0.57, -0.035, 0]], y: [0.09, 0.128], b: 0.006, shape: box(-0.018, 0.018, -0.05, 0.05) }], ['plate', { m: 'red', sym: 1, at: [0.193, 0.127, 0.043], y: [0, 0.012], b: 0.003, shape: box(-0.014, 0.014, -0.014, 0.014) }],
      // cockpit and spine
      ['plate', { m: 'hull2', y: [0.09, 0.15], b: 0.012, slope: 0.018, shape: [[-0.36, -0.03], [-0.22, -0.06], [-0.04, -0.07], [-0.04, 0.07], [-0.22, 0.06], [-0.36, 0.03]] }], ['plate', { m: 'steel', at: [0.0, 0, 0], y: [0.1, 0.178], b: 0.014, slope: 0.018, shape: [[-0.05, -0.022], [-0.02, -0.05], [0.055, -0.05], [0.065, -0.04], [0.065, 0.04], [0.055, 0.05], [-0.02, 0.05], [-0.05, 0.022]] }], ['plate', { m: 'glass', at: [0.02, 0, 0], y: [0.15, 0.188], b: 0.01, slope: 0.01, shape: box(-0.022, 0.03, -0.032, 0.032) }],
      ['plate', { m: 'silver', at: [-0.35, 0.12, 0], rot: [-90, 0, 0], y: [-0.009, 0.009], b: 0.004, shape: [[-0.05, 0], [0.09, 0], [0.0, 0.06], [-0.045, 0.06]] }],
      ['plate', { m: 'amber', sym: 1, at: [-0.095, 0.105, 0.075], y: [0, 0.016], b: 0.005, shape: box(-0.013, 0.013, -0.008, 0.008) }], ['lathe', { m: 'amber', sym: 1, axis: 'y', on: 1, each: [[0.33, 0.34, 0], [0.42, 0.34, 0], [0.51, 0.34, 0]], prof: [[-0.005, 0.011], [0.006, 0.009], [0.01, 0]], seg: 8 }], ['plate', { m: 'silver', sym: 1, y: [-0.02, 0.012], b: 0.005, shape: [[-0.04, 0.12], [0.7, 0.055], [0.7, 0.068], [-0.02, 0.152]] }],
      // engine boxes
      ['plate', { m: 'hull', sym: 1, at: [-0.23, 0, 0.115], y: [-0.07, 0.1], b: 0.022, slope: 0.012, shape: [[-0.2, -0.05], [0.05, -0.06], [0.17, -0.03], [0.17, 0.02], [0.05, 0.055], [-0.2, 0.055]] }], ['plate', { m: 'silver', sym: 1, at: [-0.27, 0, 0.115], y: [0.0, 0.105], b: 0.006, slope: 0.012, shape: box(-0.012, 0.012, -0.055, 0.058) }], ['plate', { m: 'steel', sym: 1, at: [-0.35, 0.1, 0.115], y: [-0.01, 0.01], b: 0.004, shape: box(-0.045, 0.035, -0.022, 0.022) }],
      // delta wings with silver leading edge and tip
      ['plate', { m: 'silver', sym: 1, y: [-0.02, 0.026], b: 0.007, taper: [0.15, 0.36, 0.6], frame: [0.018, 'silver', 'hull'], shape: [[-0.04, 0.13], [-0.13, 0.19], [-0.295, 0.352], [-0.4, 0.352], [-0.4, 0.14]] }], ['lathe', { m: 'steel', sym: 1, axis: 'y', each: [[-0.34, 0.012, 0.305], [-0.34, 0.012, 0.2], [-0.24, 0.012, 0.22]], prof: [[0, 0.01], [0.007, 0.008], [0.009, 0]], seg: 8 }], ['plate', { m: 'red', sym: 1, y: [0.0, 0.03], b: 0.004, shape: [[-0.17, 0.165], [-0.13, 0.165], [-0.155, 0.19], [-0.195, 0.19]] }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.02, 0.03], b: 0.008, shape: [[-0.03, 0.12], [0.16, 0.11], [0.13, 0.21], [0.1, 0.24], [0.02, 0.24], [-0.01, 0.21]] }],
      ['engine', { at: [-0.5, 0.01, 0.115], sym: 1, r: 0.052, len: 0.09, shell: 'dark', lip: 'steel' }],
    ] },

    vex_executor: { name: 'Vex Executor', family: 'vex', aspect: 216 / 390, tow: [-0.42, 0.185, 0], mounts: [[0.03, 0.207, 0, 0.5], [0.33, 0.128, 0, 0.5], [-0.02, 0.03, 0.245, 0.48], [-0.02, 0.03, -0.245, 0.48]], parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.42, 0.93], [0.86, 0.42], [1, 0.02], [0.8, -0.5], [0, -1]], lin: 1, rivet: 1, secs: [[-0.3, 0.17, 0.12, 0.13], [-0.08, 0.195, 0.13, 0.145], [0.1, 0.182, 0.125, 0.14], [0.4, 0.15, 0.11, 0.12], [0.6, 0.115, 0.09, 0.095], [0.65, 0.105, 0.085, 0.09], [0.885, 0.006, 0.01, 0.01]], cols: [-0.3, -0.06, 0.1, 0.24, 0.38, 0.52, 0.62, 0.885], key: { h: 'hull', d: 'hull2', b: 'belly', s: 'silver' }, paint: 'hhdhdhs hhhhhhs dhdhdhs bbbbbbs bbbbbbs',
        bands: [{ m: 'trim', x: [0.095, 0.12], q: [0, 0.62], h: 0.01 }, { m: 'trim', x: [0.235, 0.262], q: [0, 0.62], h: 0.01 }, { m: 'trim', x: [0.375, 0.402], q: [0, 0.62], h: 0.01 }, { m: 'trim', x: [0.51, 0.535], q: [0, 0.62], h: 0.01 }, { m: 'red', x: [0.605, 0.635], q: [0, 1], h: 0.018 }, { m: 'red', x: [0.02, 0.06], q: [0.46, 0.55], h: 0.007 }, { m: 'red', x: [0.45, 0.47], q: [0.15, 0.2], h: 0.007 }] }],
      ['plate', { m: 'silver', y: [0.06, 0.112], b: 0.008, slope: 0.006, tilt: -0.12, shape: [[0.42, -0.012], [0.48, -0.02], [0.84, -0.006], [0.88, 0], [0.84, 0.006], [0.48, 0.02], [0.42, 0.012]] }],
      // spine with the lit hatches and two gun decks, one firing over the other
      ['plate', { m: 'hull', y: [0.09, 0.18], b: 0.014, slope: 0.018, shape: [[-0.42, -0.07], [-0.1, -0.085], [0.09, -0.075], [0.09, 0.075], [-0.1, 0.085], [-0.42, 0.07]] }], ['plate', { m: 'silver', each: [[-0.255, 0, 0]], y: [0.16, 0.21], b: 0.01, slope: 0.008, shape: box(-0.045, 0.045, -0.072, 0.072), frame: [0.016, 'silver', 'red'] }], ['plate', { m: 'trim', at: [-0.11, 0, 0], y: [0.16, 0.2], b: 0.008, shape: box(-0.035, 0.035, -0.062, 0.062), frame: [0.012, 'trim', 'red'] }], ['tube', { m: 'trim', sym: 1, r: 0.0095, pts: [[-0.385, 0.185, 0.03], [-0.31, 0.19, 0.03]] }],
      ['plate', { m: 'hull2', at: [0.03, 0, 0], y: [0.15, 0.205], b: 0.012, slope: 0.012, shape: box(-0.05, 0.05, -0.05, 0.05) }], ['plate', { m: 'red', at: [0.1, 0, 0], y: [0.12, 0.158], b: 0.005, shape: box(-0.014, 0.014, -0.035, 0.035) }], ['plate', { m: 'hull2', at: [0.33, 0, 0], y: [0.09, 0.128], b: 0.008, slope: 0.006, shape: [[-0.065, -0.04], [-0.04, -0.062], [0.04, -0.062], [0.065, -0.04], [0.065, 0.04], [0.04, 0.062], [-0.04, 0.062], [-0.065, 0.04]] }], ['plate', { m: 'silver', at: [-0.42, 0.13, 0], rot: [-90, 0, 0], y: [-0.009, 0.009], b: 0.004, shape: [[-0.07, 0], [0.07, 0], [-0.0, 0.065], [-0.06, 0.065]] }],
      // the louvres of gold along both flanks
      ['plate', { m: 'trim', sym: 1, on: 1, each: [[0.15, 0.37, 0], [0.2, 0.37, 0], [0.3, 0.37, 0], [0.34, 0.37, 0], [0.45, 0.37, 0]], y: [-0.008, 0.012], b: 0.004, shape: box(-0.0135, 0.0135, -0.026, 0.026) }], ['plate', { m: 'trim', sym: 1, y: [0.02, 0.11], b: 0.008, shape: [[-0.06, 0.145], [0.02, 0.145], [0.05, 0.105], [0.07, 0.105], [0.035, 0.168], [-0.06, 0.168]] }],
      // three nacelles, the middle one the largest
      ['lathe', { m: 'hull', at: [0, 0.06, 0], sq: [0.92, 1], seg: 12, prof: [[-0.565, 0.06, 'dark'], [-0.55, 0.08, 'dark'], [-0.53, 0.09, 'trim'], [-0.505, 0.092], [-0.35, 0.1, 'trim'], [-0.325, 0.1], [-0.1, 0.085], [-0.08, 0]] }], ['lathe', { m: 'hull', sym: 1, at: [0, 0.035, 0.155], sq: [0.92, 1], seg: 10, prof: [[-0.525, 0.055, 'dark'], [-0.515, 0.072, 'dark'], [-0.5, 0.08, 'trim'], [-0.475, 0.082], [-0.44, 0.083, 'trim'], [-0.415, 0.083], [-0.23, 0.08, 'trim'], [-0.21, 0.08], [-0.05, 0.062], [-0.02, 0]] }],
      ['plate', { m: 'hull2', sym: 1, at: [-0.16, 0, 0.165], y: [0.06, 0.135], b: 0.014, slope: 0.016, shape: box(-0.09, 0.08, -0.04, 0.04) }], ['plate', { m: 'red', sym: 1, at: [-0.44, 0.105, 0.19], rot: [26, 0, 0], y: [0, 0.018], b: 0.004, shape: box(-0.05, 0.03, -0.014, 0.014) }],
      // wings in gold frames with a lit turret well
      ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.06], b: 0.013, slope: 0.012, shape: [[-0.43, 0.2], [-0.13, 0.2], [-0.14, 0.255], [-0.22, 0.27], [-0.41, 0.27], [-0.435, 0.24]] }], ['plate', { m: 'trim', sym: 1, y: [-0.02, 0.032], b: 0.008, taper: [0.24, 0.4, 0.7], frame: [0.02, 'trim', 'hull'], shape: [[-0.44, 0.235], [-0.14, 0.235], [-0.2, 0.375], [-0.39, 0.375]] }], ['lathe', { m: 'trim', sym: 1, at: [0, 0.004, 0.384], prof: [[-0.4, 0], [-0.395, 0.017], [-0.38, 0.021], [-0.21, 0.021], [-0.195, 0.016], [-0.19, 0]] }],
      ['plate', { m: 'trim', sym: 1, at: [-0.215, 0, 0.222], y: [0.04, 0.09], b: 0.008, shape: box(-0.045, 0.045, -0.034, 0.034), frame: [0.013, 'trim', 'dark'] }], ['plate', { m: 'red', sym: 1, at: [-0.215, 0.08, 0.222], y: [0, 0.018], b: 0.005, shape: box(-0.013, 0.013, -0.013, 0.013) }], ['plate', { m: 'red', sym: 1, y: [0.0, 0.034], b: 0.004, taper: [0.24, 0.4, 0.75], shape: [[-0.37, 0.3], [-0.34, 0.3], [-0.325, 0.345], [-0.355, 0.345]] }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.02, 0.03], b: 0.009, shape: [[-0.12, 0.17], [0.07, 0.16], [0.05, 0.27], [0.02, 0.295], [-0.06, 0.295], [-0.1, 0.275]] }], ['tube', { m: 'silver', sym: 1, r: 0.0075, pts: [[0.33, 0.07, 0.13], [0.34, 0.075, 0.165], [0.44, 0.07, 0.15], [0.45, 0.062, 0.118]] }],
      ['engine', { at: [-0.63, 0.06, 0], r: 0.066, len: 0.08, lip: 'red' }], ['engine', { at: [-0.61, 0.035, 0.155], sym: 1, r: 0.056, len: 0.1, lip: 'red' }],
    ] },

    nox_umbra: { name: 'Nox Umbra', family: 'nox', aspect: 232 / 342, tow: [-0.4, 0.16, 0], mounts: [[0.05, 0.06, 0.385, 0.52], [0.05, 0.06, -0.385, 0.52]], mats: { sea: [0x2a7f9c, 'pearl', 0.6, 0.55, 0.05], lens: [0x46c8ea, 'pearl', 1, 1, 0] }, parts: [
      ['hull', { m: 'hull', round: 2.2, secs: [[-0.45, 0.08, 0.08, 0.08], [-0.38, 0.13, 0.12, 0.12], [-0.12, 0.145, 0.14, 0.15], [0.05, 0.14, 0.135, 0.15], [0.3, 0.185, 0.14, 0.16], [0.48, 0.165, 0.125, 0.14], [0.66, 0.1, 0.085, 0.095], [0.8, 0.045, 0.045, 0.05], [0.84, 0.012, 0.015, 0.015]], cols: [-0.45, -0.18, 0.05, 0.22, 0.44, 0.65, 0.75, 0.84], rows: [0, 0.22, 0.42, 0.66, 1], key: { h: 'hull', l: 'hull2', b: 'belly', v: 'violet', s: 'sea' }, paint: 'hshvssv lhsllsv bbbbbbb bbbbbbb', groove: 0.4 }],
      // bat wings: dark blue, violet arm, gold edges
      ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.055], b: 0.02, taper: [0.15, 0.53, 0.35], shape: [[0.23, 0.13], [0.2, 0.24], [0.1, 0.36], [0.07, 0.44], [0.0, 0.525], [-0.2, 0.51], [-0.145, 0.42], [-0.17, 0.32], [-0.13, 0.12]] }], ['plate', { m: 'violet', sym: 1, y: [0.0, 0.072], b: 0.016, taper: [0.15, 0.53, 0.35], shape: [[0.18, 0.14], [0.13, 0.28], [0.05, 0.36], [-0.07, 0.37], [-0.12, 0.3], [-0.1, 0.13]] }], ['plate', { m: 'sea', sym: 1, y: [0.0, 0.066], b: 0.012, taper: [0.15, 0.53, 0.35], shape: [[0.03, 0.4], [-0.01, 0.49], [-0.12, 0.485], [-0.09, 0.4]] }],
      ['tube', { m: 'trim', sym: 1, r: [0.021, 0.014], pts: [[0.205, 0.045, 0.24], [0.14, 0.04, 0.33], [0.09, 0.035, 0.41]] }], ['tube', { m: 'trim', sym: 1, r: [0.02, 0.013], pts: [[0.0, 0.03, 0.525], [-0.1, 0.03, 0.525], [-0.2, 0.03, 0.51], [-0.155, 0.035, 0.46], [-0.14, 0.04, 0.41], [-0.165, 0.045, 0.34]] }], ['lathe', { m: 'trim', sym: 1, axis: 'y', at: [-0.1, 0.04, 0.4], prof: [[0, 0.028], [0.018, 0.02], [0.024, 0]] }],
      // the two dream windows
      ['plate', { m: 'lens', sym: 1, at: [-0.045, 0, 0.215], y: [0.04, 0.155], b: 0.035, slope: 0.018, shape: [[-0.12, -0.05], [-0.09, -0.085], [0.09, -0.085], [0.12, -0.05], [0.12, 0.05], [0.09, 0.085], [-0.09, 0.085], [-0.12, 0.05]] }], ['tube', { m: 'trim', sym: 1, closed: 1, r: 0.019, pts: [[-0.17, 0.09, 0.16], [-0.13, 0.095, 0.118], [0.05, 0.095, 0.118], [0.095, 0.09, 0.16], [0.1, 0.085, 0.27], [0.05, 0.08, 0.315], [-0.13, 0.08, 0.315], [-0.17, 0.085, 0.27]] }], ['tube', { m: 'trim', sym: 1, r: 0.012, pts: [[0.045, 0.14, 0.125], [0.06, 0.145, 0.215], [0.045, 0.13, 0.305]] }],
      // crest with its blade
      ['plate', { m: 'hull2', y: [0.08, 0.18], b: 0.03, slope: 0.03, shape: [[-0.4, -0.05], [-0.2, -0.12], [-0.06, -0.1], [-0.03, 0], [-0.06, 0.1], [-0.2, 0.12], [-0.4, 0.05]] }], ['plate', { m: 'sea', at: [-0.17, 0.15, 0], rot: [-90, 0, 0], y: [-0.014, 0.014], b: 0.008, shape: [[-0.2, 0], [0.15, 0], [0.0, 0.05], [-0.16, 0.075]] }], ['tube', { m: 'trim', r: 0.019, pts: [[-0.23, 0.06, -0.155], [-0.22, 0.14, -0.12], [-0.215, 0.186, -0.05], [-0.215, 0.19, 0], [-0.215, 0.186, 0.05], [-0.22, 0.14, 0.12], [-0.23, 0.06, 0.155]] }],
      // tail: gold ribbed body and two curved horns
      ['tube', { m: 'trim', r: 0.017, each: [[0, 0, 0], [-0.045, -0.008, 0]], pts: [[-0.37, 0.02, -0.14], [-0.37, 0.11, -0.09], [-0.37, 0.135, 0], [-0.37, 0.11, 0.09], [-0.37, 0.02, 0.14]] }], ['tube', { m: 'violet', sym: 1, r: [0.055, 0.008], flat: 0.6, pts: [[-0.25, 0.01, 0.16], [-0.36, 0.015, 0.2], [-0.47, 0.02, 0.25], [-0.61, 0.03, 0.262]] }], ['tube', { m: 'trim', sym: 1, r: [0.012, 0.007], pts: [[-0.27, 0.045, 0.185], [-0.38, 0.045, 0.226], [-0.47, 0.04, 0.265], [-0.58, 0.035, 0.272]] }], ['lathe', { m: 'trim', sym: 1, axis: 'y', at: [-0.34, 0.05, 0.175], prof: [[0, 0.025], [0.02, 0.018], [0.026, 0]] }],
      // the eye on the foredeck
      ['tube', { m: 'trim', closed: 1, r: 0.018, pts: [[0.17, 0.145, 0], [0.25, 0.145, -0.045], [0.34, 0.145, -0.115], [0.43, 0.135, -0.06], [0.5, 0.125, 0], [0.43, 0.135, 0.06], [0.34, 0.145, 0.115], [0.25, 0.145, 0.045]] }], ['lathe', { m: 'sea', axis: 'y', at: [0.335, 0.11, 0], sq: [1.25, 0.9], prof: [[0, 0.105], [0.04, 0.095], [0.055, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.015, circle: [[0.335, 0.165, 0], 0.085] }], ['lathe', { m: 'violet', axis: 'y', at: [0.335, 0.13, 0], prof: [[0, 0.075], [0.05, 0.068], [0.08, 0.045], [0.092, 0]] }], ['lathe', { m: 'cyan', axis: 'y', at: [0.2, 0.135, 0], prof: [[0, 0.022], [0.016, 0.016], [0.02, 0]] }],
      // gold beads and lit fins along the bow
      ['lathe', { m: 'trim', sym: 1, axis: 'y', on: 1, each: [[0.42, 0.4, 0, 0, 0, 0]], prof: [[-0.02, 0.042], [0.02, 0.04], [0.045, 0.024], [0.05, 0]] }], ['lathe', { m: 'trim', sym: 1, axis: 'y', on: 1, each: [[0.53, 0.4, 0], [0.61, 0.4, 0], [0.68, 0.4, 0], [0.74, 0.4, 0]], prof: [[-0.02, 0.022], [0.012, 0.02], [0.024, 0.012], [0.028, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.014, pts: [[0.62, 0.095, 0], [0.63, 0.075, 0.07], [0.635, 0.02, 0.11]] }], ['tube', { m: 'trim', sym: 1, r: 0.019, pts: [[0.21, 0.07, 0.2], [0.26, 0.06, 0.245], [0.33, 0.05, 0.245], [0.36, 0.07, 0.19]] }],
      ['lathe', { m: 'gem', sym: 1, axis: 'y', flat: 1, seg: 7, twist: 1, at: [-0.255, 0.02, 0.3], prof: [[-0.05, 0], [-0.02, 0.045], [0.02, 0.045], [0.045, 0.02, 'cyan'], [0.05, 0]] }],
      ['engine', { at: [-0.52, 0.02, 0.1], sym: 1, r: 0.05, len: 0.09, lip: 'trim' }], ['engine', { at: [-0.54, 0.04, 0], r: 0.06, len: 0.1, lip: 'trim' }],
    ] },

    nox_eclipse: { name: 'Nox Eclipse', family: 'nox', aspect: 230 / 400, tow: [-0.5, 0.165, 0], mounts: [[0.17, 0.142, 0.08, 0.44], [0.17, 0.142, -0.08, 0.44], [0.44, 0.045, 0.23, 0.44], [0.44, 0.045, -0.23, 0.44]], mats: { rose: [0xff5a86, 'glow', 0.4, 0], pink: [0xd070e8, 'gem', 1, 0, 0.1] }, parts: [
      ['hull', { m: 'hull', round: 2.5, secs: [[-0.6, 0.12, 0.09, 0.1], [-0.5, 0.2, 0.12, 0.14], [-0.33, 0.27, 0.14, 0.18], [-0.12, 0.235, 0.145, 0.185], [0.05, 0.205, 0.145, 0.18], [0.36, 0.2, 0.14, 0.175], [0.56, 0.165, 0.125, 0.15], [0.74, 0.115, 0.095, 0.11], [0.82, 0.085, 0.07, 0.08], [0.845, 0.05, 0.04, 0.05]], cols: [-0.6, -0.2, 0.02, 0.36, 0.62, 0.845], rows: [0, 0.32, 0.55, 0.76, 1], key: { h: 'hull', l: 'hull2', b: 'belly', v: 'violet' }, paint: 'hhhhh lhlhl bbbbb bbbbb', groove: 0.4 }],
      // the round aft body
      ['lathe', { m: 'hull', axis: 'y', at: [-0.33, 0, 0], sq: [0.92, 1.03], seg: 36, prof: [[-0.13, 0.16, 'belly'], [-0.06, 0.29, 'belly'], [0.0, 0.32], [0.05, 0.315], [0.09, 0.28], [0.13, 0.2], [0.15, 0]] }], ['plate', { m: 'violet', sym: 1, y: [0.02, 0.09], b: 0.018, taper: [0.2, 0.36, 0.5], shape: [[-0.14, 0.2], [-0.13, 0.25], [-0.17, 0.315], [-0.24, 0.355], [-0.33, 0.365], [-0.42, 0.33], [-0.47, 0.26], [-0.46, 0.2]] }],
      // crystal spikes and the jewelled loops
      ['lathe', { m: 'pink', sym: 1, axis: 'z', flat: 1, seg: 6, at: [-0.34, 0.03, 0], prof: [[0.27, 0.0], [0.28, 0.058], [0.33, 0.05], [0.455, 0]] }], ['tube', { m: 'trim', sym: 1, closed: 1, r: 0.016, pts: [[-0.49, 0.115, 0.16], [-0.44, 0.115, 0.235], [-0.33, 0.108, 0.262], [-0.22, 0.115, 0.235], [-0.19, 0.14, 0.17], [-0.24, 0.155, 0.12], [-0.33, 0.155, 0.13], [-0.43, 0.145, 0.12]] }],
      ['lathe', { m: 'blue', sym: 1, axis: 'y', flat: 1, seg: 7, twist: 1, at: [-0.335, 0.125, 0.195], prof: [[-0.02, 0.052], [0.02, 0.048], [0.045, 0.026, 'cyan2'], [0.052, 0]] }], ['lathe', { m: 'cyan2', sym: 1, axis: 'y', each: [[-0.435, 0.125, 0.18], [-0.25, 0.125, 0.18]], prof: [[-0.02, 0.032], [0.012, 0.028], [0.026, 0.014], [0.03, 0]] }], ['lathe', { m: 'gem', axis: 'y', flat: 1, seg: 8, twist: 1, at: [-0.33, 0.14, 0], prof: [[-0.02, 0.09], [0.03, 0.082], [0.065, 0.055, 'pink'], [0.085, 0.025, 'cyan'], [0.088, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.017, circle: [[-0.33, 0.145, 0], 0.095] }],
      // tail blades
      ['plate', { m: 'blue', y: [0.05, 0.15], b: 0.02, slope: 0.03, shape: [[-0.63, 0], [-0.5, -0.075], [-0.42, -0.06], [-0.42, 0.06], [-0.5, 0.075]] }], ['plate', { m: 'cyan2', sym: 1, at: [-0.49, 0.12, 0.07], rot: [16, -18, 0], y: [-0.02, 0.018], b: 0.006, shape: [[-0.09, 0], [0.02, -0.022], [0.09, 0.0], [0.02, 0.022]] }],
      // the eclipse eye
      ['lathe', { axis: 'y', at: [-0.135, 0.13, 0], prof: [[-0.02, 0.105, 'hull2'], [0.02, 0.1, 'trim'], [0.034, 0.078, 'trim'], [0.034, 0.07, 'blue'], [0.05, 0.05, 'blue'], [0.05, 0.042, 'rose'], [0.066, 0.03, 'rose'], [0.072, 0]] }],
      // gold inlay: spine, bow circle, gallery along both sides
      ['tube', { m: 'trim', r: 0.0125, pts: [[-0.03, 0.148, 0], [0.2, 0.15, 0], [0.4, 0.144, 0], [0.57, 0.13, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.0125, pts: [[0.38, 0.142, 0], [0.37, 0.135, 0.06], [0.42, 0.125, 0.092], [0.48, 0.12, 0.085], [0.485, 0.106, 0.12], [0.49, 0.08, 0.15]] }], ['tube', { m: 'trim', sym: 1, r: 0.0125, pts: [[0.49, 0.115, 0.09], [0.56, 0.112, 0.085], [0.605, 0.115, 0.05], [0.61, 0.118, 0]] }], ['tube', { m: 'trim', sym: 1, r: 0.015, pts: [[-0.05, 0.14, 0.06], [-0.02, 0.14, 0.11], [-0.1, 0.13, 0.15], [-0.18, 0.125, 0.18]] }],
      ['tube', { m: 'trim', sym: 1, r: 0.0165, pts: [[-0.09, 0.1, 0.225], [0.05, 0.095, 0.212], [0.28, 0.09, 0.21], [0.36, 0.09, 0.225], [0.4, 0.075, 0.215]] }], ['tube', { m: 'trim', sym: 1, r: 0.012, pts: [[-0.08, 0.128, 0.16], [0.1, 0.128, 0.148], [0.35, 0.124, 0.146], [0.37, 0.1, 0.2]] }], ['tube', { m: 'trim', sym: 1, repeat: [4, 0.095, 0, 0], r: 0.011, pts: [[0.0, 0.128, 0.152], [0.0, 0.096, 0.212]] }], ['plate', { m: 'cyan', sym: 1, each: [[0.06, 0.145, 0.075], [0.06, 0.12, 0.165], [0.32, 0.118, 0.165]], y: [-0.01, 0.014], b: 0.005, shape: box(-0.013, 0.013, -0.011, 0.011) }],
      // four rose lamps a side, on a rail
      ['tube', { m: 'steel', sym: 1, r: 0.014, pts: [[-0.11, 0.0, 0.27], [0.05, 0.0, 0.272], [0.2, 0.0, 0.265], [0.33, 0.0, 0.2]] }], ['lathe', { m: 'blue', sym: 1, axis: 'y', flat: 1, seg: 7, each: [[-0.055, 0.0, 0.255], [0.05, 0.0, 0.257], [0.15, 0.0, 0.253], [0.26, 0.0, 0.24]], prof: [[-0.03, 0.03], [0.0, 0.046], [0.026, 0.038, 'pink'], [0.044, 0.02, 'rose'], [0.05, 0]] }],
      // bow: gold bands, teal studs, muzzle lamp
      ['tube', { m: 'trim', sym: 1, r: 0.019, pts: [[0.755, 0.1, 0], [0.76, 0.085, 0.065], [0.765, 0.03, 0.108], [0.765, -0.02, 0.112]] }], ['tube', { m: 'trim', sym: 1, r: [0.013, 0.02], pts: [[0.62, 0.05, 0.15], [0.7, 0.045, 0.132], [0.77, 0.035, 0.105], [0.83, 0.02, 0.06]] }], ['lathe', { m: 'cyan2', sym: 1, axis: 'y', on: 1, each: [[0.45, 0.42, 0], [0.5, 0.42, 0], [0.56, 0.42, 0], [0.63, 0.42, 0], [0.69, 0.42, 0]], prof: [[-0.01, 0.022], [0.012, 0.018], [0.02, 0]], seg: 8 }], ['lathe', { m: 'trim', prof: [[0.82, 0.05], [0.85, 0.045, 'gem'], [0.87, 0.02, 'gem'], [0.875, 0]] }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.02, 0.045], b: 0.012, shape: [[0.33, 0.17], [0.52, 0.15], [0.5, 0.25], [0.46, 0.285], [0.38, 0.285], [0.35, 0.265]] }],   // balconies for two of the guns
      ['lathe', { m: 'hull', sym: 1, at: [0, 0.01, 0.15], prof: [[-0.61, 0.06, 'dark'], [-0.6, 0.08, 'trim'], [-0.575, 0.086, 'dark'], [-0.54, 0.09, 'trim'], [-0.515, 0.1], [-0.42, 0.1], [-0.4, 0]] }], ['engine', { at: [-0.67, 0.01, 0.15], sym: 1, r: 0.068, len: 0.08 }], ['engine', { at: [-0.64, 0.0, 0], r: 0.05, len: 0.08 }],
    ] },

    // ── the enemy lines: raider, gunship, carrier (their fighters above and below) ──
    vex_raider: { name: 'Vex Raider', family: 'vex', aspect: 124 / 297, parts: [
      ['hull', { m: 'black', prof: [[0, 1], [0.45, 0.9], [0.95, 0.3], [1, -0.1], [0.7, -0.7], [0, -1]], lin: 1, rivet: 1, secs: [[-0.8, 0.13, 0.1, 0.11], [-0.7, 0.2, 0.135, 0.13], [-0.34, 0.215, 0.145, 0.14], [0.1, 0.19, 0.135, 0.13], [0.5, 0.15, 0.115, 0.11], [0.74, 0.105, 0.085, 0.085], [0.86, 0.06, 0.055, 0.055], [0.97, 0.008, 0.008, 0.008]], cols: [-0.8, -0.62, -0.32, -0.02, 0.24, 0.5, 0.74, 0.86, 0.97], key: { k: 'black', d: 'dark', s: 'silver', t: 'steel' }, paint: 'kkkkkkss kkdkdkts dkkdkkts kkkkkkss kkkkkkss',
        bands: [{ m: 'silver', x: [0.735, 0.775], q: [0, 1], h: 0.009 }, { m: 'red', x: [0.8, 0.825], q: [0, 0.75], h: 0.008 }, { m: 'red', x: [0.27, 0.66], q: [0.215, 0.262], h: 0.007 }, { m: 'red', x: [-0.02, 0.0], q: [0.24, 0.52], h: 0.007 }, { m: 'red', x: [-0.31, -0.29], q: [0.24, 0.52], h: 0.007 }] }],
      ['plate', { m: 'black', y: [0.09, 0.2], b: 0.016, slope: 0.03, shape: [[-0.68, -0.09], [-0.36, -0.11], [-0.12, -0.05], [-0.05, 0], [-0.12, 0.05], [-0.36, 0.11], [-0.68, 0.09]] }], ['plate', { m: 'red', sym: 1, y: [0.1, 0.152], b: 0.004, shape: [[-0.3, 0.105], [-0.06, 0.09], [0.12, 0.028], [0.12, 0.0], [0.155, 0.0], [0.155, 0.04], [-0.05, 0.115], [-0.3, 0.132]] }],
      ['plate', { m: 'glass', y: [0.07, 0.15], b: 0.014, slope: 0.012, shape: [[0.2, -0.035], [0.36, -0.028], [0.42, 0], [0.36, 0.028], [0.2, 0.035]] }], ['lathe', { m: 'white', sym: 1, axis: 'y', on: 1, each: [[0.16, 0.42, 0], [0.33, 0.42, 0], [0.46, 0.42, 0], [0.58, 0.42, 0]], prof: [[-0.005, 0.012], [0.006, 0.01], [0.01, 0]], seg: 8 }], ['plate', { m: 'silver', y: [0.12, 0.158], b: 0.006, shape: box(-0.03, 0.14, -0.014, 0.014) }],
      ['plate', { m: 'red', sym: 1, at: [-0.52, 0.197, 0.045], y: [0, 0.01], b: 0.003, shape: box(-0.045, 0.045, -0.007, 0.007) }], ['lathe', { m: 'dark', axis: 'y', at: [-0.24, 0.17, 0], prof: [[0, 0.06, 'steel'], [0.035, 0.052], [0.05, 0.03], [0.052, 0]] }], ['gun', { kind: 'turret', sym: 1, at: [-0.23, 0.2, 0.018], len: 0.17 }],
      // twin framed wings and a fin, as on the fighter
      ['plate', { m: 'silver', sym: 1, y: [-0.02, 0.026], b: 0.008, taper: [0.18, 0.41, 0.65], frame: [0.026, 'silver', 'black'], shape: [[-0.76, 0.16], [-0.24, 0.16], [-0.42, 0.405], [-0.68, 0.405]] }], ['plate', { m: 'red', sym: 1, y: [0.0, 0.028], b: 0.004, taper: [0.18, 0.41, 0.7], shape: [[-0.63, 0.3], [-0.5, 0.3], [-0.51, 0.318], [-0.63, 0.318]] }], ['plate', { m: 'silver', at: [0, 0.18, 0], rot: [-90, 0, 0], y: [-0.011, 0.011], b: 0.005, frame: [0.018, 'silver', 'black'], shape: [[-0.68, 0], [-0.38, 0], [-0.47, 0.12], [-0.64, 0.12]] }],
      ['plate', { m: 'silver', sym: 1, y: [-0.01, 0.03], b: 0.006, shape: [[0.02, 0.17], [0.5, 0.13], [0.5, 0.155], [0.05, 0.21]] }],
      ['gun', { kind: 'twin', sym: 1, at: [-0.16, -0.02, 0.255], r: 0.034, len: 0.11, bar: 0.14, gap: 0.014, tip: 'silver' }], ['plate', { m: 'dark', sym: 1, y: [-0.03, 0.0], b: 0.005, shape: box(-0.16, -0.09, 0.18, 0.25) }],
      ['engine', { at: [-0.9, 0.0, 0.15], sym: 1, r: 0.068, len: 0.12, lip: 'red', shell: 'silver', flute: 9 }], ['engine', { at: [-0.92, 0.03, 0], r: 0.076, len: 0.14, lip: 'red', shell: 'silver', flute: 10 }],
    ] },
    vex_gunship: { name: 'Vex Gunship', family: 'vex', aspect: 113 / 360, parts: [
      ['hull', { m: 'black', prof: [[0, 1], [0.6, 0.95], [0.97, 0.35], [1, -0.15], [0.7, -0.75], [0, -1]], lin: 1, rivet: 1, secs: [[-0.82, 0.17, 0.085, 0.1], [-0.72, 0.205, 0.105, 0.11], [-0.2, 0.21, 0.115, 0.12], [0.3, 0.185, 0.11, 0.11], [0.7, 0.13, 0.085, 0.085], [0.9, 0.085, 0.06, 0.06], [0.96, 0.06, 0.05, 0.05]], cols: [-0.82, -0.56, -0.34, -0.1, 0.12, 0.36, 0.6, 0.78, 0.96], key: { k: 'black', d: 'dark', s: 'silver', t: 'steel' }, paint: 'kkkdkkkk kdkkdkkd dkkdkkdk kkkkkkkk kkkkkkkk', cap: 'steel',
        bands: [{ m: 'red', x: [0.925, 0.95], q: [0, 1], h: 0.009 }, { m: 'silver', x: [0.77, 0.8], q: [0, 0.7], h: 0.009 }, { m: 'red', x: [0.42, 0.72], q: [0.24, 0.28], h: 0.007 }, { m: 'silver', x: [0.1, 0.13], q: [0, 0.6], h: 0.008 }] }],
      // hexagon armour along the flanks, each with a lit edge
      ['plate', { m: 'black', sym: 1, each: [[-0.47, 0, 0.2], [-0.02, 0, 0.19], [0.38, 0, 0.165, 0, 4, 0]], y: [-0.06, 0.055], b: 0.01, slope: 0.008, frame: [0.013, 'red', 'black'], shape: [[-0.15, -0.05], [0.1, -0.05], [0.15, 0.0], [0.1, 0.075], [-0.12, 0.075], [-0.15, 0.04]] }], ['plate', { m: 'silver', sym: 1, each: [[-0.26, 0, 0.225], [0.19, 0, 0.2]], y: [-0.03, 0.035], b: 0.006, shape: box(-0.022, 0.022, -0.05, 0.05) }],
      // superstructure stepped up aft, with its silver shoulder
      ['plate', { m: 'black', y: [0.08, 0.175], b: 0.014, slope: 0.02, shape: [[-0.78, -0.12], [-0.34, -0.13], [-0.16, -0.06], [-0.1, 0], [-0.16, 0.06], [-0.34, 0.13], [-0.78, 0.12]] }], ['plate', { m: 'silver', sym: 1, y: [0.1, 0.182], b: 0.006, shape: [[-0.74, 0.085], [-0.4, 0.1], [-0.2, 0.042], [-0.12, 0.012], [-0.16, 0.055], [-0.35, 0.125], [-0.74, 0.108]] }], ['plate', { m: 'black', y: [0.16, 0.245], b: 0.014, slope: 0.02, shape: [[-0.66, -0.07], [-0.44, -0.07], [-0.34, 0], [-0.44, 0.07], [-0.66, 0.07]] }], ['plate', { m: 'red', y: [0.2, 0.25], b: 0.005, shape: box(-0.6, -0.575, -0.05, 0.05) }], ['plate', { m: 'silver', at: [0, 0.235, 0], rot: [-90, 0, 0], y: [-0.01, 0.01], b: 0.005, frame: [0.014, 'silver', 'black'], shape: [[-0.64, 0], [-0.4, 0], [-0.45, 0.075], [-0.6, 0.075]] }],
      // three turrets on the centre line
      ['lathe', { m: 'dark', axis: 'y', each: [[-0.25, 0.165, 0], [0.24, 0.105, 0], [0.55, 0.09, 0]], prof: [[0, 0.055, 'steel'], [0.03, 0.05], [0.045, 0.03], [0.047, 0]] }], ['gun', { kind: 'turret', sym: 1, at: [-0.24, 0.195, 0.017], len: 0.15 }], ['gun', { kind: 'turret', sym: 1, at: [0.25, 0.135, 0.017], len: 0.15 }], ['gun', { kind: 'turret', at: [0.56, 0.12, 0], len: 0.13 }],
      ['plate', { m: 'red', sym: 1, y: [0.09, 0.128], b: 0.004, shape: [[-0.08, 0.1], [0.02, 0.1], [0.08, 0.05], [0.1, 0.05], [0.03, 0.12], [-0.08, 0.12]] }], ['plate', { m: 'glass', y: [0.06, 0.118], b: 0.012, slope: 0.01, shape: [[0.36, -0.025], [0.44, -0.02], [0.47, 0], [0.44, 0.02], [0.36, 0.025]] }], ['lathe', { m: 'white', sym: 1, axis: 'y', on: [0.32, 0.33, 0], repeat: [6, 0.1, 0, 0], prof: [[-0.005, 0.009], [0.005, 0.008], [0.008, 0]], seg: 8 }],
      ['plate', { m: 'silver', sym: 1, y: [-0.02, 0.018], b: 0.006, shape: [[0.62, 0.12], [0.94, 0.06], [0.97, 0.08], [0.9, 0.115], [0.66, 0.16]] }], ['plate', { m: 'silver', sym: 1, y: [-0.025, 0.02], b: 0.007, taper: [0.2, 0.31, 0.7], frame: [0.018, 'silver', 'black'], shape: [[-0.8, 0.18], [-0.62, 0.18], [-0.68, 0.3], [-0.78, 0.3]] }],
      ['engine', { at: [-0.92, 0.0, 0.075], sym: 1, r: 0.062, len: 0.12, lip: 'red', shell: 'silver', flute: 9 }], ['engine', { at: [-0.89, 0.0, 0.195], sym: 1, r: 0.05, len: 0.1, lip: 'red', shell: 'silver', flute: 8 }],
    ] },
    vex_carrier: { name: 'Vex Carrier', family: 'vex', aspect: 120 / 360, mats: { lampw: [0xfff2d8, 'glow', 0.4, 0] }, parts: [
      ['hull', { m: 'black', prof: [[0, 1], [0.9, 1], [1, 0.6], [1, 0.1], [0.75, -0.7], [0, -1]], lin: 1, secs: [[-0.86, 0.2, 0.09, 0.12], [-0.74, 0.27, 0.1, 0.14], [0.66, 0.27, 0.1, 0.13], [0.86, 0.18, 0.08, 0.1], [0.97, 0.12, 0.06, 0.07]], cols: [-0.86, -0.64, -0.38, -0.12, 0.14, 0.4, 0.66, 0.86, 0.97], key: { k: 'black', d: 'dark', s: 'silver' }, paint: 'kkkkkkkk kdkdkdkk dkdkdkdk kkkkkkkk kkkkkkkk', cap: 'steel', bands: [{ m: 'silver', x: [0.955, 0.97], q: [0, 1], h: 0.01 }, { m: 'dark', x: [-0.42, 0.82], q: [0, 0.142], h: 0.018 }, { m: 'steel', x: [-0.42, 0.82], q: [0.142, 0.15], h: 0.024 }, ...[-0.4, -0.12, 0.16, 0.44].map(x => ({ m: 'lampw', x: [x, x + 0.2], q: [0.112, 0.12], h: 0.024 })), { m: 'silver', x: [-0.6, 0.66], q: [0.205, 0.235], h: 0.012 }] }],
      // the flight deck: runway lamps, edge strips, red end panel
      ['studs', { m: 'lampw', r: 0.014, pts: [...steps(0, 9, 9).map(i => [-0.34 + i * 0.12, 0.112, 0]), ...[-0.075, 0.075].flatMap(z => [0.62, 0.7].map(x => [x, 0.112, z]))] }], ['plate', { m: 'black', each: [[-0.24, 0, -0.07], [0.02, 0, 0.075], [0.28, 0, -0.07]], y: [0.1, 0.122], b: 0.004, shape: box(-0.09, 0.09, -0.045, 0.045), frame: [0.006, 'steel', 'black'] }], ['plate', { m: 'red', sym: 1, at: [0.46, 0.11, 0.105], repeat: [2, 0.05, 0, 0], y: [0, 0.011], b: 0.003, shape: box(-0.017, 0.017, -0.006, 0.006) }], ['plate', { m: 'red', y: [0.07, 0.092], b: 0.004, shape: box(0.89, 0.915, -0.11, 0.11) }],
      ['tube', { m: 'silver', sym: 1, r: 0.01, pts: [[0.67, 0.085, 0.27], [0.86, 0.066, 0.18], [0.96, 0.05, 0.12]] }], ['plate', { m: 'red', sym: 1, on: 1, each: [[-0.5, 0.42, 0], [-0.1, 0.42, 0], [0.3, 0.42, 0], [0.58, 0.42, 0]], y: [-0.005, 0.01], b: 0.003, shape: box(-0.05, 0.05, -0.009, 0.009) }],
      // three fighters parked on their lifts
      ['plate', { m: 'silver', each: [[-0.24, 0.12, -0.07], [0.02, 0.12, 0.075], [0.28, 0.12, -0.07]], y: [0.004, 0.018], b: 0.003, shape: [[-0.06, -0.034], [-0.02, -0.034], [0.005, -0.012], [0.005, 0.012], [-0.02, 0.034], [-0.06, 0.034]] }], ['plate', { m: 'black', each: [[-0.24, 0.12, -0.07], [0.02, 0.12, 0.075], [0.28, 0.12, -0.07]], y: [0.004, 0.034], b: 0.006, shape: [[-0.066, -0.014], [0.03, -0.012], [0.078, 0], [0.03, 0.012], [-0.066, 0.014]] }], ['plate', { m: 'red', each: [[-0.24, 0.12, -0.07], [0.02, 0.12, 0.075], [0.28, 0.12, -0.07]], y: [0.02, 0.038], b: 0.002, shape: [[-0.04, -0.006], [0.02, -0.004], [0.02, 0.004], [-0.04, 0.006]] }],
      // the hangar mouth aft, ringed in light
      ['plate', { m: 'dark', at: [-0.56, 0, 0.03], y: [0.09, 0.13], b: 0.01, shape: [[-0.1, -0.12], [0.07, -0.12], [0.14, -0.05], [0.14, 0.05], [0.07, 0.12], [-0.1, 0.12]], frame: [0.02, 'silver', 'hole'] }], ['plate', { m: 'red', at: [-0.56, 0.118, 0.03], y: [0, 0.01], b: 0.003, shape: box(-0.075, -0.06, -0.07, 0.07) }], ['plate', { m: 'lampw', sym: 1, at: [-0.52, 0.12, 0.03], repeat: [3, 0.035, 0, 0], y: [0, 0.01], b: 0.003, shape: box(-0.008, 0.008, 0.045, 0.06) }],
      // tower to port, red under its roof
      ['plate', { m: 'black', at: [-0.5, 0, -0.205], y: [0.06, 0.2], b: 0.016, slope: 0.018, shape: [[-0.28, -0.075], [0.2, -0.075], [0.3, -0.03], [0.3, 0.04], [0.2, 0.065], [-0.28, 0.065]] }], ['plate', { m: 'red', at: [-0.56, 0, -0.205], y: [0.19, 0.235], b: 0.006, shape: box(-0.105, 0.105, -0.05, 0.045) }], ['plate', { m: 'silver', at: [-0.56, 0, -0.205], y: [0.23, 0.275], b: 0.01, slope: 0.015, frame: [0.016, 'silver', 'black'], shape: [[-0.12, -0.065], [0.1, -0.065], [0.14, -0.02], [0.14, 0.02], [0.1, 0.06], [-0.12, 0.06]] }], ['tube', { m: 'silver', r: 0.007, pts: [[-0.62, 0.26, -0.205], [-0.65, 0.4, -0.205]] }], ['plate', { m: 'lampw', at: [-0.3, 0.198, -0.24], repeat: [3, 0, 0, 0.026], y: [0, 0.01], b: 0.003, shape: box(-0.022, 0.022, -0.007, 0.007) }],
      ['lathe', { m: 'dark', axis: 'y', each: [[-0.12, 0.09, -0.225], [0.36, 0.09, -0.225], [0.12, 0.09, 0.225], [0.52, 0.09, 0.225]], prof: [[0, 0.045, 'steel'], [0.03, 0.04], [0.045, 0.025], [0.047, 0]] }], ...[[-0.12, -0.225], [0.36, -0.225], [0.12, 0.225], [0.52, 0.225]].map(([x, z]) => ['gun', { kind: 'turret', at: [x + 0.01, 0.12, z], len: 0.12 }]),
      ['plate', { m: 'black', sym: 1, y: [-0.07, 0.03], b: 0.012, slope: 0.01, shape: [[-0.8, 0.25], [-0.42, 0.25], [-0.46, 0.32], [-0.74, 0.32]] }], ['plate', { m: 'silver', sym: 1, y: [0.02, 0.038], b: 0.005, shape: [[-0.72, 0.285], [-0.5, 0.285], [-0.52, 0.305], [-0.71, 0.305]] }],
      ['engine', { at: [-0.94, -0.01, 0.19], sym: 1, r: 0.052, len: 0.1, lip: 'red', shell: 'silver', flute: 8 }], ['engine', { at: [-0.95, -0.01, 0.065], sym: 1, r: 0.06, len: 0.12, lip: 'red', shell: 'silver', flute: 9 }],
    ] },

    krag_fighter: { name: 'Krag Fighter', family: 'krag', aspect: 66 / 156, ...GRIM, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.8, 1], [1, 0.5], [0.98, -0.1], [0.66, -0.9], [0, -1]], lin: 1, rivet: 1, secs: [[-0.7, 0.2, 0.15, 0.15], [-0.62, 0.26, 0.17, 0.17], [-0.38, 0.27, 0.18, 0.18], [0.5, 0.26, 0.17, 0.17], [0.7, 0.19, 0.13, 0.13], [0.85, 0.095, 0.08, 0.08], [0.93, 0.015, 0.02, 0.02]], cols: [-0.7, -0.41, 0.04, 0.5, 0.7, 0.93], key: { r: 'hull', d: 'hull2', p: 'patch', b: 'belly' }, paint: 'dprrd drprr drrpd bbbbb bbbbb', bands: [{ m: 'bronze', x: [0.48, 0.53], q: [0, 0.8], h: 0.02 }, { m: 'bronze', x: [-0.42, -0.375], q: [0, 0.8], h: 0.018 }] }],
      ['plate', { m: 'hull', y: [0.14, 0.215], b: 0.022, slope: 0.02, shape: [[-0.12, -0.07], [-0.07, -0.125], [0.11, -0.125], [0.17, -0.07], [0.42, -0.03], [0.44, 0], [0.42, 0.03], [0.17, 0.07], [0.11, 0.125], [-0.07, 0.125], [-0.12, 0.07]] }], ['plate', { m: 'port', y: [0.18, 0.25], b: 0.025, slope: 0.012, shape: [[-0.085, -0.055], [-0.05, -0.09], [0.08, -0.09], [0.115, -0.055], [0.115, 0.055], [0.08, 0.09], [-0.05, 0.09], [-0.085, 0.055]] }],
      ['plate', { m: 'hull2', at: [-0.52, 0, 0], y: [0.14, 0.21], b: 0.014, shape: box(-0.09, 0.09, -0.15, 0.15), rivets: [0.12, 0.012, 'trim'] }], ['plate', { m: 'hole', at: [-0.5, 0.205, -0.09], repeat: [4, 0, 0, 0.06], y: [0, 0.012], b: 0.004, shape: box(-0.055, 0.055, -0.017, 0.017) }],
      ['plate', { m: 'hull', sym: 1, y: [-0.04, 0.05], b: 0.014, taper: [0.26, 0.42, 0.7], shape: [[-0.5, 0.24], [0.02, 0.24], [-0.07, 0.41], [-0.42, 0.41]], rivets: [0.1, 0.011, 'trim'] }], ['plate', { m: 'patch', sym: 1, y: [0.0, 0.056], b: 0.006, taper: [0.26, 0.42, 0.72], shape: [[-0.36, 0.28], [-0.2, 0.28], [-0.22, 0.37], [-0.34, 0.37]] }], ['lathe', { m: 'lamp', sym: 1, axis: 'y', on: [0.6, 0.3, 0], prof: [[-0.01, 0.034, 'trim'], [0.014, 0.03, 'trim'], [0.014, 0.02], [0.026, 0]] }],
      ['plate', { m: 'patch', each: [[0.6, 0.147, -0.07, 0, 14, -11], [-0.25, 0.168, 0.16, 0, -8, 0]], y: [0, 0.018], b: 0.005, shape: box(-0.065, 0.065, -0.05, 0.05), rivets: [0.08, 0.009, 'trim'] }], ['plate', { m: 'hull2', at: [0.61, 0.145, 0.075], rot: [0, -10, -11], y: [0, 0.018], b: 0.005, shape: box(-0.055, 0.055, -0.045, 0.045), rivets: [0.08, 0.009, 'trim'] }], ['tube', { m: 'bronze', r: 0.02, pts: [[-0.33, 0.1, -0.24], [-0.31, 0.19, -0.2], [-0.16, 0.2, -0.19], [-0.02, 0.19, -0.2], [0.0, 0.1, -0.24]] }],
      ['gun', { kind: 'twin', sym: 1, at: [0.1, 0.0, 0.31], r: 0.042, len: 0.13, bar: 0.19, gap: 0.017 }], ['plate', { m: 'dark', sym: 1, y: [-0.03, 0.02], b: 0.008, shape: box(0.1, 0.2, 0.22, 0.3) }],
      ['lathe', { m: 'bronze', prof: [[-0.79, 0.1, 'dark'], [-0.78, 0.15], [-0.7, 0.165], [-0.69, 0]] }], ['engine', { at: [-0.92, 0, 0], r: 0.115, len: 0.15, flute: 9 }],
    ] },
    krag_raider: { name: 'Krag Raider', family: 'krag', aspect: 136 / 308, ...GRIM, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.84, 1], [1, 0.55], [0.99, -0.15], [0.7, -0.9], [0, -1]], lin: 1, rivet: 1, secs: [[-0.68, 0.2, 0.13, 0.14], [-0.36, 0.21, 0.14, 0.15], [-0.32, 0.285, 0.135, 0.15], [0.46, 0.29, 0.13, 0.15], [0.66, 0.275, 0.12, 0.14], [0.9, 0.22, 0.1, 0.12], [0.96, 0.2, 0.085, 0.1]], cols: [-0.68, -0.33, 0.08, 0.26, 0.45, 0.66, 0.82, 0.96], key: { r: 'hull', d: 'hull2', p: 'patch', b: 'belly' }, paint: 'rdrrpdp drrdppr rprrdpr bbdbbdb bbbbbbb', cap: 'hull2',
        bands: [{ m: 'bronze', x: [0.06, 0.1], q: [0, 0.8], h: 0.02 }, { m: 'bronze', x: [0.44, 0.48], q: [0, 0.8], h: 0.02 }, { m: 'bronze', x: [0.92, 0.955], q: [0, 0.8], h: 0.02 }] }],
      // aft castle and the great turret drum
      ['plate', { m: 'hull', at: [-0.5, 0, 0], y: [0.1, 0.24], b: 0.02, slope: 0.02, shape: box(-0.16, 0.15, -0.155, 0.155), rivets: [0.1, 0.009, 'trim'] }], ['plate', { m: 'patch', at: [-0.52, 0, 0], y: [0.22, 0.285], b: 0.014, slope: 0.014, shape: box(-0.09, 0.08, -0.09, 0.09) }], ['lathe', { m: 'steel', axis: 'y', at: [-0.52, 0.28, 0], prof: [[0, 0.05, 'bronze'], [0.03, 0.045], [0.04, 0.036], [0.085, 0.03], [0.09, 0]] }],
      ['lathe', { m: 'hull', axis: 'y', at: [-0.13, 0, 0], prof: [[0.1, 0.19, 'bronze'], [0.16, 0.18, 'bronze'], [0.165, 0.155], [0.21, 0.145], [0.215, 0.115, 'hull2'], [0.25, 0.105, 'hull2'], [0.255, 0.05, 'bronze'], [0.29, 0.042, 'bronze'], [0.295, 0]] }], ['gun', { kind: 'turret', sym: 1, at: [0.0, 0.2, 0.04], len: 0.24, tip: 'bronze' }], ['plate', { m: 'lamp', at: [0.052, 0.13, 0], y: [0, 0.03], b: 0.006, shape: box(-0.012, 0.012, -0.05, 0.05) }],
      // plates, lamps on the shoulders, deck gun, pipes
      ['plate', { m: 'patch', each: [[0.72, 0.115, -0.13, 0, 0, -4], [0.84, 0.1, 0.12, 0, 0, -6]], y: [0, 0.02], b: 0.006, shape: box(-0.07, 0.07, -0.06, 0.06), rivets: [0.06, 0.007, 'trim'] }], ['plate', { m: 'hull', at: [0.27, 0, 0], y: [0.12, 0.15], b: 0.01, shape: box(-0.12, 0.12, -0.17, 0.17), rivets: [0.08, 0.008, 'trim'] }], ['plate', { m: 'lamp', sym: 1, each: [[0.03, 0.05, 0.285], [0.49, 0.05, 0.285]], y: [-0.03, 0.05], b: 0.012, shape: box(-0.026, 0.026, -0.03, 0.03) }],
      ['plate', { m: 'dark', at: [0.34, 0, 0.12], y: [0.14, 0.195], b: 0.01, shape: box(-0.05, 0.05, -0.035, 0.035) }], ['gun', { kind: 'turret', at: [0.36, 0.175, 0.12], len: 0.12, tip: 'bronze' }], ['tube', { m: 'bronze', sym: 1, r: 0.022, pts: [[0.16, 0.05, 0.27], [0.18, 0.06, 0.32], [0.37, 0.06, 0.325], [0.39, 0.05, 0.27]] }],
      ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.08], b: 0.015, taper: [0.2, 0.43, 0.65], shape: [[-0.72, 0.18], [-0.35, 0.18], [-0.44, 0.425], [-0.63, 0.425]], rivets: [0.1, 0.009, 'trim'] }], ['plate', { m: 'patch', sym: 1, y: [0.0, 0.087], b: 0.008, taper: [0.2, 0.43, 0.65], shape: [[-0.6, 0.27], [-0.47, 0.27], [-0.49, 0.36], [-0.59, 0.36]] }], ['lathe', { m: 'steel', sym: 1, at: [-0.46, 0.1, 0.22], prof: [[-0.05, 0], [-0.05, 0.036], [0.0, 0.036, 'bronze'], [0.02, 0.036, 'bronze'], [0.022, 0.03], [0.07, 0.03], [0.072, 0]] }],
      ['lathe', { m: 'bronze', sym: 1, at: [0, 0, 0.12], prof: [[-0.79, 0.07, 'dark'], [-0.78, 0.105], [-0.7, 0.115, 'dark'], [-0.66, 0.1, 'dark'], [-0.65, 0]] }], ['engine', { at: [-0.92, 0, 0.12], sym: 1, r: 0.085, len: 0.15, flute: 9 }],
    ] },
    krag_gunship: { name: 'Krag Gunship', family: 'krag', aspect: 162 / 360, ...GRIM, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.8, 1], [1, 0.55], [0.99, -0.15], [0.7, -0.9], [0, -1]], lin: 1, rivet: 1, secs: [[-0.84, 0.17, 0.11, 0.13], [-0.74, 0.215, 0.125, 0.145], [0.3, 0.225, 0.125, 0.15], [0.56, 0.19, 0.11, 0.135], [0.84, 0.115, 0.085, 0.1], [0.96, 0.06, 0.06, 0.07]], cols: [-0.84, -0.5, -0.24, 0.0, 0.24, 0.42, 0.6, 0.78, 0.96], key: { r: 'hull', d: 'hull2', p: 'patch', b: 'belly' }, paint: 'rrdrprrd drprrdpr rdrdprdr bbbdbbbb bbbbbbbb', cap: 'bronze', bands: [{ m: 'bronze', x: [0.225, 0.255], q: [0, 0.8], h: 0.016 }, { m: 'bronze', x: [0.86, 0.9], q: [0, 0.8], h: 0.014 }, { m: 'bronze', x: [-0.25, -0.22], q: [0, 0.8], h: 0.016 }] }],
      // aft fortress: a wide drum with its own ring of guns, then a second house
      ['plate', { m: 'hull', at: [-0.55, 0, 0], y: [0.1, 0.18], b: 0.018, slope: 0.018, shape: [[-0.26, -0.13], [-0.2, -0.17], [0.14, -0.17], [0.2, -0.13], [0.2, 0.13], [0.14, 0.17], [-0.2, 0.17], [-0.26, 0.13]], rivets: [0.08, 0.008, 'trim'] }], ['lathe', { m: 'bronze', axis: 'y', at: [-0.6, 0, 0], prof: [[0.17, 0.12], [0.205, 0.115], [0.21, 0.095, 'hull'], [0.245, 0.085, 'hull'], [0.25, 0.05], [0.285, 0.042], [0.29, 0]] }], ['plate', { m: 'hull', at: [-0.31, 0, 0], y: [0.1, 0.2], b: 0.016, slope: 0.016, shape: box(-0.075, 0.085, -0.1, 0.1), rivets: [0.08, 0.008, 'trim'] }], ['plate', { m: 'dark', at: [-0.3, 0, 0], y: [0.19, 0.24], b: 0.012, slope: 0.01, shape: box(-0.04, 0.05, -0.055, 0.055) }],
      ['gun', { kind: 'turret', sym: 1, at: [-0.5, 0.21, 0.035], len: 0.13, tip: 'bronze' }], ['gun', { kind: 'turret', sym: 1, at: [-0.26, 0.215, 0.022], len: 0.12, tip: 'bronze' }],
      ['plate', { m: 'hull', at: [0.17, 0, 0], y: [0.11, 0.21], b: 0.016, slope: 0.02, shape: { gear: [6, 0.095, 0.088] } }], ['gun', { kind: 'turret', sym: 1, at: [0.23, 0.18, 0.024], len: 0.17, tip: 'bronze' }], ['gun', { kind: 'turret', sym: 1, at: [0.15, 0.1, 0.175], len: 0.12, tip: 'bronze' }], ['gun', { kind: 'turret', sym: 1, at: [0.78, 0.1, 0.02], len: 0.12, tip: 'bronze' }],
      // wings aft, riveted out of odd plates
      ['plate', { m: 'hull', sym: 1, y: [-0.045, 0.06], b: 0.014, taper: [0.2, 0.43, 0.65], shape: [[-0.82, 0.19], [-0.26, 0.19], [-0.27, 0.29], [-0.46, 0.3], [-0.5, 0.43], [-0.72, 0.43]], rivets: [0.09, 0.009, 'trim'] }], ['plate', { m: 'patch', sym: 1, y: [0.0, 0.066], b: 0.007, taper: [0.2, 0.43, 0.67], shape: [[-0.69, 0.33], [-0.58, 0.33], [-0.58, 0.41], [-0.69, 0.41]], rivets: [0.1, 0.007, 'trim'] }], ['plate', { m: 'hull2', sym: 1, y: [0.0, 0.068], b: 0.007, shape: box(-0.42, -0.3, 0.215, 0.275) }],
      ['lathe', { m: 'steel', sym: 1, at: [-0.19, 0.05, 0.225], repeat: [3, 0.105, 0, 0], prof: [[0, 0], [0, 0.034], [0.01, 0.042], [0.07, 0.042], [0.08, 0.034], [0.08, 0]] }], ['tube', { m: 'bronze', sym: 1, r: 0.02, pts: [[0.12, 0.05, 0.225], [0.2, 0.06, 0.225], [0.21, 0.02, 0.26]] }], ['tube', { m: 'bronze', sym: 1, r: 0.017, pts: [[0.3, 0.04, 0.2], [0.32, 0.05, 0.24], [0.46, 0.05, 0.225], [0.48, 0.04, 0.18]] }],
      ['plate', { m: 'patch', each: [[0.47, 0.11, -0.09, 0, 6, -3], [0.46, 0.11, 0.1, 0, -8, -3], [0.62, 0.095, -0.05, 0, 20, -6]], y: [0, 0.018], b: 0.005, shape: box(-0.05, 0.05, -0.045, 0.045), rivets: [0.05, 0.006, 'trim'] }], ['lathe', { m: 'lamp', sym: 1, axis: 'y', on: 1, each: [[0.33, 0.33, 0], [0.62, 0.33, 0], [0.72, 0.33, 0], [0.81, 0.33, 0], [-0.68, 0.36, 0]], prof: [[-0.01, 0.024, 'trim'], [0.01, 0.021, 'trim'], [0.01, 0.015], [0.02, 0]] }], ['tube', { m: 'hull2', sym: 1, repeat: [3, 0.0, 0.0, 0.045], r: 0.014, pts: [[-0.88, 0.06, 0.2], [-0.82, 0.08, 0.2], [-0.78, 0.08, 0.2]] }],
      ['lathe', { m: 'bronze', sym: 1, at: [0, 0, 0.095], prof: [[-0.89, 0.06, 'dark'], [-0.88, 0.08], [-0.84, 0.085], [-0.83, 0]] }], ['engine', { at: [-0.96, 0, 0.095], sym: 1, r: 0.068, len: 0.1, flute: 9 }],
    ] },
    krag_carrier: { name: 'Krag Carrier', family: 'krag', aspect: 114 / 360, ...GRIM, parts: [
      ['hull', { m: 'hull', prof: [[0, 1], [0.92, 1], [1, 0.6], [1, 0.0], [0.78, -0.75], [0, -1]], lin: 1, rivet: 1, secs: [[-0.88, 0.19, 0.1, 0.13], [-0.78, 0.24, 0.105, 0.14], [0.64, 0.25, 0.105, 0.14], [0.8, 0.17, 0.09, 0.115], [0.96, 0.05, 0.065, 0.07]], cols: [-0.88, -0.6, -0.36, -0.12, 0.12, 0.36, 0.64, 0.8, 0.96], key: { r: 'hull', d: 'hull2', p: 'patch', b: 'belly' }, paint: 'rrdrrdrr dprdprdr rdrdrpdr bbbbbbbb bbbbbbbb', cap: 'bronze', bands: [{ m: 'hull', x: [-0.42, 0.7], q: [0, 0.165], h: 0.018 }, { m: 'line', x: [-0.38, 0.9], q: [0, 0.0085], h: 0.026 }, { m: 'line', x: [-0.38, 0.7], q: [0.08, 0.09], h: 0.026 }] }],
      // flight deck with painted runway lines
      ['studs', { m: 'trim', sym: 1, r: 0.009, pts: steps(0, 9, 9).map(i => [-0.4 + i * 0.118, 0.123, 0.175]) }], ['plate', { m: 'line', y: [0.11, 0.129], b: 0.003, shape: box(0.688, 0.7, -0.1, 0.1) }], ['plate', { m: 'line', each: [[-0.12, 0.12, 0], [0.5, 0.12, 0]], y: [0, 0.012], b: 0.003, shape: box(-0.022, 0.022, -0.028, 0.028) }],
      ['plate', { m: 'patch', each: [[0.07, 0.12, -0.14, 0, 5, 0], [0.22, 0.12, -0.06, 0, -8, 0], [0.22, 0.12, 0.1, 0, 4, 0], [0.32, 0.12, 0.15, 0, 0, 0], [-0.19, 0.12, 0.15, 0, 10, 0]], y: [0, 0.014], b: 0.004, shape: box(-0.045, 0.045, -0.034, 0.034), rivets: [0.05, 0.006, 'trim'] }],
      // the tower: stepped octagon ringed with lamps, masts above
      ['plate', { m: 'hull', at: [-0.56, 0, -0.04], y: [0.09, 0.19], b: 0.018, slope: 0.018, shape: [[-0.15, -0.07], [-0.085, -0.14], [0.085, -0.14], [0.15, -0.07], [0.15, 0.07], [0.085, 0.14], [-0.085, 0.14], [-0.15, 0.07]] }], ['plate', { m: 'hull2', at: [-0.56, 0, -0.04], y: [0.18, 0.255], b: 0.016, slope: 0.016, shape: [[-0.1, -0.045], [-0.055, -0.095], [0.055, -0.095], [0.1, -0.045], [0.1, 0.045], [0.055, 0.095], [-0.055, 0.095], [-0.1, 0.045]] }], ['lathe', { m: 'bronze', axis: 'y', at: [-0.56, 0, -0.04], prof: [[0.25, 0.062], [0.29, 0.054], [0.295, 0.036, 'steel'], [0.33, 0.03, 'steel'], [0.335, 0.014, 'dark'], [0.44, 0.01, 'dark'], [0.445, 0]] }],
      ['studs', { m: 'lamp', r: 0.017, pts: steps(0, 11, 11).map(i => { const a = (i + 0.5) * TAU / 12; return [-0.56 + 0.136 * cos(a), 0.18, -0.04 + 0.128 * sin(a)]; }) }], ['tube', { m: 'dark', each: [[0, 0, 0], [0.05, 0, 0.03]], r: 0.007, pts: [[-0.6, 0.25, -0.09], [-0.63, 0.4, -0.14]] }], ['plate', { m: 'lamp', at: [-0.385, 0, -0.04], y: [0.12, 0.15], b: 0.005, shape: box(-0.012, 0.012, -0.07, 0.07) }],
      // edge gear: lamps, tanks, pipes, guns
      ['studs', { m: 'lamp', sym: 1, r: 0.018, pts: [[-0.28, 0.33], [-0.14, 0.33], [0.38, 0.33], [0.54, 0.33], [0.61, 0.33], [0.72, 0.33], [0.8, 0.33], [0.88, 0.33]] }], ['lathe', { m: 'steel', at: [-0.2, 0.04, -0.262], repeat: [4, 0.055, 0, 0], prof: [[0, 0], [0, 0.026], [0.008, 0.034], [0.04, 0.034], [0.048, 0.026], [0.048, 0]] }], ['lathe', { m: 'steel', at: [0.1, 0.04, 0.262], repeat: [4, 0.055, 0, 0], prof: [[0, 0], [0, 0.026], [0.008, 0.034], [0.04, 0.034], [0.048, 0.026], [0.048, 0]] }], ['tube', { m: 'bronze', sym: 1, r: 0.016, pts: [[0.05, 0.05, 0.24], [0.06, 0.07, 0.285], [0.17, 0.07, 0.29], [0.19, 0.05, 0.24]] }], ['tube', { m: 'bronze', sym: 1, r: 0.012, pts: [[0.66, 0.08, 0.24], [0.8, 0.07, 0.165], [0.94, 0.05, 0.06]] }],
      ['plate', { m: 'hull', sym: 1, y: [-0.06, 0.06], b: 0.014, slope: 0.01, shape: [[-0.78, 0.22], [-0.42, 0.22], [-0.45, 0.3], [-0.74, 0.3]], rivets: [0.08, 0.008, 'trim'] }], ['gun', { kind: 'turret', sym: 1, at: [-0.52, 0.08, 0.26], len: 0.15, tip: 'bronze' }], ['gun', { kind: 'turret', sym: 1, at: [0.42, 0.075, 0.262], len: 0.13, tip: 'bronze' }], ['plate', { m: 'dark', sym: 1, each: [[-0.53, 0, 0.26], [0.41, 0, 0.262]], y: [0.02, 0.1], b: 0.01, slope: 0.008, shape: box(-0.04, 0.04, -0.032, 0.032) }],
      ['plate', { m: 'patch', at: [-0.82, 0, 0.0], y: [0.09, 0.15], b: 0.012, shape: box(-0.06, 0.07, -0.1, 0.1), rivets: [0.08, 0.008, 'trim'] }], ['plate', { m: 'lamp', sym: 1, at: [-0.85, 0.148, 0.05], repeat: [2, 0.05, 0, 0], y: [0, 0.014], b: 0.004, shape: box(-0.012, 0.012, -0.012, 0.012) }],
      ['engine', { at: [-0.96, 0.0, 0.065], sym: 1, r: 0.055, len: 0.1, flute: 8 }], ['engine', { at: [-0.94, 0.0, 0.18], sym: 1, r: 0.045, len: 0.09, flute: 8 }],
    ] },

    nox_fighter: { name: 'Nox Fighter', family: 'nox', aspect: 108 / 190, ...SEA, parts: [
      ['hull', { m: 'sea', round: 2.1, secs: [[-0.66, 0.2, 0.16, 0.17], [-0.5, 0.255, 0.2, 0.21], [-0.05, 0.29, 0.215, 0.23], [0.35, 0.255, 0.19, 0.2], [0.7, 0.155, 0.12, 0.13], [0.88, 0.075, 0.065, 0.07], [0.94, 0.03, 0.03, 0.03]], cols: [-0.66, -0.42, 0.0, 0.5, 0.8, 0.94], rows: [0, 0.5, 1], key: { s: 'sea', b: 'deep', v: 'slate' }, paint: 'vsssv bbbbb', groove: 0.4 }],
      ['plate', { m: 'slate', y: [0.15, 0.245], b: 0.03, slope: 0.03, shape: [[-0.37, 0], [-0.22, -0.11], [0.12, -0.17], [0.38, -0.13], [0.45, 0], [0.38, 0.13], [0.12, 0.17], [-0.22, 0.11]] }], ['lathe', { m: 'mint', axis: 'y', at: [0.13, 0.2, 0], sq: [1.75, 0.9], prof: [[0, 0.135], [0.04, 0.128], [0.08, 0.1], [0.11, 0.05], [0.12, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.014, pts: [[-0.12, 0.225, 0], [-0.05, 0.225, -0.085], [0.13, 0.225, -0.13], [0.31, 0.215, -0.085], [0.38, 0.205, 0], [0.31, 0.215, 0.085], [0.13, 0.225, 0.13], [-0.05, 0.225, 0.085]] }],
      ['plate', { m: 'sea', sym: 1, y: [-0.05, 0.06], b: 0.025, taper: [0.25, 0.52, 0.5], shape: [[0.0, 0.24], [-0.05, 0.32], [-0.3, 0.5], [-0.38, 0.52], [-0.58, 0.49], [-0.61, 0.43], [-0.48, 0.22]] }], ['plate', { m: 'slate', sym: 1, y: [0.05, 0.13], b: 0.025, slope: 0.012, shape: [[-0.6, 0.24], [-0.38, 0.23], [-0.25, 0.29], [-0.3, 0.32], [-0.5, 0.34], [-0.61, 0.31]] }],
      ['lathe', { m: 'slate', sym: 1, on: 1, axis: 'y', each: [[0.42, 0.46, 0], [0.54, 0.46, 0], [0.77, 0.44, 0]], sq: [1.3, 0.8], prof: [[-0.02, 0.045], [0.02, 0.04], [0.038, 0.022, 'mint'], [0.042, 0]] }],
      ['lathe', { m: 'slate', prof: [[-0.84, 0.11, 'deep'], [-0.835, 0.17], [-0.74, 0.185, 'trim'], [-0.725, 0.18], [-0.71, 0.2], [-0.58, 0.215], [-0.5, 0.18], [-0.49, 0]] }], ['gun', { kind: 'lance', sym: 1, at: [-0.02, -0.03, 0.31] }], ['engine', { at: [-0.92, 0, 0], r: 0.125, len: 0.1, shell: 'slate' }],
    ] },
    nox_raider: { name: 'Nox Raider', family: 'nox', aspect: 156 / 338, ...SEA, parts: [
      ['hull', { m: 'slate', round: 2.3, secs: [[-0.78, 0.17, 0.12, 0.13], [-0.6, 0.235, 0.15, 0.16], [-0.2, 0.24, 0.155, 0.17], [0.2, 0.2, 0.14, 0.155], [0.6, 0.145, 0.11, 0.12], [0.86, 0.08, 0.07, 0.075], [0.96, 0.03, 0.03, 0.03]], cols: [-0.78, -0.5, -0.12, 0.2, 0.52, 0.8, 0.96], rows: [0, 0.28, 0.52, 1], key: { s: 'sea', b: 'deep', v: 'slate' }, paint: 'vvvvvv svssvs bbbbbb', groove: 0.4 }],
      // shells laid one over the other along the back
      ['plate', { m: 'sea', y: [0.11, 0.185], b: 0.026, slope: 0.024, shape: [[-0.74, 0], [-0.66, -0.12], [-0.3, -0.19], [0.0, -0.16], [0.1, 0], [0.0, 0.16], [-0.3, 0.19], [-0.66, 0.12]] }], ['plate', { m: 'violet', y: [0.16, 0.225], b: 0.024, slope: 0.024, shape: [[-0.66, 0], [-0.56, -0.08], [-0.26, -0.12], [-0.06, -0.07], [0.0, 0], [-0.06, 0.07], [-0.26, 0.12], [-0.56, 0.08]] }], ['plate', { m: 'sea', y: [0.09, 0.155], b: 0.018, slope: 0.018, shape: [[0.1, -0.09], [0.36, -0.1], [0.64, -0.07], [0.67, 0], [0.64, 0.07], [0.36, 0.1], [0.1, 0.09]] }], ['plate', { m: 'mint', y: [0.13, 0.172], b: 0.014, slope: 0.012, shape: [[0.36, -0.07], [0.58, -0.05], [0.62, 0], [0.58, 0.05], [0.36, 0.07]] }],
      ['lathe', { m: 'mint', axis: 'y', at: [-0.36, 0.205, 0], sq: [1.7, 0.95], prof: [[0, 0.085], [0.03, 0.078], [0.055, 0.05], [0.065, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.012, pts: [[-0.52, 0.222, 0], [-0.46, 0.225, -0.062], [-0.36, 0.228, -0.086], [-0.26, 0.228, -0.062], [-0.2, 0.225, 0], [-0.26, 0.228, 0.062], [-0.36, 0.228, 0.086], [-0.46, 0.225, 0.062]] }], ['plate', { m: 'mint', y: [0.15, 0.19], b: 0.008, shape: box(0.0, 0.17, -0.012, 0.012) }],
      ['plate', { m: 'sea', sym: 1, y: [-0.045, 0.055], b: 0.022, taper: [0.22, 0.44, 0.5], shape: [[-0.12, 0.2], [-0.2, 0.26], [-0.48, 0.43], [-0.66, 0.425], [-0.69, 0.38], [-0.58, 0.2]] }], ['plate', { m: 'violet', sym: 1, y: [0.04, 0.12], b: 0.024, slope: 0.012, shape: [[-0.66, 0.17], [-0.4, 0.17], [-0.32, 0.22], [-0.44, 0.27], [-0.62, 0.27], [-0.67, 0.23]] }],
      ['lathe', { m: 'slate', sym: 1, at: [0, -0.01, 0.27], sq: [0.9, 1], prof: [[-0.42, 0], [-0.4, 0.04], [-0.3, 0.07], [-0.17, 0.062, 'trim'], [-0.155, 0.04, 'deep'], [-0.15, 0]] }], ['gun', { kind: 'twin', sym: 1, at: [-0.24, -0.01, 0.27], r: 0.035, len: 0.08, bar: 0.12, gap: 0.022, tip: 'cyan' }],
      ['lathe', { m: 'slate', sym: 1, on: 1, axis: 'y', each: [[0.12, 0.46, 0], [0.26, 0.46, 0], [0.35, 0.46, 0], [0.45, 0.46, 0], [0.7, 0.45, 0]], sq: [1.3, 0.8], prof: [[-0.02, 0.034], [0.014, 0.03], [0.028, 0.016, 'mint'], [0.032, 0]] }],
      ['lathe', { m: 'slate', sym: 1, at: [0, 0, 0.145], prof: [[-0.83, 0.08, 'deep'], [-0.825, 0.11], [-0.76, 0.118, 'trim'], [-0.745, 0.115], [-0.62, 0.12], [-0.5, 0.06], [-0.49, 0]] }], ['engine', { at: [-0.9, 0, 0.145], sym: 1, r: 0.09, len: 0.08, shell: 'slate' }],
    ] },
    nox_gunship: { name: 'Nox Gunship', family: 'nox', aspect: 192 / 360, ...SEA, parts: [
      ['hull', { m: 'slate', round: 2.4, secs: [[-0.84, 0.18, 0.11, 0.13], [-0.7, 0.26, 0.145, 0.165], [-0.3, 0.27, 0.155, 0.18], [0.1, 0.235, 0.145, 0.17], [0.5, 0.19, 0.125, 0.14], [0.82, 0.115, 0.09, 0.1], [0.94, 0.07, 0.06, 0.065], [0.97, 0.05, 0.04, 0.045]], cols: [-0.84, -0.56, -0.28, 0.02, 0.32, 0.6, 0.82, 0.97], rows: [0, 0.28, 0.52, 1], key: { s: 'sea', b: 'deep', v: 'slate' }, paint: 'vvvvvvv svsvsvs bbbbbbb', groove: 0.4 }],
      ['plate', { m: 'sea', y: [0.11, 0.18], b: 0.028, slope: 0.026, shape: [[-0.66, 0], [-0.58, -0.13], [-0.26, -0.22], [-0.02, -0.2], [0.07, -0.1], [0.07, 0.1], [-0.02, 0.2], [-0.26, 0.22], [-0.58, 0.13]] }], ['plate', { m: 'mint', y: [0.16, 0.215], b: 0.024, slope: 0.024, shape: [[-0.54, 0], [-0.48, -0.09], [-0.22, -0.16], [-0.06, -0.14], [-0.01, 0], [-0.06, 0.14], [-0.22, 0.16], [-0.48, 0.09]] }], ['tube', { m: 'trim', closed: 1, r: 0.013, pts: [[-0.55, 0.178, 0], [-0.48, 0.18, -0.1], [-0.22, 0.182, -0.172], [-0.05, 0.18, -0.145], [0.005, 0.176, 0], [-0.05, 0.18, 0.145], [-0.22, 0.182, 0.172], [-0.48, 0.18, 0.1]] }],
      // the turret: two short barrels on a drum
      ['plate', { m: 'slate', at: [-0.38, 0, 0], y: [0.2, 0.3], b: 0.024, slope: 0.016, shape: box(-0.115, 0.095, -0.085, 0.085) }], ['gun', { kind: 'twin', at: [-0.38, 0.29, 0], r: 0.05, len: 0.09, bar: 0.17, gap: 0.03, tip: 'cyan' }],
      ['plate', { m: 'sea', y: [0.09, 0.16], b: 0.02, slope: 0.02, shape: [[0.07, -0.13], [0.42, -0.14], [0.74, -0.09], [0.77, 0], [0.74, 0.09], [0.42, 0.14], [0.07, 0.13]] }], ['plate', { m: 'violet', y: [0.14, 0.185], b: 0.016, slope: 0.016, shape: [[0.09, -0.09], [0.34, -0.08], [0.47, -0.03], [0.47, 0.03], [0.34, 0.08], [0.09, 0.09]] }], ['plate', { m: 'slate', y: [0.17, 0.23], b: 0.016, slope: 0.014, shape: [[0.15, -0.065], [0.3, -0.06], [0.4, 0], [0.3, 0.06], [0.15, 0.065]] }], ['plate', { m: 'mint', y: [0.13, 0.168], b: 0.012, slope: 0.01, shape: [[0.54, -0.07], [0.7, -0.05], [0.72, 0], [0.7, 0.05], [0.54, 0.07]] }],
      // four fins: two flat, two raised on the shoulders
      ['plate', { m: 'sea', sym: 1, y: [-0.045, 0.055], b: 0.024, taper: [0.24, 0.51, 0.45], shape: [[-0.16, 0.22], [-0.26, 0.32], [-0.45, 0.49], [-0.63, 0.5], [-0.665, 0.46], [-0.62, 0.22]] }], ['plate', { m: 'violet', sym: 1, at: [0, 0.12, 0.19], rot: [-34, 0, 0], y: [-0.025, 0.03], b: 0.018, shape: [[-0.68, 0], [-0.36, 0], [-0.32, 0.05], [-0.45, 0.15], [-0.64, 0.15], [-0.7, 0.1]] }], ['plate', { m: 'mint', sym: 1, at: [0, 0.12, 0.19], rot: [-34, 0, 0], y: [0, 0.036], b: 0.006, shape: [[-0.62, 0.06], [-0.44, 0.06], [-0.48, 0.115], [-0.61, 0.115]] }],
      ['lathe', { m: 'slate', sym: 1, at: [0, -0.02, 0.33], sq: [0.9, 1], prof: [[-0.36, 0], [-0.34, 0.05], [-0.24, 0.082], [-0.11, 0.074, 'trim'], [-0.09, 0.05, 'deep'], [-0.085, 0]] }], ['gun', { kind: 'twin', sym: 1, at: [-0.18, -0.02, 0.33], r: 0.045, len: 0.09, bar: 0.13, gap: 0.028, tip: 'cyan' }],
      ['lathe', { m: 'slate', sym: 1, on: 1, axis: 'y', each: [[0.32, 0.47, 0], [0.39, 0.47, 0], [0.5, 0.47, 0], [0.6, 0.47, 0], [0.78, 0.45, 0], [0.02, 0.47, 0]], sq: [1.3, 0.8], prof: [[-0.02, 0.036], [0.016, 0.032], [0.032, 0.018, 'mint'], [0.036, 0]] }],
      ['lathe', { m: 'slate', sym: 1, at: [0, 0, 0.2], prof: [[-0.84, 0.075, 'deep'], [-0.835, 0.112], [-0.77, 0.12, 'trim'], [-0.755, 0.115], [-0.64, 0.125], [-0.52, 0.06], [-0.51, 0]] }], ['engine', { at: [-0.91, 0, 0.2], sym: 1, r: 0.09, len: 0.08, shell: 'slate' }],
    ] },
    nox_carrier: { name: 'Nox Carrier', family: 'nox', aspect: 146 / 360, ...SEA, parts: [
      ['hull', { m: 'slate', round: 3, secs: [[-0.86, 0.2, 0.09, 0.12], [-0.72, 0.265, 0.105, 0.15], [0.4, 0.27, 0.105, 0.15], [0.7, 0.215, 0.095, 0.13], [0.9, 0.14, 0.075, 0.1], [0.965, 0.07, 0.045, 0.06]], cols: [-0.86, -0.6, -0.2, 0.1, 0.4, 0.7, 0.86, 0.965], rows: [0, 0.3, 0.52, 1], key: { s: 'sea', b: 'deep', v: 'slate' }, paint: 'svvvvss svsvsvs bbbbbbb', groove: 0.4 }],
      // the long rounded deck, three pale lines and its lamps
      ['plate', { m: 'plum', y: [0.09, 0.124], b: 0.012, shape: [[-0.4, -0.17], [0.62, -0.17], [0.74, -0.13], [0.79, -0.05], [0.79, 0.05], [0.74, 0.13], [0.62, 0.17], [-0.4, 0.17]] }], ['plate', { m: 'steel', y: [0.11, 0.136], b: 0.004, shape: box(-0.26, 0.76, -0.009, 0.009) }], ['plate', { m: 'steel', sym: 1, y: [0.11, 0.134], b: 0.004, shape: box(-0.26, 0.73, 0.083, 0.095) }], ['studs', { m: 'mintl', sym: 1, r: 0.0155, pts: steps(0, 6, 6).map(i => [-0.22 + i * 0.155, 0.124, 0.13]) }], ['tube', { m: 'trim', closed: 1, r: 0.011, pts: [[-0.42, 0.112, -0.182], [0.1, 0.116, -0.184], [0.62, 0.112, -0.182], [0.76, 0.108, -0.135], [0.81, 0.106, 0], [0.76, 0.108, 0.135], [0.62, 0.112, 0.182], [0.1, 0.116, 0.184], [-0.42, 0.112, 0.182]] }],
      ['plate', { m: 'sea', y: [0.06, 0.115], b: 0.018, slope: 0.012, shape: [[0.8, -0.085], [0.88, -0.09], [0.9, 0], [0.88, 0.09], [0.8, 0.085]] }],
      // tower: shells climbing to a spire, a ring of lamps round its foot
      ['lathe', { m: 'sea', axis: 'y', at: [-0.57, 0, -0.02], sq: [1.25, 0.95], prof: [[0.07, 0.24], [0.12, 0.23], [0.155, 0.19], [0.16, 0.15, 'slate'], [0.21, 0.135, 'slate'], [0.215, 0.1, 'violet'], [0.26, 0.088, 'violet'], [0.265, 0.06, 'slate'], [0.31, 0.045, 'slate'], [0.35, 0.024, 'trim'], [0.38, 0.022, 'mint'], [0.43, 0.008, 'mint'], [0.435, 0]] }], ['studs', { m: 'mintl', r: 0.019, pts: steps(0, 13, 13).map(i => { const a = (i - 3) * TAU / 15; return [-0.57 + 0.262 * cos(a), 0.142, -0.02 + 0.2 * sin(a)]; }) }],
      ['lathe', { m: 'sea', sym: 1, at: [0.07, 0.03, 0.255], sq: [0.8, 1], prof: [[-0.18, 0], [-0.165, 0.045], [-0.08, 0.078], [0.08, 0.08], [0.16, 0.05], [0.18, 0]] }], ['plate', { m: 'slate', sym: 1, at: [0.1, 0.08, 0.27], y: [0, 0.03], b: 0.01, shape: box(-0.05, 0.05, -0.016, 0.016) }],
      ['plate', { m: 'sea', sym: 1, y: [-0.05, 0.05], b: 0.022, taper: [0.24, 0.39, 0.5], shape: [[-0.42, 0.22], [-0.52, 0.32], [-0.6, 0.385], [-0.72, 0.385], [-0.76, 0.35], [-0.7, 0.22]] }], ['plate', { m: 'violet', sym: 1, at: [-0.63, 0, 0.21], y: [0.08, 0.15], b: 0.02, slope: 0.012, shape: [[-0.11, -0.03], [0.05, -0.035], [0.1, 0], [0.04, 0.04], [-0.09, 0.04]] }],
      ['lathe', { m: 'slate', sym: 1, at: [0, -0.01, 0.295], prof: [[-0.5, 0], [-0.48, 0.04], [-0.4, 0.056], [-0.34, 0.05, 'trim'], [-0.33, 0.03, 'deep'], [-0.325, 0]] }], ['gun', { kind: 'twin', sym: 1, at: [-0.39, -0.01, 0.295], r: 0.032, len: 0.07, bar: 0.12, gap: 0.016, tip: 'cyan' }], ['lathe', { m: 'slate', sym: 1, on: 1, axis: 'y', each: [[-0.16, 0.36, 0], [0.44, 0.44, 0], [0.62, 0.44, 0], [0.7, 0.44, 0]], sq: [1.3, 0.8], prof: [[-0.02, 0.032], [0.014, 0.028], [0.028, 0.016, 'mint'], [0.032, 0]] }],
      ['plate', { m: 'slate', y: [-0.07, 0.07], b: 0.02, shape: [[-0.96, -0.115], [-0.9, -0.14], [-0.83, -0.14], [-0.83, 0.14], [-0.9, 0.14], [-0.96, 0.115]] }], ['engine', { at: [-0.965, 0, 0.055], sym: 1, r: 0.055, len: 0.04, shell: 'slate' }], ['engine', { at: [-0.91, 0, 0.2], sym: 1, r: 0.05, len: 0.07, shell: 'slate' }],
    ] },

    pirate_fighter: { name: 'Pirate Fighter', family: 'pirate', aspect: 279 / 384, ...SCRAP, parts: [
      ['hull', { m: 'red', prof: [[0, 1], [1, 0.12], [0.98, -0.2], [0.5, -0.9], [0, -1]], lin: 1, ridge: 1, secs: [[-0.27, 0.27, 0.13, 0.12], [-0.22, 0.29, 0.15, 0.14], [0.02, 0.235, 0.155, 0.14], [0.3, 0.18, 0.135, 0.12], [0.6, 0.085, 0.09, 0.08], [0.72, 0.065, 0.075, 0.07], [0.86, 0.075, 0.065, 0.06], [0.985, 0.006, 0.01, 0.01]], cols: [-0.27, 0.0, 0.3, 0.985], rake: 0.08, key: { r: 'red', b: 'belly' }, paint: 'rrr rrr bbb bbb' }],
      // the hook at the bow
      ['tube', { m: 'red', r: [0.07, 0.018], flat: 0.7, pts: [[0.9, 0.0, -0.02], [0.82, 0.01, -0.14], [0.7, 0.015, -0.23], [0.6, 0.015, -0.245]] }], ['tube', { m: 'red', r: [0.03, 0.006], pts: [[0.68, 0.015, -0.215], [0.71, 0.015, -0.16], [0.7, 0.015, -0.12]] }],
      // crescent wings edged with spikes
      ['plate', { m: 'red', sym: 1, y: [-0.03, 0.045], b: 0.014, taper: [0.2, 0.64, 0.4], shape: [[0.19, 0.18], [0.17, 0.33], [0.11, 0.47], [0.02, 0.545], [-0.12, 0.585], [-0.27, 0.635], [-0.18, 0.56], [-0.08, 0.45], [-0.03, 0.33], [-0.05, 0.2]] }],
      ['lathe', { m: 'spike', sym: 1, each: [[0.14, 0.01, 0.42, 0, -30, 0], [0.17, 0.01, 0.3, 0, -10, 0], [0.08, 0.01, 0.5, 0, -48, 0], [-0.04, 0.01, 0.55, 0, -75, 0], [-0.13, 0.01, 0.57, 0, -100, 0], [-0.04, 0.01, 0.4, 0, -188, 0], [-0.09, 0.01, 0.48, 0, -196, 0], [0.3, 0.02, 0.15, 0, -62, 0], [0.42, 0.02, 0.12, 0, -58, 0]], prof: [[0, 0.02], [0.15, 0]], seg: 7 }],
      // black tar patches and bolts
      ...[[-0.13, 0.082, -0.14, -26, 8, 0, 1], [0.0, 0.082, 0.135, 30, -14, 0, 0.95], [0.37, 0.073, -0.075, -36, 14, -8, 0.62], [0.42, 0.066, 0.072, 36, -16, -8, 0.6]].map(([x, y, z, a, b, c, k], i) => ['plate', { m: 'tar', at: [x, y, z], rot: [a, b, c], y: [0, 0.02], b: 0.004, shape: steps(0, 17, 17).map(j => { const t = j * TAU / 18, r = k * (0.128 + 0.012 * sin(j * 2.3 + i * 2) - (j % 3 === 1 ? 0.024 : 0)); return [cos(t) * r * 1.2, sin(t) * r * 0.85]; }) }]),
      ['studs', { m: 'spike', sym: 1, r: 0.019, pts: [[-0.2, 0.225], [-0.02, 0.225], [0.05, 0.045, 0.28], [0.13, 0.04, 0.27], [-0.02, 0.04, 0.4], [0.04, 0.035, 0.43]] }], ['studs', { m: 'spike', r: 0.019, pts: [[0.02, 0.16, 0], [0.14, 0.15, 0], [0.26, 0.142, 0], [0.4, 0.125, 0], [0.54, 0.1, 0]] }], ['plate', { m: 'glass', sym: 1, on: [0.62, 0.13, 0], y: [-0.004, 0.014], b: 0.005, shape: [[-0.05, 0.03], [-0.03, -0.028], [0.03, -0.022], [0.055, 0.018]] }],
      ['lathe', { m: 'red', flute: [7, 0.05], prof: [[-0.47, 0.13, 'tar'], [-0.475, 0.185], [-0.42, 0.18], [-0.32, 0.12], [-0.28, 0.1], [-0.26, 0]] }], ['engine', { at: [-0.5, 0, 0], r: 0.14, len: 0.06, shell: 'red' }], ['gun', { kind: 'twin', sym: 1, at: [0.2, -0.03, 0.2], r: 0.036, len: 0.1, bar: 0.12, gap: 0.016 }],
    ] },
    pirate_gunship: { name: 'Pirate Gunship', family: 'pirate', aspect: 204 / 384, ...SCRAP, parts: [
      ['hull', { m: 'rusty', round: 2.5, rivet: 1, secs: [[-0.24, 0.36, 0.2, 0.2], [-0.16, 0.4, 0.23, 0.22], [0.15, 0.41, 0.24, 0.23], [0.4, 0.34, 0.21, 0.2], [0.6, 0.21, 0.155, 0.15], [0.64, 0.19, 0.14, 0.14]], cols: [-0.24, -0.1, 0.04, 0.2, 0.36, 0.5, 0.64], rows: [0, 0.14, 0.27, 0.4, 0.56, 1], key: { o: 'rusty', k: 'tar', h: 'hull', p: 'plate', b: 'belly' }, paint: 'okohko khoohk ohkpoh kohoko bbbbbb', port: 'hokoko ohhkoh kohhko hokoho bbbbbb', cap: 'tar' }],
      // the spiked ram
      ['lathe', { m: 'rusty', prof: [[0.6, 0.2, 'tar'], [0.62, 0.215, 'tar'], [0.66, 0.2], [0.985, 0.004], [0.99, 0]], sq: [0.85, 1] }], ['lathe', { m: 'rusty', sym: 1, each: [[0.7, 0.13, 0.08, 0, -50, 45], [0.82, 0.075, 0.05, 0, -50, 45], [0.72, 0.0, 0.16, 0, -70, 0], [0.84, 0.0, 0.085, 0, -70, 0]], prof: [[-0.02, 0.026], [0.09, 0]], seg: 7 }], ['plate', { m: 'tar', sym: 1, at: [0.72, 0.115, 0.075], rot: [28, -12, -26], y: [0.0, 0.03], b: 0.005, shape: { gear: [7, 0.05, 0.036] } }],
      // side armour nailed on in slabs
      ['plate', { m: 'rusty', sym: 1, y: [-0.05, 0.07], b: 0.014, shape: [[-0.27, 0.34], [-0.1, 0.34], [-0.1, 0.505], [-0.27, 0.505]], rivets: [0.07, 0.01, 'spike'] }], ['plate', { m: 'plate', sym: 1, y: [-0.05, 0.062], b: 0.014, shape: [[-0.09, 0.34], [0.02, 0.34], [0.03, 0.47], [-0.09, 0.49]], rivets: [0.09, 0.01, 'spike'] }], ['plate', { m: 'hull', sym: 1, y: [-0.05, 0.075], b: 0.014, shape: [[0.04, 0.34], [0.22, 0.34], [0.2, 0.46], [0.05, 0.47]], rivets: [0.08, 0.01, 'spike'] }], ['plate', { m: 'rusty', sym: 1, y: [-0.04, 0.06], b: 0.014, shape: [[0.24, 0.3], [0.44, 0.22], [0.5, 0.29], [0.36, 0.42], [0.24, 0.44]], rivets: [0.09, 0.01, 'spike'] }],
      // gun pit to port with a twin cannon
      ['lathe', { m: 'tar', axis: 'y', at: [0.12, 0.0, -0.19], prof: [[0.1, 0.205, 'hull'], [0.24, 0.2, 'hull'], [0.25, 0.165], [0.285, 0.158], [0.29, 0.13, 'hole'], [0.2, 0.12, 'hole'], [0.2, 0]] }], ['studs', { m: 'bone', r: 0.022, pts: steps(0, 7, 7).map(i => [0.12 + 0.18 * cos(i * TAU / 8), 0.245, -0.19 + 0.18 * sin(i * TAU / 8)]) }], ['lathe', { m: 'tar', axis: 'y', at: [0.12, 0.2, -0.19], prof: [[0, 0.085], [0.08, 0.08], [0.11, 0.05], [0.115, 0]] }], ['lathe', { m: 'tar', sym: 1, at: [0.12, 0.285, -0.19], prof: [[-0.08, 0], [-0.08, 0.05], [0.1, 0.05], [0.11, 0.036]] }],
      ['gun', { kind: 'twin', at: [0.1, 0.3, -0.19], r: 0.062, len: 0.12, bar: 0.17, gap: 0.036 }], ['tube', { m: 'rusty', r: 0.017, pts: [[0.04, 0.27, -0.28], [0.1, 0.33, -0.27], [0.16, 0.27, -0.28]] }],
      // bones lashed to the deck, portholes, warning lamps
      ['lathe', { m: 'bone', at: [-0.2, 0.245, -0.03], rot: [0, 4, 0], prof: [[-0.18, 0], [-0.175, 0.034], [-0.14, 0.034], [-0.13, 0.019], [0.09, 0.019], [0.1, 0.034], [0.135, 0.034], [0.14, 0]] }], ['lathe', { m: 'bone', axis: 'z', each: [[0.0, 0.25, 0.115], [0.08, 0.25, 0.115], [0.16, 0.245, 0.115], [0.24, 0.235, 0.115]], prof: [[-0.05, 0], [-0.048, 0.026], [-0.025, 0.026], [-0.02, 0.015], [0.03, 0.013], [0.055, 0]] }],
      ['lathe', { axis: 'y', on: 1, each: [[0.04, 0.33, 0], [0.24, 0.33, 0], [0.4, 0.32, 0]], prof: [[-0.02, 0.058, 'rusty'], [0.03, 0.052, 'rusty'], [0.03, 0.032, 'hole'], [0.0, 0]] }], ['lathe', { m: 'lampr', axis: 'y', on: [0.44, -0.12, 0], prof: [[-0.01, 0.035, 'tar'], [0.02, 0.03, 'tar'], [0.02, 0.022], [0.04, 0.012], [0.042, 0]] }],
      // four stovepipe engines
      ['lathe', { m: 'tar', sym: 1, each: [[0, 0.02, 0.11], [0.03, 0.0, 0.3]], prof: [[-0.42, 0.08], [-0.41, 0.09, 'rusty'], [-0.345, 0.09, 'rusty'], [-0.34, 0.08], [-0.2, 0.085], [-0.15, 0]] }], ['engine', { at: [-0.55, 0.02, 0.11], sym: 1, r: 0.08, len: 0.13, shell: 'tar', flute: 8, waist: 0.85 }], ['engine', { at: [-0.52, 0.0, 0.3], sym: 1, r: 0.085, len: 0.13, shell: 'tar', flute: 8, waist: 0.85 }],
    ] },
    pirate_carrier: { name: 'Pirate Carrier', family: 'pirate', aspect: 317 / 384, ...SCRAP, parts: [
      // a galleon of scrap: broad stern, belly full of bones, high bow
      ['hull', { m: 'hull', prof: [[0, 1], [0.93, 1], [1, 0.6], [0.98, 0.1], [0.72, -0.65], [0, -1]], lin: 1, rivet: 1, secs: [[-0.52, 0.27, 0.14, 0.17], [-0.42, 0.34, 0.15, 0.2], [-0.05, 0.385, 0.13, 0.21], [0.36, 0.36, 0.14, 0.2], [0.62, 0.26, 0.17, 0.18], [0.8, 0.13, 0.19, 0.15], [0.89, 0.035, 0.2, 0.1]], cols: [-0.52, -0.38, -0.22, -0.06, 0.1, 0.26, 0.42, 0.58, 0.74, 0.89], key: { h: 'hull', k: 'tar', w: 'chalk', c: 'crimson', p: 'plate', b: 'belly' }, paint: 'hhhhhhhhh cwkwkhwkw kwkwkhkwk bbbbbbbbb bbbbbbbbb' }],
      ['tube', { m: 'plank', sym: 1, r: 0.026, pts: [[-0.5, 0.17, 0.29], [-0.05, 0.155, 0.385], [0.36, 0.165, 0.36], [0.7, 0.205, 0.21], [0.9, 0.225, 0.02]] }],
      ['lathe', { m: 'plank', at: [0, 0.2, 0], rot: [0, 0, 6], sq: [0.8, 1], prof: [[0.78, 0.05], [0.99, 0.036, 'steel'], [1.0, 0]], seg: 8 }],
      // the hold, and the bones in it
      ['plate', { m: 'plank', y: [0.08, 0.165], b: 0.012, shape: [[0.0, -0.25], [0.4, -0.23], [0.48, -0.15], [0.48, 0.15], [0.4, 0.23], [0.0, 0.25]], frame: [0.035, 'plank', 'hole'] }], ['lathe', { m: 'bone', each: [[0.12, 0.17, -0.12, 0, 30, 0], [0.22, 0.175, -0.02, 0, -50, 6], [0.33, 0.17, 0.09, 0, 15, 0], [0.13, 0.175, 0.11, 0, 80, -4], [0.34, 0.18, -0.1, 0, 110, 5], [0.2, 0.195, 0.06, 0, -10, 8], [0.4, 0.17, 0.0, 0, 70, 0]], prof: [[-0.085, 0], [-0.082, 0.024], [-0.06, 0.024], [-0.052, 0.013], [0.052, 0.013], [0.06, 0.024], [0.082, 0.024], [0.085, 0]], seg: 6 }], ['lathe', { m: 'bone', axis: 'y', each: [[0.07, 0.17, 0.0], [0.29, 0.18, 0.03]], sq: [1.1, 0.9], prof: [[-0.02, 0.045], [0.02, 0.05], [0.045, 0.035], [0.055, 0]] }],
      // foredeck stripes and the skull at the prow
      ['plate', { m: 'plank', y: [0.12, 0.185], b: 0.012, shape: [[0.5, -0.24], [0.62, -0.21], [0.78, -0.1], [0.82, 0], [0.78, 0.1], [0.62, 0.21], [0.5, 0.24]] }], ['plate', { m: 'chalk', sym: 1, each: [[0.545, 0, 0.12, 0, 16, 0], [0.625, 0, 0.1, 0, 16, 0]], y: [0.17, 0.194], b: 0.004, shape: box(-0.022, 0.022, -0.08, 0.08) }],
      ['lathe', { m: 'bone', axis: 'y', at: [0.72, 0.175, 0], sq: [1, 0.95], prof: [[0, 0.062], [0.03, 0.068], [0.06, 0.05], [0.075, 0]] }], ['plate', { m: 'bone', at: [0.795, 0, 0], y: [0.17, 0.215], b: 0.01, shape: box(-0.03, 0.035, -0.034, 0.034) }], ['lathe', { m: 'hole', sym: 1, axis: 'y', at: [0.748, 0.215, 0.026], prof: [[0, 0.02], [0.018, 0.019], [0.02, 0]] }],
      // stern castle, two storeys, with rails
      ['plate', { m: 'tar', y: [0.1, 0.26], b: 0.016, slope: 0.014, shape: [[-0.5, -0.24], [-0.14, -0.29], [-0.06, -0.26], [-0.06, 0.26], [-0.14, 0.29], [-0.5, 0.24]] }], ['plate', { m: 'plank', y: [0.24, 0.36], b: 0.014, slope: 0.012, shape: [[-0.44, -0.16], [-0.16, -0.18], [-0.16, 0.18], [-0.44, 0.16]] }], ['plate', { m: 'tar', y: [0.35, 0.385], b: 0.01, shape: [[-0.46, -0.18], [-0.14, -0.2], [-0.14, 0.2], [-0.46, 0.18]] }], ['plate', { m: 'crimson', sym: 1, y: [0.24, 0.275], b: 0.005, shape: box(-0.42, -0.2, 0.195, 0.22) }], ['plate', { m: 'lampr', at: [-0.063, 0.2, 0], repeat: [2, 0, 0, 0.1], y: [0, 0.03], b: 0.005, shape: box(-0.012, 0.012, -0.075, -0.035) }],
      // masts with black flags
      ['tube', { m: 'plank', each: [[-0.36, 0, -0.08], [-0.24, 0, 0.1]], r: [0.018, 0.012], pts: [[0, 0.36, 0], [0, 0.62, 0]] }], ['plate', { m: 'tar', each: [[-0.36, 0.6, -0.08, 0, 12, 0], [-0.24, 0.6, 0.1, 0, -10, 0]], y: [-0.012, 0.012], b: 0.005, shape: [[0.01, -0.08], [-0.05, -0.07], [-0.12, -0.085], [-0.2, -0.07], [-0.2, 0.07], [-0.12, 0.06], [-0.05, 0.075], [0.01, 0.065]] }], ['lathe', { m: 'bone', axis: 'y', each: [[-0.455, 0.61, -0.1], [-0.335, 0.61, 0.09]], prof: [[0, 0.042], [0.012, 0.038], [0.018, 0]] }], ['lathe', { m: 'hole', axis: 'y', each: [[-0.462, 0.626, -0.118], [-0.458, 0.626, -0.085], [-0.34, 0.626, 0.074], [-0.336, 0.626, 0.107]], prof: [[0, 0.012], [0.006, 0.01], [0.007, 0]], seg: 6 }],
      // cranes in black and yellow with their hooks
      ['tube', { m: 'yellow', each: [[-0.05, 0.25, -0.2, 0, 32, 0], [0.47, 0.15, 0.2, 0, -18, 0]], r: 0.022, pts: [[0, 0, 0], [0.36, 0.13, 0]] }], ...[[-0.05, 0.25, -0.2, 0, 32, 0], [0.47, 0.15, 0.2, 0, -18, 0]].map(([x, y, z, , a]) => ['lathe', { m: 'spike', each: [0.2, 0.4, 0.6, 0.8].map(t => [x + 0.36 * t * cos(a * RAD), y + 0.13 * t, z - 0.36 * t * sin(a * RAD), 0, a, 20]), prof: [[-0.018, 0], [-0.018, 0.026], [0.018, 0.026], [0.018, 0]], seg: 7 }]), ['lathe', { m: 'steel', axis: 'y', each: [[-0.05, 0.19, -0.2], [0.47, 0.11, 0.2]], prof: [[0, 0.05], [0.07, 0.042], [0.09, 0.02], [0.095, 0]] }], ['tube', { m: 'steel', each: [[0.262, 0.36, -0.392], [0.818, 0.26, 0.31]], r: 0.009, pts: [[0, 0.03, 0], [0, -0.1, 0], [0.02, -0.15, 0.015], [0.045, -0.12, 0.03]] }],
      // broadside cannon and the fan of rusty barrels aft
      ...[-0.02, 0.15, 0.32].map(x => ['lathe', { m: 'steel', sym: 1, at: [x, 0.02, 0.37], rot: [0, -74, 0], prof: [[-0.06, 0], [-0.06, 0.036], [0.05, 0.03], [0.06, 0.04], [0.09, 0.04], [0.092, 0.024, 'hole'], [0.05, 0]] }]), ['gun', { kind: 'turret', sym: 1, each: [[0.54, 0.24, 0.29], [0.14, 0.2, 0.39]], len: 0.1, tip: 'bone' }],
      ['lathe', { m: 'steel', sym: 1, each: [[-0.47, 0.1, 0.1], [-0.46, 0.05, 0.27]], prof: [[-0.13, 0.07, 'tar'], [-0.125, 0.09, 'tar'], [-0.07, 0.082], [0.0, 0.086], [0.06, 0]] }], ['engine', { at: [-0.65, 0.1, 0.1], sym: 1, r: 0.085, len: 0.08 }], ['engine', { at: [-0.64, 0.05, 0.27], sym: 1, r: 0.08, len: 0.08 }], ['engine', { at: [-0.6, -0.02, 0], r: 0.075, len: 0.1 }],
    ] },
  };

  // ── the player's drones: three classes in three tiers ───────────────────
  // The class is the outline: attack a slim dart with wings swept forward, tank a broad block behind a bow shield,
  // repair an open frame with tool arms. The tier is the livery, as in DRONES.tierCol, and the amount of it.
  // mounts: the sockets for up to three modules (FITTINGS), drawn empty unless something is fitted.
  const TIER = [
    { name: 'Basic', aspect: 142 / 178, jet: { idle: [0xe4fbff, 0x2a8cff], hot: [0xf0fbff, 0x3a9aff] }, mats: { hull: [0x5b93cc, 'paint', 0.34, 0.8, 0.05], hull2: [0x3f6a9a, 'paint', 0.34, 0.8, 0.08], plate: [0x86aed2, 'paint', 0.36, 0.8, 0.05], trim: [0x8d98ac, 'metal', 0.5, 0.6, 0.05], glow: [0xbfe4ff, 'glow', 0.4, 0] } },
    { name: 'Reinforced', aspect: 173 / 200, jet: { idle: [0xe2fff8, 0x00c8b4], hot: [0xeafff8, 0x14e8c8] }, mats: { hull: [0x2fb8a6, 'paint', 0.4, 0.5, 0.06], hull2: [0x1d7f7c, 'paint', 0.4, 0.5, 0.08], plate: [0xf0e3bc, 'paint', 0.36, 0.4, 0.04], glow: [0x3cffe2, 'glow', 0.4, 0] } },
    { name: 'Armored', aspect: 190 / 200, jet: { idle: [0xf4e4ff, 0x9a48ff], hot: [0xfaeeff, 0xb464ff] }, mats: { hull: [0x5d4894, 'paint', 0.6, 0.25, 0.07], hull2: [0x382f58, 'paint', 0.6, 0.25, 0.08], plate: [0x8a72c4, 'paint', 0.62, 0.2, 0.05], trim: [0xf0b850, 'metal', 0.7, 0.2, 0.04], glow: [0xc98aff, 'glow', 0.4, 0] } },
  ];
  const DRONE = {
    attack: { name: 'Attack', mounts: [[0.14, 0.205, 0], [0.06, 0.05, 0.42], [0.06, 0.05, -0.42]], parts: t => [
      ['hull', { m: 'hull', round: 2.5, secs: [[-0.64, 0.11, 0.1, 0.1], [-0.5, 0.18, 0.16, 0.16], [-0.12, 0.215, 0.19, 0.2], [0.36, 0.2, 0.17, 0.18], [0.7, 0.14, 0.115, 0.12], [0.92, 0.05, 0.045, 0.05]], cols: [-0.64, -0.36, -0.02, 0.38, 0.66, 0.92], rows: [0, 0.27, 0.6, 1], key: { h: 'hull', d: 'hull2', p: 'plate' }, paint: ['hhhhh hhhhd ddddd', 'hphph hhhhh ddddd', 'hphpp hhhhp ddddd'][t],
        bands: t ? [{ m: 'trim', x: [0.63, 0.68], q: [0, 1], h: 0.014 }, ...(t > 1 ? [{ m: 'glow', x: [0.3, 0.62], q: [0.27, 0.36], h: 0.012 }, { m: 'trim', x: [-0.4, -0.35], q: [0, 1], h: 0.014 }] : [])] : [] }],
      ['lathe', { m: 'trim', at: [0.9, 0, 0], prof: [[-0.03, 0.075], [0.03, 0.07], [0.03, 0.05, 'lamp'], [0.07, 0.03, 'lamp'], [0.08, 0, 'lamp']] }],
      ['plate', { m: 'lamp', sym: 1, on: [0.62, 0.3, 0], y: [-0.01, 0.022], b: 0.006, shape: box(-0.055, 0.055, -0.024, 0.024) }],
      ['plate', { m: t ? 'plate' : 'hull2', y: [0.12, 0.235], b: 0.02, slope: 0.02, shape: box(-0.44, -0.12, -0.105, 0.105), ...(t && { rivets: [0.1, 0.014, 'trim'] }) }],
      ['plate', { m: t ? 'hull' : 'plate', sym: 1, y: [-0.04, 0.05], b: 0.016, taper: [0.2, 0.75, 0.6], ...(t && { frame: [0.04, 'trim', 'hull'] }), shape: [[-0.5, 0.12], [-0.06, 0.12], [0.2, 0.42], [0.52, 0.7], [0.5, 0.78], [0.3, 0.78], [-0.12, 0.5]] }],   // wings, swept forward
      ...(t > 1 ? [['plate', { m: 'glow', sym: 1, y: [0.0, 0.056], b: 0.006, taper: [0.2, 0.75, 0.65], shape: [[-0.12, 0.44], [0.31, 0.73], [0.36, 0.71], [-0.08, 0.39]] }], ['plate', { m: 'plate', sym: 1, y: [-0.03, 0.045], b: 0.012, taper: [0.2, 0.6, 0.6], frame: [0.03, 'trim', 'hull2'], shape: [[-0.62, 0.1], [-0.4, 0.12], [-0.58, 0.5], [-0.76, 0.56], [-0.78, 0.48]] }]] : []),
      ['engine', { at: [-0.8, 0, 0], r: [0.12, 0.13, 0.15][t], len: 0.16, lip: 'glow' }],
      ...(t ? [['lathe', { m: t > 1 ? 'hull2' : 'plate', sym: 1, at: [0, 0, 0.23], prof: [[-0.5, 0.075, 'dark'], [-0.48, 0.095], [-0.2, 0.095, 'trim'], [-0.14, 0.09, 'trim'], [0, 0.03], [0.01, 0]] }], ['engine', { at: [-0.62, 0, 0.23], sym: 1, r: 0.085, len: 0.12, lip: 'glow' }]] : []),
    ] },
    tank: { name: 'Tank', mounts: [[-0.02, 0.315, 0], [0.14, 0.17, 0.5], [0.14, 0.17, -0.5]], parts: t => [
      ['hull', { m: 'hull', round: 3.6, secs: [[-0.64, 0.3, 0.15, 0.17], [-0.52, 0.42, 0.22, 0.22], [0, 0.46, 0.25, 0.24], [0.36, 0.42, 0.21, 0.22], [0.5, 0.34, 0.16, 0.18]], cols: [-0.64, -0.36, 0.0, 0.3, 0.5], rows: [0, 0.22, 0.42, 0.62, 1], key: { h: 'hull', d: 'hull2', p: 'plate' }, paint: ['hhhh hhhh dddd dddd', 'phhp hhhh dddd dddd', 'phph hhhh dddd dddd'][t], rivet: 1 }],
      ['plate', { m: t ? 'plate' : 'hull2', y: [0.2, 0.3], b: 0.022, slope: 0.03, shape: { gear: [6, 0.23, 0.2] }, at: [-0.02, 0, 0] }],
      ['plate', { m: t ? 'hull' : 'plate', y: [-0.2, 0.2], b: 0.02, slope: 0.012, ...(t && { frame: [0.03, 'trim', 'hull'] }), shape: [[0.16, 0.74], [0.42, 0.79], [0.6, 0.6], [0.78, 0.3], [0.82, 0], [0.78, -0.3], [0.6, -0.6], [0.42, -0.79], [0.16, -0.74], [0.4, -0.5], [0.53, -0.22], [0.55, 0], [0.53, 0.22], [0.4, 0.5]] }],   // bow shield
      ...(t > 1 ? [['plate', { m: 'glow', y: [0.1, 0.216], b: 0.008, shape: [[0.51, 0.58], [0.69, 0.27], [0.72, 0], [0.69, -0.27], [0.51, -0.58], [0.46, -0.56], [0.63, -0.25], [0.66, 0], [0.63, 0.25], [0.46, 0.56]] }]] : []),
      ['plate', { m: 'lamp', sym: 1, at: [0.79, 0.05, 0.19], rot: [0, -8, 0], y: [-0.03, 0.03], b: 0.008, shape: box(-0.02, 0.025, -0.06, 0.06) }],
      ['plate', { m: 'hull2', sym: 1, y: [-0.17, 0.15], b: 0.03, slope: 0.02, ...(t === 1 && { rivets: [0.14, 0.018, 'trim'] }), shape: [[-0.6, 0.38], [0.3, 0.38], [0.3, 0.6], [0.2, 0.68], [-0.5, 0.68], [-0.6, 0.6]] }],   // side armour
      ...(t > 1 ? [['plate', { m: 'plate', sym: 1, y: [0.02, 0.22], b: 0.022, slope: 0.02, frame: [0.035, 'trim', 'plate'], shape: [[-0.66, 0.46], [-0.16, 0.46], [-0.16, 0.86], [-0.3, 0.92], [-0.6, 0.86]] }], ['tube', { m: 'glow', sym: 1, r: 0.022, pts: [[-0.5, 0.215, 0.2], [-0.34, 0.24, 0.2]] }]] : t ? [['plate', { m: 'plate', sym: 1, y: [0.0, 0.19], b: 0.02, slope: 0.02, shape: [[-0.56, 0.5], [-0.14, 0.5], [-0.14, 0.76], [-0.24, 0.8], [-0.5, 0.78]], rivets: [0.14, 0.016, 'trim'] }]] : []),
      ['engine', { at: [-0.78, 0, 0.17], sym: 1, r: [0.115, 0.135, 0.14][t], len: 0.16, lip: 'glow' }],
      ...(t > 1 ? [['engine', { at: [-0.72, 0, 0.5], sym: 1, r: 0.11, len: 0.13, lip: 'glow' }]] : []),
    ] },
    repair: { name: 'Repair', mounts: [[0.24, 0.185, 0], [-0.04, 0.076, 0.52], [-0.04, 0.076, -0.52]], parts: t => [
      ['hull', { m: 'hull', round: 2.3, secs: [[-0.42, 0.1, 0.12, 0.12], [-0.3, 0.2, 0.19, 0.18], [0.05, 0.225, 0.2, 0.2], [0.34, 0.18, 0.15, 0.16], [0.46, 0.09, 0.08, 0.09]], cols: [-0.42, -0.2, 0.12, 0.46], rows: [0, 0.3, 0.6, 1], key: { h: 'hull', d: 'hull2', p: 'plate' }, paint: ['hhh hhh ddd', 'hhp phh ddd', 'hhp phh ddd'][t] }],
      ['plate', { m: 'white', y: [0.15, 0.225], at: [-0.1, 0, 0], b: 0.012, shape: [[-0.17, -0.06], [-0.06, -0.06], [-0.06, -0.17], [0.06, -0.17], [0.06, -0.06], [0.17, -0.06], [0.17, 0.06], [0.06, 0.06], [0.06, 0.17], [-0.06, 0.17], [-0.06, 0.06], [-0.17, 0.06]] }],   // the white cross
      ['lathe', { m: 'lamp', at: [0.45, 0.0, 0], prof: [[0, 0.08, 'trim'], [0.02, 0.075, 'trim'], [0.02, 0.055], [0.05, 0.03], [0.055, 0]] }],
      // the open frame: two rails and three struts
      ['tube', { m: t ? 'trim' : 'hull2', sym: 1, r: [0.042, 0.048, 0.052][t], pts: [[-0.6, 0, 0.52], [0.34, 0, 0.52]] }], ['tube', { m: t ? 'trim' : 'hull2', sym: 1, r: 0.036, pts: [[-0.22, 0, 0.12], [-0.3, 0, 0.5]] }], ['tube', { m: t ? 'trim' : 'hull2', sym: 1, r: 0.036, pts: [[0.16, 0, 0.12], [0.2, 0, 0.5]] }],
      ...(t ? [['plate', { m: 'plate', sym: 1, y: [-0.07, 0.075], b: 0.016, shape: box(-0.2, 0.14, 0.45, 0.61), rivets: [0.12, 0.014, 'trim'] }]] : []),
      ...(t > 1 ? [['tube', { m: 'glow', closed: 1, r: 0.024, circle: [[-0.04, 0.1, 0], 0.34] }], ['plate', { m: 'plate', sym: 1, y: [-0.03, 0.05], b: 0.012, frame: [0.03, 'trim', 'hull2'], shape: [[-0.56, 0.56], [-0.3, 0.56], [-0.42, 0.82], [-0.66, 0.88]] }]] : []),
      // tool arms with open claws
      ['lathe', { m: 'steel', sym: 1, axis: 'y', at: [0.36, 0, 0.52], prof: [[-0.075, 0], [-0.075, 0.07], [0.075, 0.07], [0.08, 0]] }], ['tube', { m: 'plate', sym: 1, r: [0.046, 0.036], pts: [[0.36, 0.02, 0.52], [0.58, 0.05, 0.68], [0.74, 0.03, 0.54]] }],
      ['plate', { m: 'trim', sym: 1, y: [-0.03, 0.05], b: 0.01, shape: [[0.7, 0.5], [0.78, 0.6], [0.94, 0.58], [0.96, 0.52], [0.85, 0.53], [0.8, 0.49], [0.83, 0.42], [0.93, 0.36], [0.9, 0.3], [0.76, 0.37]] }], ['lathe', { m: 'green', sym: 1, axis: 'y', at: [0.755, 0.05, 0.5], prof: [[-0.02, 0.045], [0.02, 0.04], [0.03, 0]] }],
      ['lathe', { m: 'hull', sym: 1, at: [0, 0, 0.52], prof: [[-0.62, 0.08, 'dark'], [-0.6, 0.11], [-0.4, 0.115, 'trim'], [-0.36, 0.1], [-0.28, 0.05], [-0.27, 0]] }], ['engine', { at: [-0.74, 0, 0.52], sym: 1, r: [0.095, 0.1, 0.115][t], len: 0.13, lip: 'glow' }],
      ...(t > 1 ? [['engine', { at: [-0.56, 0, 0], r: 0.11, len: 0.14, lip: 'glow' }]] : []),
    ] },
  };
  for (const c in DRONE) TIER.forEach((q, t) => { SHIPS['drone_' + c + '_t' + t] = { name: q.name + ' ' + DRONE[c].name.toLowerCase() + ' drone', family: 'drone', aspect: q.aspect, jet: q.jet, mats: q.mats, cls: c, tier: t, mounts: DRONE[c].mounts, parts: DRONE[c].parts(t) }; });

  // ── what can be fitted: a small mesh of its own, placed on a mount ──────
  // muz: where shots leave; tip: where a beam leaves; kick: the part that jumps back. Written round the mount, x forward.
  const FITTINGS = {
    laser: { muz: [[0.5, 0.1, 0]], parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.085], [0.04, 0.08], [0.05, 0.05], [0.06, 0]] }], ['plate', { m: 'steel', y: [0.04, 0.15], b: 0.016, slope: 0.014, shape: box(-0.13, 0.12, -0.065, 0.065) }], ['lathe', { m: 'steel', at: [0, 0.1, 0], kick: 1, prof: [[0.1, 0.045, 'trim'], [0.16, 0.042, 'trim'], [0.17, 0.027], [0.38, 0.024, 'cyan'], [0.47, 0.024, 'cyan'], [0.49, 0.012, 'cyan'], [0.5, 0]] }]] },
    cannon: { muz: [[0.42, 0.11, 0]], parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.105], [0.05, 0.1], [0.06, 0]] }], ['lathe', { m: 'dark', kick: 1, at: [0, 0.11, 0], prof: [[-0.15, 0], [-0.15, 0.06], [-0.12, 0.09], [0.06, 0.09, 'trim'], [0.1, 0.08, 'trim'], [0.11, 0.06], [0.28, 0.06, 'steel'], [0.29, 0.085, 'steel'], [0.4, 0.085, 'steel'], [0.41, 0.055, 'hole'], [0.36, 0.05, 'hole'], [0.36, 0]] }]] },
    missile: { muz: [[0.24, 0.14, 0.055], [0.24, 0.14, -0.055]], parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.085], [0.04, 0.08], [0.05, 0]] }], ['plate', { m: 'white', y: [0.03, 0.22], b: 0.018, shape: box(-0.17, 0.2, -0.125, 0.125), rivets: [0.12, 0.013, 'steel'] }], ['lathe', { m: 'dark', sym: 1, at: [0.19, 0.125, 0.057], prof: [[0, 0.052], [0.015, 0.05], [0.015, 0.036, 'red'], [0.06, 0.025, 'red'], [0.08, 0, 'red']] }]] },
    // The factions' own guns: the same three, told apart by colour and a few parts. kind: which of the three it fires as.
    krag_scatter_rig: { kind: 'cannon', muz: [[0.38, 0.15, 0], [0.34, 0.09, 0.075], [0.34, 0.09, -0.075]], mats: { rust: [0xa8492f, 'paint', 0.34, 0.95, 0.1], bronze: [0xb27c52, 'metal', 0.45, 0.7, 0.06] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.105], [0.05, 0.1], [0.06, 0]] }], ['plate', { m: 'rust', y: [0.03, 0.2], b: 0.02, slope: 0.02, shape: [[-0.17, -0.09], [0.06, -0.125], [0.12, -0.11], [0.12, 0.11], [0.06, 0.125], [-0.17, 0.09]], rivets: [0.1, 0.012, 'trim'] }], ...[[0, 0.15, 0, 0.26], [0, 0.09, 0.075, 0.22], [0, 0.09, -0.075, 0.22]].map(([x, y, z, l]) => ['lathe', { m: 'dark', kick: 1, at: [x, y, z], prof: [[0.06, 0], [0.06, 0.05], [0.16, 0.046, 'bronze'], [0.2, 0.046, 'bronze'], [0.21, 0.036], [l + 0.05, 0.036, 'steel'], [l + 0.06, 0.062, 'steel'], [l + 0.12, 0.066, 'steel'], [l + 0.12, 0.044, 'hole'], [l + 0.07, 0.036, 'hole'], [l + 0.07, 0]] }])] },
    krag_siege_breaker: { kind: 'cannon', muz: [[0.6, 0.125, 0]], mats: { rust: [0xa8492f, 'paint', 0.34, 0.95, 0.1], bronze: [0xb27c52, 'metal', 0.45, 0.7, 0.06] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.115], [0.05, 0.11], [0.06, 0]] }], ['plate', { m: 'rust', sym: 1, y: [0.03, 0.17], b: 0.016, shape: box(-0.13, 0.11, 0.075, 0.13), rivets: [0.1, 0.012, 'trim'] }], ['lathe', { m: 'dark', kick: 1, at: [0, 0.125, 0], prof: [[-0.22, 0], [-0.22, 0.07], [-0.18, 0.1], [0.08, 0.1, 'bronze'], [0.13, 0.1, 'bronze'], [0.14, 0.066], [0.26, 0.064, 'bronze'], [0.31, 0.064, 'bronze'], [0.32, 0.054], [0.44, 0.052, 'steel'], [0.46, 0.088, 'steel'], [0.58, 0.092, 'steel'], [0.59, 0.058, 'hole'], [0.5, 0.05, 'hole'], [0.5, 0]] }]] },
    vex_lancer: { kind: 'laser', muz: [[0.62, 0.105, 0]], mats: { navy: [0x3f4e68, 'paint', 0.62, 0.35, 0.08], silver: [0xc6cbd6, 'metal', 0.74, 0.2, 0.03] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.085], [0.04, 0.08], [0.05, 0]] }], ['plate', { m: 'navy', y: [0.04, 0.17], b: 0.016, slope: 0.014, shape: [[-0.2, -0.045], [-0.1, -0.08], [0.1, -0.08], [0.16, -0.05], [0.16, 0.05], [0.1, 0.08], [-0.1, 0.08], [-0.2, 0.045]] }], ['plate', { m: 'red', y: [0.16, 0.182], b: 0.006, shape: box(-0.1, 0.03, -0.022, 0.022) }], ['plate', { m: 'silver', sym: 1, kick: 1, y: [0.08, 0.13], b: 0.01, shape: [[0.12, 0.03], [0.5, 0.03], [0.6, 0.042], [0.5, 0.06], [0.12, 0.066]] }], ['lathe', { m: 'cyan', kick: 1, at: [0, 0.105, 0], prof: [[0.12, 0.022], [0.6, 0.016], [0.62, 0]] }]] },
    vex_disruptor: { kind: 'laser', muz: [[0.44, 0.13, 0]], mats: { navy: [0x3f4e68, 'paint', 0.62, 0.35, 0.08], silver: [0xc6cbd6, 'metal', 0.74, 0.2, 0.03], ion: [0xb4a8ff, 'glow', 0.4, 0] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.095], [0.05, 0.09], [0.06, 0]] }], ['plate', { m: 'navy', y: [0.04, 0.2], b: 0.02, slope: 0.02, shape: box(-0.18, 0.04, -0.085, 0.085) }], ['lathe', { m: 'ion', kick: 1, at: [0, 0.13, 0], prof: [[0.02, 0.04], [0.36, 0.034, 'silver'], [0.38, 0.05, 'silver'], [0.4, 0.045, 'ion'], [0.43, 0.03, 'ion'], [0.44, 0]] }], ['lathe', { m: 'silver', kick: 1, each: [[0.09, 0.13, 0], [0.18, 0.13, 0], [0.27, 0.13, 0]], prof: [[-0.02, 0.04], [-0.02, 0.09], [0.02, 0.09], [0.02, 0.04]] }]] },
    nox_tendril: { kind: 'missile', muz: [[0.32, 0.12, 0.085], [0.32, 0.12, -0.085]], mats: { violet: [0x7a4fc0, 'paint', 0.6, 0.2, 0.08], teal: [0x46dcc0, 'pearl', 1, 0.5, 0.04], mint: [0x7dffe6, 'glow', 0.4, 0] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.095], [0.05, 0.09], [0.06, 0]] }], ['dome', { m: 'violet', at: [-0.05, 0.04, 0], r: [0.16, 0.13, 0.11], rim: 'trim' }], ['tube', { m: 'violet', sym: 1, r: [0.07, 0.045], pts: [[-0.08, 0.1, 0.05], [0.04, 0.17, 0.1], [0.17, 0.15, 0.1], [0.26, 0.12, 0.085]] }], ['lathe', { m: 'teal', sym: 1, at: [0, 0.12, 0.085], prof: [[0.22, 0.05], [0.29, 0.068], [0.31, 0.06], [0.31, 0.04, 'mint'], [0.29, 0.03, 'mint'], [0.29, 0]] }]] },
    nox_spore_pod: { kind: 'missile', muz: [[0.24, 0.17, 0]], mats: { violet: [0x7a4fc0, 'paint', 0.6, 0.2, 0.08], teal: [0x46dcc0, 'pearl', 1, 0.5, 0.04], spore: [0x7bffb0, 'glow', 0.4, 0] }, parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.1], [0.05, 0.095], [0.06, 0]] }], ['lathe', { m: 'violet', at: [0, 0.14, 0], rot: [0, 0, 9], prof: [[-0.22, 0], [-0.2, 0.05], [-0.12, 0.12], [0.0, 0.15], [0.1, 0.135, 'teal'], [0.17, 0.1, 'teal'], [0.22, 0.105, 'teal'], [0.22, 0.075, 'spore'], [0.16, 0.06, 'spore'], [0.17, 0]] }], ['lathe', { m: 'spore', axis: 'y', each: [[-0.08, 0.235, 0.05], [0.03, 0.265, -0.02], [-0.06, 0.24, -0.07]], prof: [[-0.02, 0.032], [0.012, 0.026], [0.026, 0]], seg: 6 }]] },
    repair: { tip: [0.48, 0.12, 0], parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.09], [0.06, 0.08], [0.09, 0.05], [0.1, 0]] }], ['tube', { m: 'orange', r: [0.042, 0.034], pts: [[0, 0.08, 0], [0.13, 0.24, 0]] }], ['lathe', { m: 'steel', axis: 'z', at: [0.13, 0.24, 0], prof: [[-0.055, 0], [-0.055, 0.05], [0.055, 0.05], [0.055, 0]] }], ['tube', { m: 'orange', r: [0.034, 0.028], pts: [[0.13, 0.24, 0], [0.34, 0.15, 0]] }], ['plate', { m: 'steel', sym: 1, at: [0.33, 0.14, 0], y: [-0.025, 0.025], b: 0.008, shape: [[0, 0], [0.03, 0.08], [0.13, 0.09], [0.16, 0.045], [0.09, 0.05], [0.06, 0]] }], ['lathe', { m: 'green', at: [0.36, 0.14, 0], prof: [[0, 0.036], [0.05, 0.026], [0.06, 0]] }]] },
    remote: { tip: [0.17, 0.27, 0], parts: [['lathe', { m: 'steel', axis: 'y', prof: [[-0.02, 0.085], [0.04, 0.08], [0.05, 0.034], [0.15, 0.03], [0.16, 0]] }], ['lathe', { m: 'white', at: [0.02, 0.18, 0], rot: [0, 0, 35], prof: [[-0.05, 0], [-0.045, 0.05], [0.0, 0.13], [0.05, 0.175, 'trim'], [0.065, 0.17, 'trim'], [0.05, 0.155, 'steel'], [0.01, 0.1, 'steel'], [-0.015, 0.04, 'steel'], [-0.02, 0]] }], ['lathe', { m: 'steel', at: [0.02, 0.18, 0], rot: [0, 0, 35], prof: [[-0.02, 0.014], [0.09, 0.012, 'cyan'], [0.1, 0.034, 'cyan'], [0.15, 0.034, 'cyan'], [0.165, 0]] }]] },
    utility: { parts: [['plate', { m: 'white', y: [-0.01, 0.12], b: 0.016, slope: 0.012, shape: box(-0.1, 0.1, -0.085, 0.085), frame: [0.022, 'trim', 'dark'] }], ['tube', { m: 'steel', r: 0.013, pts: [[-0.05, 0.1, 0.04], [-0.08, 0.32, 0.04]] }], ['lathe', { m: 'lamp', axis: 'y', at: [0.03, 0.11, -0.01], prof: [[0, 0.035], [0.02, 0.03], [0.03, 0]] }]] },
  };
  // The grapple at the end of a tow line, jaws open in flight and shut on a load.
  for (const [id, side, top] of [['claw', [[0, 0, 0.17], [0.24, 0, 0.52], [0.6, 0, 0.56], [0.9, 0, 0.24]], [[0, 0.15, 0], [0.3, 0.44, 0], [0.64, 0.42, 0], [0.9, 0.14, 0]]], ['claw_open', [[0, 0, 0.17], [0.1, 0, 0.6], [0.4, 0, 0.88], [0.82, 0, 0.8]], [[0, 0.15, 0], [0.12, 0.55, 0], [0.42, 0.72, 0], [0.8, 0.6, 0]]]]) FITTINGS[id] = { grain: 5, parts: [
    ['lathe', { m: 'steel', prof: [[-0.6, 0], [-0.58, 0.1], [-0.46, 0.14, 'trim'], [-0.36, 0.14, 'trim'], [-0.34, 0.2], [-0.02, 0.24], [0.02, 0.2, 'lamp'], [0.1, 0.17, 'lamp'], [0.12, 0]] }], ['tube', { m: 'trim', closed: 1, r: 0.045, pts: [[-0.6, 0, -0.12], [-0.76, 0, 0], [-0.6, 0, 0.12], [-0.48, 0, 0]] }],
    ['tube', { m: 'orange', sym: 1, r: [0.13, 0.07], flat: 0.8, pts: side }], ['tube', { m: 'orange', r: [0.12, 0.06], pts: top }], ['lathe', { m: 'steel', axis: 'y', sym: 1, at: [0.0, 0.0, 0.2], prof: [[-0.14, 0], [-0.14, 0.12], [0.14, 0.12], [0.15, 0.05, 'trim'], [0.18, 0]] }]] };
  for (const id in FITTINGS) Object.assign(FITTINGS[id], { id, family: 'drone', aspect: 1 });
  // Which part shows what is fitted: a module of a drone's loadout or an item from a ship's slots. Weapons by the base of
  // their item, else by its type, or by name for the ones built in.
  function fitting(m) {
    if (!m) return null; if (typeof m === 'string') return m; const item = m.weapon ? m : m.srcItem, w = item && item.weapon; if (!w && m.type !== 'weapon') return FITTINGS[m.type] ? m.type : 'utility';
    const k = w ? FITTINGS[item.base] ? item.base : w.type : /missile|torpedo|rocket/i.test(m.name) ? 'missile' : /cannon|gun|flak/i.test(m.name) ? 'cannon' : 'laser'; return FITTINGS[k] ? k : 'laser';
  }
  for (const id in SHIPS) SHIPS[id].id = id;
  const hasGuns = def => !!def.mounts && !def.cls;                    // a hull the player can fly: a mount for each gun slot
  const model = id => SHIPS[id] || FITTINGS[id];

  // ── building ────────────────────────────────────────────────────────────
  const rnd = seed => () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; };
  const ID = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], O: [0, 0, 0] };
  const lin = (T, v) => add(add(mul(T.X, v[0]), mul(T.Y, v[1])), mul(T.Z, v[2])), put = (T, p) => add(T.O, lin(T, p));
  const join = (A, B) => ({ X: lin(A, B.X), Y: lin(A, B.Y), Z: lin(A, B.Z), O: put(A, B.O) });
  const turn = ([r, y, p]) => { const Rx = { X: [1, 0, 0], Y: [0, cos(r * RAD), sin(r * RAD)], Z: [0, -sin(r * RAD), cos(r * RAD)], O: [0, 0, 0] }, Ry = { X: [cos(y * RAD), 0, -sin(y * RAD)], Y: [0, 1, 0], Z: [sin(y * RAD), 0, cos(y * RAD)], O: [0, 0, 0] }, Rz = { X: [cos(p * RAD), sin(p * RAD), 0], Y: [-sin(p * RAD), cos(p * RAD), 0], Z: [0, 0, 1], O: [0, 0, 0] }; return join(Ry, join(Rz, Rx)); };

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

  function* kit(def, close) {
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
      *hull(o) {                                                     // the one large part: a step for each of its panels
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
          bolts = o.rivet && !(s[1] === 'glow') ? 1 : 0; sheet(steps(0, 1, max(1, ceil(W / (close ? 0.045 : 0.1)))), steps(0, 1, max(1, ceil(pf ? H / 0.12 : (qb - qa) * (close ? 26 : 12)))), f, s, side > 0 || !deck ? (tint[c + ',' + r] = tone(s)) : tint[c + ',' + r], W, H, core, !!o.lin, !!pf, deck); bolts = 0; yield;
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

      studs(o) { for (const p of o.pts) if (p.length > 2) rivet(p, [0, 1, 0], o.r, style(o.m)); else rivet(hull.P(...p, 1), hull.nor(...p, 1), o.r, style(o.m)); },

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
        } else if (o.kind === 'turret') { PART.lathe({ m: 'steel', prof: [[-0.02, 0.03, 'dark'], [0.02, 0.027], [0.05, 0.018], [0.052, 0]], seg: close ? 14 : 7 }); barrel('steel', 0.03, o.len, 0.0115, o.tip || 'silver'); fire([0.03 + o.len, 0, 0]); }
        else if (o.kind === 'lance') { PART.lathe({ m: 'steel', prof: [[0, 0], [0.002, 0.013], [0.07, 0.015, 'trim'], [0.075, 0.021, 'trim'], [0.1, 0.021, 'trim'], [0.103, 0.014], [0.14, 0.015, 'hull2'], [0.145, 0.019, 'hull2'], [0.162, 0.019, 'hull2'], [0.166, 0.013], [0.2, 0.013], [0.202, 0]], seg: close ? 14 : 7 }); PART.tube({ m: 'dark', r: 0.012, pts: [[0.09, 0, 0], [0.06, 0.02, -0.07]] }); back = 1; PART.lathe({ m: 'steel', prof: [[0.18, 0.012], [0.212, 0.013, 'cyan'], [0.236, 0.014, 'cyan'], [0.24, 0]], seg: close ? 12 : 6 }); back = 0; fire([0.24, 0, 0]); }
        else if (o.kind === 'cannon') { back = 0.6; PART.lathe({ m: 'steel', prof: [[0.0, 0], [0.0, 0.05, 'dark'], [0.0, 0.066], [0.03, 0.062], [0.05, 0.052], [0.11, 0.053], [0.112, 0.07, 'dark'], [0.16, 0.07, 'dark'], [0.162, 0.055], [0.23, 0.056], [0.232, 0.076, 'trim'], [0.29, 0.076, 'trim'], [0.292, 0.056], [0.375, 0.056], [0.377, 0.071, 'dark'], [0.42, 0.071, 'dark'], [0.422, 0.056], [0.5, 0.066], [0.585, 0.086], [0.61, 0.09], [0.612, 0.066, 'hole'], [0.45, 0.045, 'hole'], [0.449, 0]] }); for (const x of [0.136, 0.262, 0.4]) for (const a of close ? [-70, -25, 20, 65] : [-40, 25]) rivet([x, 0.074 * cos(a * RAD), 0.074 * sin(a * RAD)], [0, cos(a * RAD), sin(a * RAD)], 0.0085, style('trim')); back = 0; fire([0.62, 0, 0]); }
        else throw Error(def.id + ': no gun ' + o.kind);
      },
    };
    function rivet(p, n, r, s) { const x = norm(cross(n, abs(n[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0])), y = cross(n, x), seg = close ? 8 : 5, ring = (k, h, l) => steps(0, seg - 1, seg - 1).map(j => { const a = j * TAU / seg, e = add(mul(x, cos(a)), mul(y, sin(a))); return V(add(p, add(mul(e, r * k), mul(n, h * r))), add(mul(e, 1 - l), mul(n, l)), s, 1); }), A = ring(1, -0.1, 0.25), t = V(add(p, mul(n, r * 0.62)), n, s, 1), B = close ? ring(0.72, 0.42, 0.6) : A; for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (close) quad(A[j], A[k], B[k], B[j]); tri(B[j], B[k], t); } }

    for (const [type, o] of def.parts) {
      if (o.fine && !close) continue; if (!PART[type]) throw Error(def.id + ': no part ' + type); const rep = o.each ? [o.each.length, 0, 0, 0] : o.repeat || [1, 0, 0, 0];
      for (const side of o.sym ? [1, -1] : [1]) for (let i = 0; i < rep[0]; i++) {
        T = side > 0 ? ID : { ...ID, Z: [0, 0, -1] }; const d = mul(rep.slice(1), i);
        const e = o.each && o.each[i], put = e && e.slice(0, 3), spin = e ? e.length > 3 && e.slice(3) : o.rot;
        back = o.kick || 0; if (o.on) { const [x, q, h] = put || add(o.on, d), n = hull.nor(x, q, 1), X = norm(sub(hull.P(x + 0.01, q, 1), hull.P(x - 0.01, q, 1))); T = join(T, { X, Y: n, Z: cross(X, n), O: add(hull.P(x, q, 1), mul(n, h || 0)) }); }
        else if (put || o.at || o.repeat) T = join(T, { ...ID, O: put || add(o.at || ID.O, d) }); if (spin) T = join(T, turn(spin)); const more = PART[type](o); if (more) yield* more; yield;
      }
    }
    back = 0; for (const [x, y, z, s = 1] of def.mounts || []) { T = { X: [s, 0, 0], Y: [0, s, 0], Z: [0, 0, s], O: [x, y, z] }; PART.lathe({ m: 'dark', axis: 'y', seg: close ? 16 : 10, prof: [[-0.05, 0.1], [0.02, 0.1, 'trim'], [0.034, 0.094, 'trim'], [0.034, 0.07, 'dark'], [0.01, 0.062, 'hole'], [0.01, 0]] }); }   // empty sockets
    return { pos, nrm, col, mat, cell, lit, idx, jets, muz };
  }

  // Split long edges so that baked occlusion has somewhere to live. An edge is split by its length alone, so both sides agree.
  function* refine(m, L) {
    const A = [['pos', 3], ['nrm', 3], ['col', 4], ['mat', 4], ['cell', 4], ['lit', 4]];
    for (let pass = 0; pass < 4; pass++) {
      const mids = new Map(), out = [], P = m.pos, mid = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a, got = mids.get(k); if (got !== undefined) return got; const i = P.length / 3; for (const [n, w] of A) for (let c = 0; c < w; c++) m[n].push((m[n][a * w + c] + m[n][b * w + c]) / 2); mids.set(k, i); return i; }, long = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > L;
      for (let i = 0; i < m.idx.length; i += 3) { if (i % 3072 === 3069) yield; let a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2], x = long(a, b), y = long(b, c), z = long(c, a); const n = x + y + z; if (!n) { out.push(a, b, c); continue; } if (n === 3) { const p = mid(a, b), q = mid(b, c), r = mid(c, a); out.push(a, p, r, p, b, q, r, q, c, p, q, r); continue; }
        while (!(x && !z)) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; } const p = mid(a, b); if (n === 1) out.push(a, p, c, p, b, c); else { const q = mid(b, c); out.push(p, b, q, a, p, q, a, q, c); } }
      if (!mids.size) break; m.idx = out;
    }
  }

  // One ship's mesh, a step at a time: shape, then occlusion from 48 directions (def.rays) by small depth pictures made on the CPU.
  function* make(def, close) {
    const m = yield* kit(def, close); yield; yield* refine(m, (close ? 0.075 : 0.13) * (def.grain || 1)); yield;
    const P = m.pos, N = m.nrm, I = m.idx, n = P.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], q = cross(u, v); if (q[0] * (N[a] + N[b] + N[c]) + q[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + q[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } yield;
    for (let i = 0; i < n; i++) { const l = hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let a = 0; a < 3; a++) { N[i * 3 + a] /= l; lo[a] = min(lo[a], P[i * 3 + a]); hi[a] = max(hi[a], P[i * 3 + a]); } }
    const mid = mul(add(lo, hi), 0.5); let R = 0; for (let i = 0; i < n; i++) R = max(R, hypot(P[i * 3] - mid[0], P[i * 3 + 1] - mid[1], P[i * 3 + 2] - mid[2]));
    const D = def.rays || 48, S = close ? 160 : 112, Z = new Float32Array(S * S), sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n), sum = new Float32Array(n), wt = new Float32Array(n), kr = (S / 2 - 2) / R, bias = 2.4 / kr, golden = PI * (3 - sqrt(5)); yield;
    for (let d = 0; d < D; d++) {
      const y = 1 - 2 * (d + 0.5) / D, r = sqrt(1 - y * y), dir = [r * cos(d * golden), y, r * sin(d * golden)], u = norm(cross(abs(y) > 0.9 ? [1, 0, 0] : [0, 1, 0], dir)), v = cross(dir, u); Z.fill(-9);
      for (let i = 0; i < n; i++) { const a = P[i * 3] - mid[0], b = P[i * 3 + 1] - mid[1], c = P[i * 3 + 2] - mid[2]; sx[i] = (a * u[0] + b * u[1] + c * u[2]) * kr + S / 2; sy[i] = (a * v[0] + b * v[1] + c * v[2]) * kr + S / 2; sz[i] = a * dir[0] + b * dir[1] + c * dir[2]; }
      for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2], x0 = sx[a], y0 = sy[a], x1 = sx[b] - x0, y1 = sy[b] - y0, x2 = sx[c] - x0, y2 = sy[c] - y0, det = x1 * y2 - x2 * y1; if (det < 1e-4 && det > -1e-4) continue; const xa = ceil(min(0, x1, x2) + x0 - 0.5), xb = floor(max(0, x1, x2) + x0 - 0.5), ya = ceil(min(0, y1, y2) + y0 - 0.5), yb = floor(max(0, y1, y2) + y0 - 0.5), z0 = sz[a], z1 = sz[b] - z0, z2 = sz[c] - z0;
        for (let q = ya; q <= yb; q++) for (let p = xa; p <= xb; p++) { const X = p + 0.5 - x0, Y = q + 0.5 - y0, s = (X * y2 - x2 * Y) / det, t = (x1 * Y - X * y1) / det; if (s < 0 || t < 0 || s + t > 1) continue; const z = z0 + s * z1 + t * z2, k = q * S + p; if (z > Z[k]) Z[k] = z; } }
      for (let i = 0; i < n; i++) { const c = N[i * 3] * dir[0] + N[i * 3 + 1] * dir[1] + N[i * 3 + 2] * dir[2]; if (c < 0.02) continue; const k = floor(sy[i] + (N[i * 3] * v[0] + N[i * 3 + 1] * v[1] + N[i * 3 + 2] * v[2]) * 1.2) * S + floor(sx[i] + (N[i * 3] * u[0] + N[i * 3 + 1] * u[1] + N[i * 3 + 2] * u[2]) * 1.2); wt[i] += c; if (sz[i] + bias > Z[k]) sum[i] += c; }
      yield;
    }
    yield;   // light that flames and muzzles throw on the hull, and the places where damage shows
    const rand = rnd(def.id.length * 131 + def.parts.length), glow = (list, i, r, dx) => { let s = 0; for (const q of list) { const p = q.p || q, d = [p[0] + dx - P[i * 3], p[1] + 0.02 - P[i * 3 + 1], p[2] - P[i * 3 + 2]], l = hypot(...d) || 1, c = (d[0] * N[i * 3] + d[1] * N[i * 3 + 1] + d[2] * N[i * 3 + 2]) / l; s += max(0, c * 0.8 + 0.2) / (1 + l * l / (r * r)); } return min(1, s); }, hurt = [];
    for (let i = 0; i < n; i++) { m.col[i * 4 + 3] = pow(wt[i] ? sum[i] / wt[i] : 1, 1.5); m.lit[i * 4] = glow(m.jets, i, 0.09, -0.07); m.lit[i * 4 + 1] = glow(m.muz, i, 0.08, 0.03); }
    if (hasGuns(def)) def.mounts.forEach(([x, y, z, s], k) => { const at = [[x + 0.42 * s, y + 0.12 * s, z]]; for (let i = 0; i < n; i++) { const q = glow(at, i, 0.08, 0.03); if (q > m.lit[i * 4 + 1]) { m.lit[i * 4 + 1] = q; m.lit[i * 4 + 2] = (k + 5) / 255; } } });
    for (let k = 0; k < 4000 && hurt.length < 5; k++) { const i = floor(rand() * n), kind = round(m.mat[i * 4 + 1] * 15); if (N[i * 3 + 1] < 0.6 || m.col[i * 4 + 3] < 0.7 || ![0, 6, 9].includes(kind) || hurt.some(h => hypot(h[0] - P[i * 3], h[2] - P[i * 3 + 2]) < 0.24)) continue; hurt.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); } while (hurt.length < 5) hurt.push([9, 9, 9]);
    // shield: the hull's outline seen from above, grown and domed
    const M = 64, far = []; for (let k = 0; k < M; k++) { if (k % 8 === 0) yield; const c = cos(k * TAU / M), s = sin(k * TAU / M); let r = 0; for (let i = 0; i < n; i++) r = max(r, (P[i * 3] - mid[0]) * c + (P[i * 3 + 2] - mid[2]) * s); far.push(r); } let rr = far.map((_, k) => { let r = 9; for (let j = -15; j <= 15; j++) r = min(r, far[(k + j + M) % M] / cos(j * TAU / M)); return r + 0.06; }); for (let t = 0; t < 2; t++) rr = rr.map((v, k) => (rr[(k + M - 1) % M] + 2 * v + rr[(k + 1) % M]) / 4);
    const sp = [], sn = [], si = [], hy = (hi[1] - lo[1]) / 2 + 0.07, rows = 14, at = (j, k) => { const a = j * PI / rows, s = pow(sin(a), 0.72), f = rr[(k + M) % M], t = k * TAU / M; return [mid[0] + f * s * cos(t), mid[1] + hy * cos(a), mid[2] + f * s * sin(t)]; };
    for (let j = 0; j <= rows; j++) for (let k = 0; k < M; k++) { const e = min(j + 0.3, rows - 0.01), f = max(j - 0.3, 0.01), q = at(clamp(j, 0.01, rows - 0.01), k), nn = norm(cross(sub(at(clamp(j, 0.4, rows - 0.4), k + 1), at(clamp(j, 0.4, rows - 0.4), k - 1)), sub(at(e, k), at(f, k)))), o = dot(nn, sub(q, mid)) < 0 ? -1 : 1; sp.push(...q); sn.push(...mul(nn, o)); if (j < rows) { const a = j * M + k, b = j * M + (k + 1) % M; si.push(a, b, a + M, b, b + M, a + M); } }
    const bytes = (a, k, T) => { const q = new T(a.length); for (let i = 0; i < a.length; i++) q[i] = round(a[i] * k); return q; };
    yield; const pos = new Float32Array(P), nrm = bytes(N, 127, Int8Array); yield; const col = bytes(m.col, 255, Uint8Array), mat = bytes(m.mat, 255, Uint8Array); yield; const cell = new Float32Array(m.cell), lit = bytes(m.lit, 255, Uint8Array); yield;
    return { pos, nrm, col, mat, cell, lit, idx: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), ball: [...mid, R * 1.04], lo, hi, jets: m.jets, muz: m.muz, hurt, shield: { pos: new Float32Array(sp), nrm: new Float32Array(sn), idx: new Uint16Array(si) } };
  }

  // ── drawing ─────────────────────────────────────────────────────────────
  // Per frame: one pass of depth from the key light (a small square per ship), then one pass that draws every ship
  // into its own rectangle of the shared canvas, flames and flashes last. The result is copied once into a 2D canvas.
  const v3 = a => `vec3(${a.map(v => v.toFixed(5)).join(',')})`, LU = norm(cross([0, 1, 0], KEY)), LV = cross(KEY, LU), SHADOW = 2048;
  const HEAD = `uniform mat3 uR; uniform vec3 uC; uniform vec4 uCell; uniform vec2 uAtlas; uniform float uShear; uniform float uRecoil; uniform vec4 uBall; uniform vec4 uSh;
    vec4 place(vec3 v) { float s = uCell.z / (1.0 - v.z * uCell.w); return vec4((vec2(v.x, v.y + uShear * v.z) * s + uCell.xy) / uAtlas * 2.0 - 1.0, -v.z * 0.3, 1.0); }`;
  const VERT = `${HEAD} attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aCell; attribute vec4 aLit; varying vec3 vN; varying vec3 vL; varying vec4 vC; varying vec4 vM; varying vec4 vP; varying vec4 vG; varying vec3 vS;
    void main() { vec3 p = position; vL = p; p.x -= aLit.z * uRecoil; vN = uR * normal; vC = aCol; vM = aMat; vP = aCell; vG = aLit; gl_Position = place(uR * (p - uC));
      vec3 q = uR * (p - uBall.xyz) / uBall.w + vN * 0.012; vS = vec3((uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z) * 0.5 + 0.5, 0.5 - 0.5 * dot(q, ${v3(KEY)}) - 0.004); }`;
  const VERT_D = `${HEAD} attribute vec4 aLit; void main() { vec3 p = position; p.x -= aLit.z * uRecoil; vec3 q = uR * (p - uBall.xyz) / uBall.w; gl_Position = vec4(uSh.xy + vec2(dot(q, ${v3(LU)}), dot(q, ${v3(LV)})) * uSh.z, -dot(q, ${v3(KEY)}), 1.0); }`;
  const NOISE = `float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
  const FRAG = `precision highp sampler2DShadow;
    uniform sampler2DShadow uDepth; uniform vec3 uV; uniform float uPx; uniform float uT; uniform vec3 uJet; uniform float uPower; uniform vec4 uFlash; uniform float uShield; uniform float uDamage; uniform vec3 uHurt[5]; uniform vec4 uSh; uniform vec4 uBall; uniform vec4 uFar;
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
      else if (kind == 9.0) { float opal = step(0.97, gl), two = smoothstep(0.42, 0.72, vn(vL * vec3(4.5, 5.0, 6.0) * (1.0 + 1.6 * opal) + 9.0) * 0.8 + mid * 0.2); col = mix(col, vec3(0.50, 0.33, 0.72) + opal * vec3(0.04, 0.05, 0.22), two * wear) * (0.92 + 0.12 * mid); col += opal * vec3(0.30, 0.34, 0.30) * smoothstep(0.55, 0.8, vn(vL * vec3(9.0, 5.0, 13.0) + 3.0)); b += fine * 0.03; }
      else if (kind == 7.0) b += mid * 0.05;
      float burn = 0.0, ember = 0.0;
      if (uDamage > 0.0) for (int i = 0; i < 5; i++) { float on = smoothstep(float(i) * 0.19, float(i) * 0.19 + 0.16, uDamage); if (on <= 0.0) continue; float r = length((vL - uHurt[i]) * vec3(1.0, 0.7, 1.0)) / (0.085 + 0.075 * on) + (vn(vL * 26.0 + float(i) * 9.0) - 0.5) * 0.75; burn = max(burn, (1.0 - smoothstep(0.55, 1.15, r)) * on); ember = max(ember, smoothstep(0.22, 0.31, r) * (1.0 - smoothstep(0.31, 0.42, r)) * on * (0.35 + 0.65 * vn(vL * 40.0 + uT * 0.6))); b -= (1.0 - smoothstep(0.2, 0.36, r)) * on * 0.8; line = max(line, (1.0 - smoothstep(0.22, 0.34, r)) * on); }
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
      if (uFar.w > 0.0) { c *= 1.0 + uFar.w * 1.5 * smoothstep(0.30, 0.04, max(c.r, max(c.g, c.b))); c += uFar.w * uFar.rgb * smoothstep(0.85, 0.25, nv); }   // small on screen: dark paint is lifted and the outline takes the light of its side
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

  // All that is a ship's own goes to the GPU as one array, not as twenty uniforms with a call for each: 17 vec4, laid out here
  // and filled in by load(). The shaders keep their names, which station_rig.js reads too.
  const SHIP = { uR: 'mat3(uShip[0].xyz, uShip[1].xyz, uShip[2].xyz)', uShear: 'uShip[0].w', uRecoil: 'uShip[1].w', uPx: 'uShip[2].w', uBall: 'uShip[3]', uSh: 'uShip[4]', uCell: 'uShip[5]', uC: 'uShip[6].xyz', uT: 'uShip[6].w', uV: 'uShip[7].xyz', uPower: 'uShip[7].w', uJet: 'uShip[8].xyz', uShield: 'uShip[8].w', uFlash: 'uShip[9]', uHit: 'uShip[10]', uFar: 'uShip[11]', uDamage: 'uShip[12].w', uGun: 'vec4(uShip[13].w, uShip[14].w, uShip[15].w, uShip[16].w)' };
  // The guns on a hull's mounts fire one by one. aLit.z tells whose a point is: 1 to 4 jumps back with that gun, 5 to 8 is only
  // lit by it. uGun: 0, or 1 and how far that gun has jumped back.
  const GUNS = [['p.x -= aLit.z * uRecoil;', 'float own = floor(aLit.z * 255.0 + 0.5), lights = 1.0; if (own > 0.5 && own < 8.5) { float i = mod(own - 1.0, 4.0), f = i < 0.5 ? uGun.x : i < 1.5 ? uGun.y : i < 2.5 ? uGun.z : uGun.w; lights = step(0.5, f); if (own < 4.5) p.x -= fract(f); } else p.x -= aLit.z * uRecoil;'], ['vG = aLit;', 'vG = aLit; vG.y *= lights;']];
  const packed = src => 'uniform vec4 uShip[17];\n' + Object.entries(SHIP).map(([k, v]) => `#define ${k} ${v}\n`).join('') + GUNS.reduce((s, [a, b]) => s.replace(a, b), src).replace(/uniform \w+ (\w+)(\[5\])?;/g, (all, k) => SHIP[k] || k === 'uHurt' ? '' : all).replace(/uHurt\[i\]/g, 'uShip[12 + i].xyz');
  const WHOLE = [0, 0, 0]; let gpu = null;
  const available = () => typeof CharRig !== 'undefined' && CharRig.available();
  function open() {
    const r = available() ? CharRig.renderer() : null; if (!r) return null; const life = CharRig.revived(); if (gpu && gpu.life === life) return gpu;   // after a lost context the old GPU objects are gone: start afresh
    const depth = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedShortType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthTexture: depth, format: THREE.RedFormat }), U = v => ({ value: v });
    const u = { uDepth: U(depth), uAtlas: U([1, 1]), uShip: U(null) };
    const mat = (v, f, o) => new THREE.ShaderMaterial({ vertexShader: packed(v), fragmentShader: packed(f), uniforms: u, ...o }), veil = { transparent: true, depthWrite: false, blending: 5, blendSrc: 201, blendDst: 205, blendEquation: 100 };   // CustomBlending: One, OneMinusSrcAlpha
    const g = gpu = { r, life, canvas: r.domElement, rt, u, cam: new THREE.OrthographicCamera(), scene: new THREE.Scene(), lit: mat(VERT, '#define TAPS 6\n#define BUMP true\n#define FINE vn(vL * 60.0)\n#define BIG vn(vL * 5.0)\n' + FRAG), far: mat(VERT, '#define TAPS 3\n#define BUMP false\n#define FINE 0.5\n#define BIG 0.5\n' + FRAG), deep: mat(VERT_D, 'void main() { gl_FragColor = vec4(1.0); }'), veil: mat(VERT_S, FRAG_S, veil), fx: mat(VERT_F, FRAG_F, { ...veil, side: THREE.DoubleSide }), copy: document.createElement('canvas'), pool: [], frame: 0, fxN: 0, size: [1, 1] };
    g.ctx = g.copy.getContext('2d'); g.scene.matrixWorldAutoUpdate = false; g.fxMesh = new THREE.Mesh(new THREE.BufferGeometry(), g.fx); g.fxMesh.frustumCulled = false; g.fxMesh.renderOrder = 3; g.scene.add(g.fxMesh); return g;
  }
  // Frees the shadow map and the shared canvas; whoever draws next makes it as large as it needs. Meshes stay; keep() drops those.
  function release() { if (!gpu) return; const g = gpu; gpu = null; if (g.life === CharRig.revived()) { g.rt.depthTexture.dispose(); g.rt.dispose(); g.fxMesh.geometry.dispose(); for (const m of [g.lit, g.far, g.deep, g.veil, g.fx]) m.dispose(); } g.copy.width = g.copy.height = 0; g.r.setSize(64, 64, false); }
  function keep(ids) { hulls.drop(id => !ids.includes(id) && !FITTINGS[id]); undress(id => !ids.includes(id)); }
  // Free the close-up meshes, all but those of ids. Flight detail stays.
  function trim(ids) { const which = (id, close) => close && !ids.includes(id); hulls.drop(which); undress(which); }

  function geometry(d) {
    const A = (a, n, q) => new THREE.BufferAttribute(a, n, q), geo = new THREE.BufferGeometry(), bubble = new THREE.BufferGeometry();
    geo.setAttribute('position', A(d.pos, 3)); geo.setAttribute('normal', A(d.nrm, 3, true)); geo.setAttribute('aCol', A(d.col, 4, true)); geo.setAttribute('aMat', A(d.mat, 4, true)); geo.setAttribute('aCell', A(d.cell, 4)); geo.setAttribute('aLit', A(d.lit, 4, true)); geo.setIndex(A(d.idx, 1));
    bubble.setAttribute('position', A(d.shield.pos, 3)); bubble.setAttribute('normal', A(d.shield.nrm, 3)); bubble.setIndex(A(d.shield.idx, 1));
    const bytes = [d.pos, d.nrm, d.col, d.mat, d.cell, d.lit, d.idx, d.shield.pos, d.shield.nrm, d.shield.idx].reduce((s, a) => s + a.byteLength, 0); return { geo, bubble, bytes, life: CharRig.revived(), data: d, tris: d.idx.length / 3, verts: d.pos.length / 3, ball: d.ball, lo: d.lo, hi: d.hi, jets: d.jets, muz: d.muz, hurt: d.hurt, sore: Float32Array.from({ length: 15 }, (_, i) => (d.hurt[i / 3 | 0] || [9, 9, 9])[i % 3]) };
  }
  // A set of meshes, built a few ms at a time and kept until dropped. find(id) gives the definition; finish(id, d), if there
  // is one, is a generator that adds to the arrays of a new mesh. Ships and stations have a store each.
  function store(find, finish) {
    const cache = new Map(), jobs = new Map(), key = (id, close) => close ? id + '+' : id;
    function* job(id, close) { const d = yield* make(find(id), close); if (finish) yield* finish(id, d); return d; }
    function get(id, close) { const k = key(id, close); let q = cache.get(k); if (q && q.life !== CharRig.revived()) cache.set(k, q = geometry(q.data)); return q; }   // the arrays outlive a lost context, their GPU copies do not
    function step(id, close, until) { const k = key(id, close); while (!cache.has(k)) { let j = jobs.get(k); if (!j) jobs.set(k, j = job(id, close)); const r = j.next(); if (r.done) { cache.set(k, geometry(r.value)); jobs.delete(k); } else if (performance.now() > until) return false; } return true; }
    return {
      ready: (id, close = false) => cache.has(key(id, close)),
      prepare(id, close = false) { step(id, close, Infinity); return get(id, close); },
      // Until it returns 0: how many of ids are still to be built.
      prepareStep(ids, ms = 4, close = false) { const end = performance.now() + ms; let left = 0; for (const id of ids) if (performance.now() > end ? !cache.has(key(id, close)) : !step(id, close, end)) left++; return left; },
      drop(which) { for (const m of [cache, jobs]) for (const [k, q] of m) if (which(k.replace('+', ''), k.endsWith('+'))) { m.delete(k); if (m === cache && q.life === CharRig.revived()) { q.geo.dispose(); q.bubble.dispose(); } } },
      bytes() { let n = 0; for (const q of cache.values()) n += q.bytes; return n; },
      sculpt(id, close = false) { const j = job(id, close); for (;;) { const r = j.next(); if (r.done) return r.value; } },   // typed arrays; runs without a DOM
    };
  }
  const hulls = store(model), { prepare, prepareStep, ready, sculpt } = hulls;

  // A ship with its modules on, as one mesh and so one draw call. Kept for the next one that is fitted the same.
  const outfits = new Map(), ONE = ['pos', 'nrm', 'col', 'mat', 'cell', 'lit', 'idx'];
  function outfit(c, close) {
    if (!c.fits.length) return prepare(c.def.id, close); const now = c.worn; if (now && now.fits === c.fits && now.close === close && now.mesh.life === CharRig.revived() && !now.mesh.gone) return now.mesh;
    const key = [c.def.id, close, ...c.fits.map(f => f.id + '@' + f.at)].join(); let q = outfits.get(key); if (!q || q.life !== CharRig.revived()) { outfits.set(key, q = sew(c, close)); if (outfits.size > 48) { const old = outfits.keys().next().value; undress((id, c, k) => k === old); } }
    c.worn = { fits: c.fits, close, mesh: q }; return q;
  }
  function sew(c, close) {
    const own = prepare(c.def.id, close), all = [own.data, ...c.fits.map(f => prepare(f.id, close).data)], d = { ...own.data, lo: [...own.lo], hi: [...own.hi] }, points = all.reduce((n, q) => n + q.pos.length / 3, 0);
    for (const k of ONE) d[k] = new (k === 'idx' && points > 65535 ? Uint32Array : own.data[k].constructor)(all.reduce((n, q) => n + q[k].length, 0));
    let from = 0, ix = 0; all.forEach((q, i) => {
      const f = i ? c.fits[i - 1] : null, at = f ? f.at : WHOLE, s = f && f.at[3] || 1; for (const k of ONE) if (k !== 'idx') d[k].set(q[k], from * q[k].length / (q.pos.length / 3)); for (let j = 0; j < q.pos.length; j++) d.pos[from * 3 + j] = q.pos[j] * s + at[j % 3]; if (s !== 1) for (let j = 0; j < q.cell.length; j++) d.cell[from * 4 + j] *= s; if (f) for (let j = 2, own = hasGuns(c.def); j < q.lit.length; j += 4) d.lit[from * 4 + j] = own ? f.i + (q.lit[j] ? 1 : 5) : 0; for (let j = 0; j < q.idx.length; j++) d.idx[ix++] = q.idx[j] + from; from += q.pos.length / 3;
      for (let j = 0; j < 3; j++) { d.lo[j] = min(d.lo[j], q.lo[j] * s + at[j]); d.hi[j] = max(d.hi[j], q.hi[j] * s + at[j]); } });
    d.ball = [0, 1, 2].map(j => (d.lo[j] + d.hi[j]) / 2).concat(hypot(d.hi[0] - d.lo[0], d.hi[1] - d.lo[1], d.hi[2] - d.lo[2]) / 2); return Object.assign(geometry(d), { id: c.def.id, close });
  }
  function undress(which) { for (const [k, q] of outfits) if (which(q.id, q.close, k)) { outfits.delete(k); q.gone = true; if (q.life === CharRig.revived()) { q.geo.dispose(); q.bubble.dispose(); } } }

  // ── a ship in flight ────────────────────────────────────────────────────
  const FLASH = { laser: 0.16, cannon: 0.34, missile: 0.55 }, GRAB = 0.24, REEL = 0.38; let born = 0, worn = () => null;   // GRAB, REEL: seconds the grapple flies out and back
  class Ship {
    constructor(id, o = {}) {
      this.def = model(id); if (!this.def) throw Error('no ship ' + id); this.fam = { ...FAMILIES[this.def.family], ...(this.def.jet && { jet: this.def.jet }), ...(this.def.beam && { beam: this.def.beam }) }; this.width = 80; this.heading = 0; this.pitch = PI / 2; this.persp = 0; this.bank = 0; this.nose = 0; this.auto = true; this.first = true; this.worn = null; this.cold = false;   // cold: parked, engines off; first: never drawn with less detail, see pace()
      this.fits = []; this.lines = []; this.weight = 0; this.lean = 0; this.beam = null; this.beamOn = 0; this.aim = null; this.aimKey = null; this.mouth = [0, 0]; this.side = 'none'; this.far = 0; this.thrust = 0; this.boost = 0; this.damage = 0; this.shield = 0; this.hitAt = [0.6, 0, 0, 0]; this.shot = null; this.shotAge = 0; this.power = 0; this.push = 0; this.t = born++ * 1.7; this.last = null; this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; this.centre = [0, 0, 0]; this.flash = [0, 0, 0, 0]; this.jetCore = [0, 0, 0]; this.jetRim = [0, 0, 0]; this.jetColour = [0, 0, 0]; this.glare = rgb(this.fam.beam); this.vb = 0; this.vn = 0; this.kick = 0; this.live = 0; this.cell = null; this.frame = -1; this.close = undefined; this.muz = null; this.muzOf = null; this.muzIn = null; this.muzG = null; Object.assign(this, o); const kit = o.loadout || hasGuns(this.def) && worn(id); if (kit) this.fit(kit);   // every field is named here: ships of one form cost less to read
    }
    // Modules on the mounts, in slot order: a drone's loadout, a ship's slots (guns come first), or names of FITTINGS. Costs no
    // build once the parts are made. age: 0 when it fires, 1 when that is over; from: the muzzle the last shot left.
    fit(loadout) { this.fits = (this.def.mounts || []).flatMap((at, i) => { const id = fitting(loadout[i]); if (!id) return []; const F = FITTINGS[id], muz = (F.muz || []).map(q => add(mul(q, at[3] || 1), at)); return [{ id, at, i, kind: F.kind || id, muz, from: muz.slice(0, 1), age: 1, kick: 0, tube: 0 }]; }); }
    muzzles(g) { if (this.muz && this.muzOf === this.shot && this.muzIn === this.fits && this.muzG === g) return this.muz; this.muzOf = this.shot; this.muzIn = this.fits; this.muzG = g; const own = this.fits.flatMap(f => f.muz.map(p => ({ kind: f.kind, p }))), same = own.filter(q => q.kind === this.shot); return this.muz = own.length ? (same.length ? same : own).map(q => q.p) : g.muz; }
    // Where a beam leaves the ship, in px from where it is drawn: this.mouth. Uses the fitting's tip as the ship lies now.
    beamFrom(shield) {
      const id = shield ? 'remote' : 'repair'; let f = null; for (const q of this.fits) if (FITTINGS[q.id].tip && (!f || q.id === id)) f = q;
      const p = f ? FITTINGS[f.id].tip : NOSE, k = f ? f.at : WHOLE, c = this.centre, m = this.m; if (this.flat) c.fill(0); this.turnMatrix();
      const x = p[0] + k[0] - c[0], y = p[1] + k[1] - c[1], z = p[2] + k[2] - c[2], h = this.width / 2, up = m[1] * x + m[4] * y + m[7] * z, v = m[2] * x + m[5] * y + m[8] * z;
      this.mouth[0] = (m[0] * x + m[3] * y + m[6] * z) * h; this.mouth[1] = -(up + (this.flat ? SHEAR : 0) * v) * h; return this.mouth;
    }
    // gun: the slot that fires, on a hull with mounts; left out, all guns of that type. Tubes take turns.
    fire(type, gun) { if (hasGuns(this.def)) { for (const f of this.fits) if (f.muz.length && (gun === undefined ? f.kind === type : f.i === gun)) { f.age = 0; if (f.kind === 'missile') f.from[0] = f.muz[f.tube++ % f.muz.length]; } } else { this.shot = type; this.shotAge = 0; } }
    hit(angle) { this.shield = 1; const a = (angle === undefined ? this.heading : angle) - this.heading; this.hitAt = [cos(a) * 0.7, sin(a) * 0.45, 0, 0]; }
    advance(dt) {
      this.t += dt; if (this.shot && (this.shotAge += dt / FLASH[this.shot]) >= 1) this.shot = null; for (const f of this.fits) if (f.age < 1) f.age += dt / FLASH[f.kind]; this.shield = max(0, this.shield - dt * 1.9);
      const ease = r => 1 - exp(-dt * r); this.power += (this.thrust - this.power) * ease(9); this.push += (this.boost - this.push) * ease(7);
      const rate = this.last === null || dt <= 0 ? 0 : wrap(this.heading - this.last) / dt; this.last = this.heading; if (this.lines.length || this.weight > 0.001) this.haul(dt); if (this.beam) { this.aim = this.beam; if (this.beam.key !== this.aimKey) { this.aimKey = this.beam.key; this.beamOn = 0; } } this.beamOn = clamp(this.beamOn + (this.beam ? dt : -dt) * 5, 0, 1); if (!this.auto) return;
      // banks into the turn, lifts the nose under power: two springs. A load makes them slow and soft and pulls the stern down and over
      const w = this.weight, want = clamp(rate * 0.24, -0.62, 0.62) + 0.025 * sin(this.t * 1.3) + 0.42 * w * this.lean, lift = 0.05 * this.power + 0.07 * this.push + 0.012 * sin(this.t * 0.9 + 1) + w * (0.06 + this.power * (0.2 + 0.03 * sin(this.t * 9))); for (let i = 0; i < 2; i++) { const h = min(dt, 0.05) / 2; this.vb += ((want - this.bank) * (90 - 58 * w) - this.vb * (15 - 8 * w)) * h; this.bank += this.vb * h; this.vn += ((lift - this.nose) * (60 - 30 * w) - this.vn * (13 - 6 * w)) * h; this.nose += this.vn * h; }
    }
    // Loads on the line, nearest first, every frame before advance(): { key, x, y, r, leash } from the ship, in the unit of
    // width; nothing here moves them. A key not seen before is grabbed, one that is missing is let go.
    towing(loads) {
      if (!loads.length && !this.lines.length) return;
      const held = loads.map((q, i) => { const key = q.key === undefined ? i : q.key, o = this.lines.find(o => !o.gone && o.key === key) || { key, age: 0, gone: 0, taut: 0, snap: 0, whip: 1, bow: 0, vb: 0, side: i % 2 ? -1 : 1, dist: 0, ang: null, claw: new Ship('claw', { auto: false }) }; o.x = q.x; o.y = q.y; o.r = q.r; o.leash = q.leash; return o; });
      for (const o of this.lines) if (!held.includes(o)) { if (!o.gone) { o.gone = 1e-6; o.whip = 1; } held.push(o); } this.lines = held;
    }
    haul(dt) {
      let mass = 0, side = 0, prev = { x: 0, y: 0 };
      for (const o of this.lines) {
        o.whip *= exp(-dt * 5); o.snap *= exp(-dt * 6); if (o.gone) { o.gone += dt; continue; } const was = o.age; o.age += dt; if (was < GRAB && o.age >= GRAB) { o.snap = 1; o.whip = 0.6; }
        const dx = o.x - prev.x, dy = o.y - prev.y, d = hypot(dx, dy), a = atan2(dy, dx), full = o.leash || (o.far = max(d, (o.far || 0) * exp(-dt * 0.3))), taut = ss(0.92, 0.99, d / full), speed = dt > 0 ? (d - o.dist) / dt : 0, w = o.ang === null || dt <= 0 ? 0 : wrap(a - o.ang) / dt; prev = o;
        if (taut > 0.5 && o.taut <= 0.5 && speed > 20 && o.age > GRAB) { o.snap = max(o.snap, clamp(speed / 160, 0.35, 1)); o.whip = max(o.whip, 0.5 * o.snap); this.vn += 1.5 * o.snap * this.weight; }
        o.dist = d; o.ang = a; o.taut += (taut - o.taut) * (1 - exp(-dt * 14)); const bow = clamp(-w * 0.1, -0.25, 0.25); for (let i = 0; i < 2; i++) { const h = min(dt, 0.05) / 2; o.vb += ((bow - o.bow) * 70 - o.vb * 7) * h; o.bow += o.vb * h; } if (abs(o.bow) > 0.05) o.side = sign(o.bow);
        if (o.age > GRAB) { const m = o.r * o.r; mass += m; side += m * o.taut * sin(a - this.heading); }
      }
      this.lines = this.lines.filter(o => o.gone < REEL); const e = 1 - exp(-dt * 3.5), want = 1 - exp(-6.8 * mass / (this.width * this.width)); this.weight += (want - this.weight) * e; this.lean += ((mass ? side / mass : 0) - this.lean) * e;
    }
    // Where each line runs right now: from the tow point, or the load before, to the ring of its grapple.
    route() {
      const hook = this.points('tow')[0]; let prev = null;
      for (const o of this.lines) {
        const f = o.gone ? 1 - pow(min(1, o.gone / REEL), 2) : 1 - pow(1 - min(1, o.age / GRAB), 2), size = clamp(o.r * 1.25, 13, 30), from = prev && !o.gone ? prev : null, [px, py] = from ? [from.x, from.y] : [hook.x, hook.y]; let dx = o.x - px, dy = o.y - py; const d = hypot(dx, dy) || 1; dx /= d; dy /= d;
        o.ax = px + dx * (from ? from.r * 0.7 : 0); o.ay = py + dy * (from ? from.r * 0.7 : 0); const cx = o.x - dx * (o.r * 0.86 + size * 0.12), cy = o.y - dy * (o.r * 0.86 + size * 0.12); o.cx = lerp(o.ax, cx, f); o.cy = lerp(o.ay, cy, f); o.bx = o.cx - dx * size * 0.33; o.by = o.cy - dy * size * 0.33;
        const c = o.claw; c.def = FITTINGS[o.gone || o.age < GRAB ? 'claw_open' : 'claw']; c.width = size; c.heading = atan2(dy, dx); c.t = this.t; if (!o.gone) prev = o;
      }
    }
    // Rows of model to view: x right, y up the screen, z to the viewer. Written into this.m.
    turnMatrix() {
      const cb = cos(this.bank), sb = sin(this.bank), cn = cos(this.nose), sn = sin(this.nose), ch = cos(this.heading), sh = sin(this.heading), cp = cos(this.pitch), sp = sin(this.pitch);
      const m = this.m; for (let i = 0; i < 3; i++) { const y1 = i === 1 ? cb : i === 2 ? -sb : 0, z1 = i === 1 ? sb : i === 2 ? cb : 0, x = i ? 0 : 1, x2 = x * cn - y1 * sn, y2 = x * sn + y1 * cn, d = x2 * sh + z1 * ch; m[i * 3] = x2 * ch - z1 * sh; m[i * 3 + 1] = y2 * cp - d * sp; m[i * 3 + 2] = d * cp + y2 * sp; }
    }
    view(p) { const m = this.m, c = this.centre, a = p[0] - c[0], b = p[1] - c[1], d = p[2] - c[2]; return [m[0] * a + m[3] * b + m[6] * d, m[1] * a + m[4] * b + m[7] * d, m[2] * a + m[5] * b + m[8] * d]; }
    get flat() { return abs(this.pitch - PI / 2) < 0.01; }
    // Positions in px from the point the ship is drawn at: 'gun', 'engine' or 'tow'. gun: of that slot, where its last shot left.
    points(what, gun) { const f = gun !== undefined && this.fits.find(f => f.i === gun), g = f || what === 'tow' && this.def.tow ? null : prepare(this.def.id); if (this.flat) this.centre.fill(0); this.turnMatrix(); const k = this.flat ? SHEAR : 0; return (f ? f.from : what === 'engine' ? g.jets.map(j => j.p) : what === 'tow' ? [this.def.tow || [g.lo[0] * 0.55, g.hi[1] * 0.9, 0]] : this.muzzles(g)).map(p => { const v = this.view(p); return { x: v[0] * this.width / 2, y: -(v[1] + k * v[2]) * this.width / 2 }; }); }
    draw(ctx, x, y) { const q = this.cell; if (!gpu || !q || this.frame !== gpu.frame) return false; const s = q.scale; ctx.drawImage(gpu.copy, q.x, q.y, q.w, q.h, x - q.ox / s, y - q.oy / s, q.w / s, q.h / s); return true; }
    // The beam alone. What it does to the friend is ShipRig.aura(): once per friend, however many ships help it.
    drawBeam(ctx, x, y) { const s = this.aim && SHEET(this.side); if (!s || this.beamOn <= 0) return; if (this.aim.type !== 'shield') ray(ctx, s, this, false, x, y); if (this.aim.type !== 'repair') ray(ctx, s, this, true, x, y); }
    // Tow lines and the beam to a friend. Call it when the ships and the loads are drawn; it works without WebGL too.
    drawLines(ctx, x, y) {
      if (this.lines.length) { ctx.save(); ctx.translate(x, y); ctx.lineCap = ctx.lineJoin = 'round'; this.route(); for (const o of this.lines) cable(ctx, this, o); ctx.restore(); }
      if (this.beamOn > 0) { this.drawBeam(ctx, x, y); const q = this.aim, on = this.beamOn; if (q.type !== 'shield') aura(ctx, this.side, false, x + q.x, y + q.y, q.r, on, this.t); if (q.type !== 'repair') aura(ctx, this.side, true, x + q.x, y + q.y, q.r, on, this.t); }
    }
  }

  // ── lines and beams, in 2D over the ships ───────────────────────────────
  // Many beams may burn at once: colours are written out once per 1/64 of strength, soft glows are pictures made once.
  const inks = new Map(), css = ([r, g, b], a) => { const n = round(clamp(a, 0, 1) * 64), k = ((round(r * 255) * 256 + round(g * 255)) * 256 + round(b * 255)) * 65 + n; let v = inks.get(k); if (!v) inks.set(k, v = `rgba(${round(r * 255)},${round(g * 255)},${round(b * 255)},${(n / 64).toFixed(3)})`); return v; };
  const blobs = new Map(); function blob(c, inner) { const k = css(c, 1) + inner; let v = blobs.get(k); if (!v && typeof document !== 'undefined') { v = document.createElement('canvas'); v.width = v.height = 128; const x = v.getContext('2d'), d = x.createRadialGradient(64, 64, 64 * inner, 64, 64, 64); d.addColorStop(0, css(c, inner ? 0 : 1)); d.addColorStop(1, css(c, inner ? 1 : 0)); x.fillStyle = d; x.beginPath(); x.arc(64, 64, 64, 0, TAU); x.fill(); blobs.set(k, v); } return v; }
  const stamp = (ctx, x, y, r, c, a, inner) => { const v = blob(c, inner); if (!v) return; const was = ctx.globalAlpha; ctx.globalAlpha = was * clamp(a, 0, 1); ctx.drawImage(v, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = was; };
  const whiter = (c, f) => c.map(v => lerp(v, 1, f));
  const trace = (ctx, w, style, pts) => { ctx.lineWidth = w; ctx.strokeStyle = style; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); };
  const glow = (ctx, x, y, r, c, a) => stamp(ctx, x, y, r, c, a, 0);
  const ROPE = Array.from({ length: 19 }, () => [0.5, 0.5]);   // the points of the line being drawn
  function cable(ctx, c, o) {
    const col = rgb(c.fam.beam), k = clamp(c.width / 100, 0.75, 1.4), dx = o.bx - o.ax, dy = o.by - o.ay, l = hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, held = !o.gone && o.age >= GRAB, taut = held ? o.taut : 0, spare = held && o.leash ? max(0, o.leash - o.dist) : 0, sag = min(l * 0.42, sqrt(0.375 * l * spare)) * o.side + o.bow * l * (1 - 0.6 * taut), wave = o.whip * min(9 * k, l * 0.14), n = 18, pts = ROPE;
    for (let i = 0; i <= n; i++) { const u = i / n, e = sin(u * PI), q = e * (sag + wave * sin((u * 1.6 - c.t * 4.5) * TAU)); pts[i][0] = o.ax + dx * u + nx * q; pts[i][1] = o.ay + dy * u + ny * q; }
    trace(ctx, 4.4 * k, 'rgba(7,9,15,.8)', pts); trace(ctx, 2.5 * k, css([0.36, 0.38, 0.45], 1), pts); trace(ctx, 1.4 * k, css(whiter([0.62, 0.66, 0.74], 0.3 * taut), 1), pts);
    ctx.globalCompositeOperation = 'lighter'; ctx.setLineDash([3.5 * k, 8 * k]); ctx.lineDashOffset = c.t * 46 * k; trace(ctx, 1.7 * k, css(col, held ? 0.35 + 0.6 * taut : 0.3), pts); ctx.setLineDash([]); if (taut + o.snap > 0.05) trace(ctx, (5.5 + 5 * o.snap) * k, css(col, 0.16 * taut + 0.4 * o.snap), pts); glow(ctx, o.ax, o.ay, (6 + 8 * o.snap) * k, col, 0.4 + 0.4 * o.snap); ctx.globalCompositeOperation = 'source-over';
    // brackets close round the load, or fly off it
    const on = held ? 1 - pow(1 - min(1, (o.age - GRAB) / 0.22), 3) : 0, off = o.gone ? min(1, o.gone / 0.2) : 1, R = o.r + 5 + (held ? (1 - on) * o.r : off * o.r * 0.6), A = held ? on : 1 - off;
    if (A > 0) { const arcs = () => { for (let i = 0; i < 3; i++) { const a = c.t * 0.7 + i * TAU / 3; ctx.beginPath(); ctx.arc(o.x, o.y, R, a, a + 0.8); ctx.moveTo(o.x + cos(a) * (R - 3.5), o.y + sin(a) * (R - 3.5)); ctx.lineTo(o.x + cos(a) * R, o.y + sin(a) * R); ctx.moveTo(o.x + cos(a + 0.8) * R, o.y + sin(a + 0.8) * R); ctx.lineTo(o.x + cos(a + 0.8) * (R - 3.5), o.y + sin(a + 0.8) * (R - 3.5)); ctx.stroke(); } }; ctx.lineWidth = 4; ctx.strokeStyle = css(col, 0.2 * A); arcs(); ctx.lineWidth = 1.6; ctx.strokeStyle = css(whiter(col, 0.35), 0.85 * A); arcs(); }
    if (held && o.age < GRAB + 0.3) { const f = (o.age - GRAB) / 0.3; ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 3 * (1 - f); ctx.strokeStyle = css(whiter(col, 0.5), 1 - f); ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.9 + 0.9 * f), 0, TAU); ctx.stroke(); glow(ctx, o.cx, o.cy, o.r * 1.3, whiter(col, 0.4), 0.8 * (1 - f)); for (let i = 0; i < 7; i++) { const a = o.claw.heading + PI + (i - 3) * 0.42, q = o.r * (0.2 + (0.7 + 0.3 * sin(i * 5)) * f); trace(ctx, 1.5, css([1, 0.85, 0.5], 1 - f), [[o.cx + cos(a) * q, o.cy + sin(a) * q], [o.cx + cos(a) * (q + 5), o.cy + sin(a) * (q + 5)]]); } ctx.globalCompositeOperation = 'source-over'; }
    if (!o.claw.draw(ctx, o.cx, o.cy)) { const a = o.claw.heading, w = o.claw.width / 2, open = held ? 0.55 : 0.95; for (const s of [-1, 1]) trace(ctx, 3 * k, '#d98a3c', [[0, 0], [0.35, open * s], [0.95, open * 0.6 * s]].map(([u, v]) => [o.cx + (u * cos(a) - v * sin(a)) * w, o.cy + (u * sin(a) + v * cos(a)) * w])); }
  }
  // The light of each side: rim and halo of a ship that is small on screen, colours of its repair and shield beams.
  const SIDE = { none: { rim: [0.30, 0.38, 0.52] }, friend: { rim: [0.16, 0.50, 0.50], halo: [0.16, 0.86, 0.78] }, foe: { rim: [1.1, 0.16, 0.10], halo: [1, 0.24, 0.2] } };
  // Beams to friends. Many burn at once, so they are cut from one sheet of pictures, drawn once: a frame strokes no paths
  // and makes no objects, and the browser can send all of them to the GPU together. The sheet holds, at twice their size:
  // the green strands with crosses (they scroll), a fan and its arcs, soft lights, a burst of sparks, a cross, and what
  // the friend wears: a ring of arcs, or a dome with its cells in three sets that light up in turn. The other side has a
  // sheet of its own, amber and red for green and blue.
  const NOSE = [0.7, 0.1, 0], WAVE = 70, STRIP = 11 * WAVE, SX = 1600, SY = 580;
  const CUT = { strip: [0, 0, STRIP * 2, 56], fan: [0, 60, 256, 192], arc: [260, 60, 96, 192], glowG: [360, 60, 128, 128], glowC: [492, 60, 128, 128], burst: [624, 60, 128, 128], cross: [756, 60, 48, 48], ring: [0, 256, 320, 320], dome: [320, 256, 320, 320], cells0: [640, 256, 320, 320], cells1: [960, 256, 320, 320], cells2: [1280, 256, 320, 320] };
  const sheets = {};
  function SHEET(side) {
    const foe = side === 'foe', done = sheets[foe]; if (done || typeof document === 'undefined') return done; const GREEN = foe ? [1, 0.6, 0.12] : [0.35, 1, 0.55], CYAN = foe ? [1, 0.26, 0.3] : [0.3, 0.85, 1], v = document.createElement('canvas'); v.width = SX; v.height = SY; const g = v.getContext('2d'), lg = whiter(GREEN, 0.6), lc = whiter(CYAN, 0.6);
    const on = (name, f) => { const [x, y, w, h] = CUT[name]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y + h / 2); g.scale(2, 2); g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter'; f(w / 2, h / 2); g.restore(); };
    const cross = (x, y, z, a) => { trace(g, z * 0.62, css(lg, a), [[x - z, y], [x + z, y]]); trace(g, z * 0.62, css(lg, a), [[x, y - z], [x, y + z]]); };
    on('strip', w => { trace(g, 9, css(GREEN, 0.14), [[-9, 0], [w + 9, 0]]); trace(g, 3.4, css(GREEN, 0.28), [[-9, 0], [w + 9, 0]]); for (const s of [-1, 1]) trace(g, 1.5, css(lg, 0.9), steps(-1, w + 1, 400).map(x => [x, s * 4.5 * sin(x / WAVE * TAU)])); for (let x = 0; x <= w; x += WAVE / 2) cross(x, 0, 2.6, 0.8); });
    on('fan', (w, h) => { const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, css(CYAN, 0.5)); f.addColorStop(1, css(CYAN, 0.1)); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h / 2); g.lineTo(w, -h / 2); g.fill(); for (const s of [-1, 1]) trace(g, 1.1, css(lc, 0.55), [[0, 0], [w, s * (h / 2 - 1)]]); });
    on('arc', (w, h) => { g.lineWidth = 1.8; g.strokeStyle = css(lc, 0.85); g.beginPath(); g.moveTo(8, h / 2 - 2); g.quadraticCurveTo(8 + h / 4, 0, 8, 2 - h / 2); g.stroke(); });
    for (const [name, c] of [['glowG', GREEN], ['glowC', CYAN]]) on(name, w => { glow(g, 32, 0, 32, c, 0.75); glow(g, 32, 0, 12, whiter(c, 0.6), 1); });
    on('burst', () => { for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 18 + 5 * sin(i * 5); trace(g, 2, css(lg, 1), [[32 + cos(a) * d, sin(a) * d], [32 + cos(a) * (d + 7), sin(a) * (d + 7)]]); } });
    on('cross', () => cross(12, 0, 7, 1));
    on('ring', () => { g.lineWidth = 2; g.strokeStyle = css(GREEN, 0.6); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; g.beginPath(); g.arc(80, 0, 76, a, a + 0.9); g.stroke(); } });
    const R = 76, cell = R / 3.1, hex = (x, y) => steps(0, 6, 6).map(i => [x + cos((i + 0.5) * TAU / 6) * 0.52 * cell, y + sin((i + 0.5) * TAU / 6) * 0.52 * cell]);
    on('dome', () => { stamp(g, 80, 0, R, CYAN, 0.24, 0.5); g.lineWidth = 2; g.strokeStyle = css(lc, 0.6); g.beginPath(); g.arc(80, 0, R, 0, TAU); g.stroke(); });
    for (let k = 0; k < 3; k++) on('cells' + k, () => { for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = (i + j / 2) * cell, y = j * cell * 0.866, d = hypot(x, y); if (d > R - cell * 0.45) continue; const near = 0.5 + 0.5 * cos(5 * d / R - i - k * TAU / 3); trace(g, 1.4, css(lc, (0.05 + 0.5 * pow(d / R, 3)) * near), hex(80 + x, y)); } });
    return sheets[foe] = v;
  }
  // One picture from the sheet, its middle at x, y.
  function paste(ctx, s, cut, x, y, w, h, a) { if (a <= 0.004) return; ctx.globalAlpha = min(1, a); ctx.drawImage(s, cut[0], cut[1], cut[2], cut[3], x - w / 2, y - h / 2, w, h); }
  // Repair: strands from the arm to a spot on the friend, welding sparks there. Shield: a fan with arcs running out.
  function ray(ctx, s, c, shield, x, y) {
    const q = c.aim, on = c.beamOn, t = c.t, m = c.beamFrom(shield), dx = q.x - m[0], dy = q.y - m[1], r = q.r, l = max(1, hypot(dx, dy) - r * (shield ? 0.95 : 0.3)) * on, k = clamp(c.width / 29, 0.4, 1), A = on * (0.9 + 0.1 * sin(t * 23)), wave = sin(t * 2.3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x + m[0], y + m[1]); ctx.rotate(atan2(dy, dx) + (shield ? 0 : atan2(r * 0.35 * wave, l)));
    if (shield) {
      const W = min(r * 1.6, 8 + l * 1.2), soft = A * clamp(40 / r, 0.6, 1); paste(ctx, s, CUT.fan, l / 2, 0, l, W, soft);   // a big friend is not drowned in light
      if (step < 3) for (let i = 0; i < 4; i++) { const f = (t * 1.1 + i / 4) % 1, h = W * f; paste(ctx, s, CUT.arc, l * f + h * 0.17, 0, h * 0.5, h, soft * sin(f * PI)); }
      paste(ctx, s, CUT.glowC, 0, 0, 18 * k, 18 * k, A);
    } else {
      const S = CUT.strip, len = min(l / k, STRIP - WAVE), shift = (WAVE - t * 122 % WAVE) * 2; ctx.globalAlpha = A; ctx.drawImage(s, shift, S[1], len * 2, S[3], 0, -14 * k, l, 28 * k);
      paste(ctx, s, CUT.glowG, 0, 0, 18 * k, 18 * k, A);
      if (on > 0.9) { const w = clamp(r * 0.9, 12, 34); paste(ctx, s, CUT.glowG, l, 0, w, w, A); if (step < 3) for (let i = 0; i < 2; i++) { const f = (t * 2.6 + i / 2) % 1, z = w * (0.35 + 0.9 * f); paste(ctx, s, CUT.burst, l, 0, z, i ? z : -z, A * (1 - f)); } }
    }
    ctx.restore();
  }
  // What a friend wears while it is mended (shield: while its shield is charged). r: half its size.
  function aura(ctx, side, shield, x, y, r, on, t) {
    const s = SHEET(side); if (!s || on <= 0) return; const A = on * (0.9 + 0.1 * sin(t * 23)) * clamp(34 / r, 0.45, 1); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y);
    if (shield) { const d = r * 1.12 * 2 * 80 / 76; paste(ctx, s, CUT.dome, 0, 0, d, d, A); if (step < 3) for (let i = 0; i < 3; i++) paste(ctx, s, i ? i > 1 ? CUT.cells2 : CUT.cells1 : CUT.cells0, 0, 0, d, d, A * (0.62 + 0.38 * cos(t * 3 - i * TAU / 3))); }
    else { if (step < 3) for (let i = 0; i < 4; i++) { const f = (t * 0.55 + i / 4) % 1, a = i * 2.1 + 0.6, z = clamp(r * 0.3, 5, 10); paste(ctx, s, CUT.cross, cos(a) * r * 0.6, sin(a) * r * 0.45 - f * r * 0.7, z, z, A * sin(f * PI)); } const d = r * 1.1 * 2 * 80 / 76; ctx.rotate(-t * 0.8); paste(ctx, s, CUT.ring, 0, 0, d, d, A * 0.85); }
    ctx.restore();
  }

  // Everything that glows or smokes, as flat pictures around the ship. All ships write into one list of records (FX), which
  // is kept from frame to frame, as are the points in PT: a crowd costs no garbage. A and B are colours, held by reference.
  const FX = [], PT = Array.from({ length: 16 }, () => [0, 0, 0, 0]); let fxN = 0, ptN = 0, eyeK = 0, eyeS = 1;
  const SMOKE = [0.46, 0.42, 0.42], EMBER = [1, 0.42, 0.1], SPARK = [1, 0.8, 0.45], SOOT = [0.46, 0.43, 0.46], TOIL = [1, 0.5, 0.2], POWDER = [0.42, 0.39, 0.38], AMBER = [1, 0.72, 0.3], WHITEHOT = [1, 0.95, 0.7], FIRE = [1, 0.45, 0.08], GLOWING = [1, 0.6, 0.2], TRAIL = [0.62, 0.6, 0.6], TRAILB = [1, 0.5, 0.15], PLUME = [1, 0.5, 0.1], LAUNCH = [1, 0.65, 0.3], SHELL = [0.95, 0.93, 0.96];
  const mixTo = (o, a, b, f) => { o[0] = lerp((a >> 16 & 255) / 255, (b >> 16 & 255) / 255, f); o[1] = lerp((a >> 8 & 255) / 255, (b >> 8 & 255) / 255, f); o[2] = lerp((a & 255) / 255, (b & 255) / 255, f); return o; };
  // a model point on the picture: x, y, depth, and the size of 1 there. Good until 16 more are asked for
  function to(c, x, y, z) { const m = c.m, o = PT[ptN = ptN + 1 & 15]; x -= c.centre[0]; y -= c.centre[1]; z -= c.centre[2]; const v = m[2] * x + m[5] * y + m[8] * z; o[2] = v; o[3] = eyeS / (1 - v * c.persp); o[0] = (m[0] * x + m[3] * y + m[6] * z) * o[3]; o[1] = (m[1] * x + m[4] * y + m[7] * z + eyeK * v) * o[3]; return o; }
  // the same for a point p of the model, moved along by dx: its numbers need not be handed over one by one
  function off(c, p, dx) { const m = c.m, e = c.centre, o = PT[ptN = ptN + 1 & 15], x = p[0] + dx - e[0], y = p[1] - e[1], z = p[2] - e[2], v = m[2] * x + m[5] * y + m[8] * z; o[2] = v; o[3] = eyeS / (1 - v * c.persp); o[0] = (m[0] * x + m[3] * y + m[6] * z) * o[3]; o[1] = (m[1] * x + m[4] * y + m[7] * z + eyeK * v) * o[3]; return o; }
  // The next free record. spot and beam fill it in themselves: numbers handed on from call to call are garbage.
  function puff(A) { return FX[fxN++] || (FX[fxN - 1] = { x: 0.5, y: 0.5, z: 0.5, ax: 0.5, ay: 0.5, w: 0.5, mid: 0, type: 0, seed: 0.5, a: 0.5, b: 0.5, px: 0.5, py: 0.5, A, B: A }); }
  function spot(p, r, type, A, a, B, b, seed, lift) { const q = puff(A), w = r * p[3]; q.x = p[0]; q.y = p[1]; q.z = p[2] + lift; q.ax = w; q.ay = 0; q.w = w; q.mid = 1; q.type = type; q.seed = seed; q.A = A; q.a = a; q.B = B || A; q.b = b; }
  function beam(p, t, w, type, A, a, B, b, seed, lift) {
    let ax = t[0] - p[0], ay = t[1] - p[1]; const l = sqrt(ax * ax + ay * ay), m = w * p[3] * 1.1; if (l < m) { if (l < 1e-3) { ax = m; ay = 0; } else { ax *= m / l; ay *= m / l; } }
    const q = puff(A); q.x = p[0]; q.y = p[1]; q.z = (p[2] + t[2]) / 2 + lift; q.ax = ax; q.ay = ay; q.w = w * p[3]; q.mid = 0; q.type = type; q.seed = seed; q.A = A; q.a = a; q.B = B || A; q.b = b;
  }
  function effects(c, g, S) {
    eyeK = c.flat ? SHEAR : 0; eyeS = S; const d = c.damage, t = c.t, J = c.fam.jet, hot = clamp(c.power * 1.25, 0, 1), rich = DETAIL.effects && !(plain(c, S) || step > 2 && !c.first), core = mixTo(c.jetCore, J.idle[0], J.hot[0], hot), rim = mixTo(c.jetRim, J.idle[1], J.hot[1], hot); for (let i = 0; i < 3; i++) c.jetColour[i] = pow(rim[i], 2.2);
    c.far = 1 - ss(DETAIL.far[0], DETAIL.far[1], c.width); if (c.side !== 'none' && c.far > 0) spot(to(c, 0, 0, 0), 1.35, 1, SIDE[c.side].halo, 0.8 * c.far, null, 0, 0, -0.6);   // whose side it is on, seen from afar
    c.flash.fill(0); c.kick = 0; if (c.cold) { c.live = 0; return; }
    // smoke first: flames and flashes go over it
    if (d > 0.12 && rich) for (let i = 0; i < g.hurt.length; i++) { const h = g.hurt[i], on = ss(i * 0.19 + 0.05, i * 0.19 + 0.2, d); if (on <= 0 || h[0] > 5) continue; for (let j = 0; j < 6; j++) { const f = (t * 0.42 + j / 6 + i * 0.37) % 1, w = sin(j * 2.4 + i + t * 0.8) * 0.05 * f; spot(to(c, h[0] - f * (0.34 + 0.2 * c.power), h[1] + 0.02 + f * 0.24, h[2] + w), 0.028 + 0.1 * f, 4, SMOKE, on * 0.7 * min(1, f * 7) * pow(1 - f, 1.1), EMBER, (1 - ss(0, 0.2, f)) * 0.8, j * 5 + i * 9 + floor(t * 0.42 + j / 6 + i * 0.37) * 3 + f * 1.5, 0.1); } if ((t * 1.7 + i * 0.31) % 1 < 0.10 * d) spot(to(c, h[0], h[1], h[2]), 0.08, 2, SPARK, 0.9, null, 0, t * 9, 0.12); }
    const cough = d > 0.55 ? (sin(t * 23) * sin(t * 7.3) > 0.25 ? 0.35 : 1) : 1; const toil = c.weight * c.power, heave = 1 - 0.3 * toil * (0.5 + 0.5 * sin(t * 27) * sin(t * 11)); c.live = (0.42 + 0.58 * c.power + 0.5 * c.push + 0.35 * toil) * cough;   // toil: a loaded ship burns longer and unevenly
    if (toil > 0.08 && rich) for (const j of g.jets) if (!j.small) for (let i = 0; i < 4; i++) { const g = t * 1.5 + i / 4 + 9 + j.p[2] * 1.7, f = g % 1, n = floor(g) * 7.3 + i * 2.1; spot(to(c, j.p[0] - 0.22 - f * (0.42 + 0.12 * sin(n)), j.p[1] + 0.02, j.p[2] + sin(n * 1.7) * j.r * (0.4 + 1.3 * f)), j.r * (0.7 + 1.7 * f), 4, SOOT, toil * 0.75 * sin(sqrt(f) * PI), TOIL, 0.5 * (1 - f), n + f * 1.5, -0.12); }
    FIRE_NOW[0] = cough; FIRE_NOW[1] = toil; FIRE_NOW[2] = heave; for (const j of g.jets) flame(c, j, core, rim, rich);
    if (c.shot) c.kick = shot(c, c.shot, c.shotAge, c.muzzles(g)); for (const f of c.fits) if (f.age < 1) f.kick = shot(c, f.kind, f.age, f.kind === 'missile' ? f.from : f.muz);
  }
  // One engine's flame, and the shot just fired: functions of their own, small enough for the browser to take in the helpers
  // they call, so that the numbers handed over are no garbage.
  const DIM = [0, 0, 0, 0], FIRE_NOW = new Float64Array(3);   // for the ship being drawn: cough, toil, heave
  function flame(c, j, core, rim, rich) {
    const cough = FIRE_NOW[0], toil = FIRE_NOW[1], heave = FIRE_NOW[2], t = c.t, z = j.p[2]; if (j.small && c.power < 0.3) { spot(off(c, j.p, 0), j.r * 1.6, 1, rim, 0.5, null, 0, 0, 0.02); return; } const pw = c.power + c.push * 0.55 + toil * 0.55, l = (0.13 + 0.23 * pw) * (0.8 + 2.6 * j.r) * cough * heave * (1 + 0.07 * sin(t * 31 + z * 40)); if (rich) spot(off(c, j.p, -l * 0.2), j.r * (2.6 + 2.4 * pw), 1, rim, (0.34 + 0.24 * pw) * cough, null, 0, 0, -0.1); beam(off(c, j.p, 0.012), off(c, j.p, -l), j.r * (1.75 + 0.6 * pw + 0.2 * c.push), 0, core, 1, rim, c.push, z * 13 + t, 0); if (rich) spot(off(c, j.p, -0.01), j.r * 1.25, 1, core, 0.55 * cough, null, 0, 0, 0.01);
  }
  // f: how far the flash has gone, 0..1. Returns how far the gun has jumped back. The brightest of several lights the hull.
  function shot(c, type, f, muz) {
    const first = fxN, n = 1 - f, glare = c.glare, F = n > c.flash[3] ? c.flash : DIM, many = muz.length; let kick;
    if (type === 'laser') { F[0] = glare[0]; F[1] = glare[1]; F[2] = glare[2]; F[3] = n; kick = 0.012 * n; for (const p of muz) { beam(off(c, p, 0), off(c, p, 0.16 + 0.36 * f), 0.024, 5, glare, sqrt(n), null, 0, 0, 0.05); spot(off(c, p, 0), 0.105 + 0.03 * n, 2, glare, sqrt(n), null, 0, 0, 0.06); spot(off(c, p, 0), 0.13, 1, glare, 0.55 * n, null, 0, 0, 0.05); } }
    else if (type === 'cannon') { F[0] = 1; F[1] = 0.62; F[2] = 0.22; F[3] = pow(n, 1.6); kick = 0.045 * pow(n, 2) * min(1, f * 12); const big = many === 1 ? 1.5 : 1; for (let i = 0; i < many; i++) { const p = muz[i]; spot(off(c, p, 0.05 + 0.12 * f), (0.07 + 0.07 * f) * big, 4, POWDER, 0.75 * n, null, 0, i * 3 + f * 2, 0.04); beam(off(c, p, 0), off(c, p, (0.1 + 0.12 * sqrt(f)) * big), 0.05 * big * n, 5, AMBER, pow(n, 1.5), null, 0, 0, 0.05); spot(off(c, p, 0.03 + 0.03 * f), 0.105 * big, 3, WHITEHOT, 1, FIRE, f, i * 7 + f * 2, 0.06); spot(off(c, p, 0.02), 0.17 * big, 1, GLOWING, 0.6 * n, null, 0, 0, 0.05); } }
    else { F[0] = 1; F[1] = 0.7; F[2] = 0.35; F[3] = n * 0.8; kick = 0.02 * pow(n, 3); for (let i = 0; i < many; i++) { if (many > 2 && i % 2) continue; const p = muz[i], x = 0.02 + 0.55 * f * f + 0.05 * f; for (let j = 0; j < 5; j++) { const h = max(0, f - j * 0.09), e = 0.02 + 0.55 * h * h + 0.05 * h; if (h > 0) spot(off(c, p, e - 0.07), 0.03 + 0.045 * (f - h) * 3, 4, TRAIL, 0.55 * n, TRAILB, max(0, 0.6 - j * 0.3), j * 4 + i + f, 0.02); } beam(off(c, p, x), off(c, p, x - 0.12), 0.032, 0, WHITEHOT, min(1, n * 2), PLUME, 0.5, c.t + i, 0.05); spot(off(c, p, 0), 0.12, 1, LAUNCH, 0.7 * n * n, null, 0, 0, 0.04); beam(off(c, p, x - 0.12), off(c, p, x + 0.055), 0.013, 4, SHELL, min(1, n * 3), null, 0, 1.7, 0.06); } }
    const big = clamp(44 / c.width, 1, 1.8); if (big > 1) for (let i = first; i < fxN; i++) { const q = FX[i]; q.w *= big; q.ax *= big; q.ay *= big; }   // a drone's shot must still be seen
    return kick;
  }

  const FXA = [['position', 3], ['aQ', 4], ['aA', 4], ['aB', 4]];
  const QUAD = [0, -1, 1, -1, 1, 1, 0, 1];
  function flushEffects(g) {
    if (fxN > g.fxN) { const n = g.fxN = max(128, ceil(fxN * 1.5)), old = g.fxMesh.geometry, geo = new THREE.BufferGeometry(), ix = new Uint32Array(n * 6); for (let i = 0; i < n; i++) ix.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); for (const [k, w] of FXA) { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * w), w); a.usage = 35048; geo.setAttribute(k, a); } geo.setIndex(new THREE.BufferAttribute(ix, 1)); g.fxMesh.geometry = geo; old.dispose(); }   // 35048 = DYNAMIC_DRAW
    const at = g.fxMesh.geometry.attributes, P = at.position && at.position.array, Q = P && at.aQ.array, A = P && at.aA.array, B = P && at.aB.array; let v = 0;
    for (let n = 0; n < fxN; n++) {
      const q = FX[n], ax = q.ax, ay = q.ay, x = q.px, y = q.py, k = q.w / (sqrt(ax * ax + ay * ay) || 1), nx = -ay * k, ny = ax * k, C = q.A, D = q.B, c0 = C[0], c1 = C[1], c2 = C[2], c3 = q.a, d0 = D[0], d1 = D[1], d2 = D[2], d3 = q.b, z = q.z, type = q.type, seed = q.seed % 97, back = q.mid ? -1 : 0;
      for (let e = 0; e < 8; e += 2, v++) { const f = QUAD[e] ? 1 : back, w = QUAD[e + 1], i = v * 3, j = v * 4; P[i] = x + ax * f + nx * w; P[i + 1] = y + ay * f + ny * w; P[i + 2] = z; Q[j] = f; Q[j + 1] = w; Q[j + 2] = type; Q[j + 3] = seed; A[j] = c0; A[j + 1] = c1; A[j + 2] = c2; A[j + 3] = c3; B[j] = d0; B[j + 1] = d1; B[j + 2] = d2; B[j + 3] = d3; }
    }
    if (P) { for (const [k, w] of FXA) { const a = at[k]; a.clearUpdateRanges(); a.addUpdateRange(0, v * w); a.needsUpdate = true; } g.fxMesh.geometry.setDrawRange(0, fxN * 6); } g.fxMesh.visible = fxN > 0;
  }

  // One ship's numbers for the shaders, once a frame; its two or three draws share them. The layout is in SHIP.
  function load(o, g) {
    const p = o.ship, c = o.c, m = c.m, e = c.centre, v = o.eye, J = c.jetColour, F = c.flash, H = c.hitAt, w = SIDE[c.side].rim, sore = g.sore;
    for (let i = 0; i < 3; i++) { p[i] = m[i]; p[4 + i] = m[3 + i]; p[8 + i] = m[6 + i]; p[24 + i] = e[i]; p[28 + i] = v[i]; p[32 + i] = J[i]; p[44 + i] = w[i]; }
    for (let i = 0; i < 4; i++) { p[12 + i] = g.ball[i]; p[16 + i] = o.sh[i]; p[20 + i] = o.cell[i]; p[36 + i] = F[i]; p[40 + i] = H[i]; }
    for (let i = 0; i < 5; i++) { p[48 + i * 4] = sore[i * 3]; p[49 + i * 4] = sore[i * 3 + 1]; p[50 + i * 4] = sore[i * 3 + 2]; }
    p[3] = c.flat ? SHEAR : 0; p[7] = c.kick; p[11] = o.px; p[27] = c.t; p[31] = c.live; p[35] = c.shield * c.shield; p[47] = c.far; p[51] = c.damage;
    p[55] = p[59] = p[63] = p[67] = 0; for (const f of c.fits) if (f.age < 1) p[55 + f.i * 4] = 1 + f.kick;
  }
  function slot(g, i) {
    if (g.pool[i]) return g.pool[i]; const o = g.pool[i] = { cell: [0, 0, 1, 0], sh: [0, 0, 1, 0], ship: new Float32Array(68), eye: FLATEYE }, mesh = (m, order) => { const q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; q.onBeforeRender = (r, s, c, geo, mat) => { gpu.u.uShip.value = o.ship; mat.uniformsNeedUpdate = true; }; g.scene.add(q); return q; };
    o.hull = mesh(g.lit, 1); o.bubble = mesh(g.veil, 2); return o;
  }

  // ── what a frame may cost ───────────────────────────────────────────────
  // Everything that can be turned down, in one place; render() and the game's flight view read it every frame.
  const DETAIL = {
    small: 8,          // px of frame width below which the game draws the old picture instead
    close: 440,        // device px of frame width from which the finer mesh is used
    shadows: true,     // the shadow of each ship on itself: one more pass over all of them
    effects: true,     // smoke and glow; flames, muzzle flashes and shields always draw
    far: [20, 46],     // px of frame width: below the second a ship starts to be lit up against the dark, at the first it is so in full
    pixels: 2.4e6,     // most device pixels one frame of ships may take, at 36 bytes each on the GPU: more, and all draw coarser
    places: { pixels: 1.8e6, every: 1 / 20, busy: 1 / 30 },   // stations and outposts: most device px of one picture; seconds between two of them, at rest and while something flashes
  };
  // Above the budget the detail goes down by itself, a step at a time, what is seen least first: 1 small ships lose smoke,
  // glow and shadow; 2 shadows; 3 smoke of all, sparks and cells of beams and shields; 4, 5 coarser pictures. It never touches
  // a ship that is marked first: the player's. pace() is told what each frame took; level() reads the step, level(n) holds it
  // at n, level(null) lets go. Down when a third of a window of frames is late or over the budget. Up after some seconds
  // with room to spare; a step up that did not last makes the next wait twice as long, so it cannot swing to and fro.
  const PACE = { budget: 8, frame: 1000 / 60, window: 30, small: 60, wait: 4, most: 64 }, COARSE = [1, 1, 1, 1, 0.72, 0.5];   // ms, ms, frames, device px of half a ship, s, s
  let step = 0, held = false, frames = 0, heavy = 0, late = 0, tight = 0, spent = 0, calm = 0, rest = PACE.wait, risen = 1e9, fell = 0, usual = Infinity;
  let worked = 0;
  const quiet = () => worked < PACE.budget / 2;                      // the last frame left room for work that can wait
  const plain = (c, S) => step > 0 && !c.first && S < PACE.small;
  function level(n) { if (n !== undefined) { held = n !== null; step = held ? clamp(n, 0, COARSE.length - 1) : 0; } return step; }
  // cpu: ms of work; gap: ms since the frame before; flying: ships were drawn, so detail matters.
  function pace(cpu, gap, flying) {
    worked = cpu;
    if (gap > 250) { frames = heavy = late = tight = spent = 0; return; }     // the page was asleep
    const due = max(PACE.frame, usual); frames++; spent += gap; if (cpu > PACE.budget) heavy++; if (gap > due * 1.4) late++; if (cpu > PACE.budget * 0.75 || gap > due * 1.4) tight++;
    if (frames < PACE.window) return; const mean = spent / frames, over = max(heavy, late) > frames / 3, easy = tight < frames / 10, only = late > frames / 3 && heavy <= frames / 3, secs = spent / 1000; frames = heavy = late = tight = spent = 0;
    usual = min(usual, mean); if (held) return; risen += secs; fell += secs; calm = easy ? calm + secs : 0; if (fell > PACE.most * 2) rest = PACE.wait;
    if (over && flying) { if (step < COARSE.length - 1) { if (risen < 8) rest = min(PACE.most, rest * 2); risen = 1e9; fell = 0; step++; } else if (only) usual = mean; }   // nothing left to give and little work: the screen itself is this slow
    else if (step && calm >= rest) { step--; calm = 0; risen = 0; }
  }
  const FLATEYE = norm([0, -SHEAR, 1]), cellPool = [], cells = [], crew = [], taller = (a, b) => b.h - a.h; const BOX = new Float64Array(4);   // of the ship being measured: left, right, top, bottom
  const grow = (x, y, r) => { if (x - r < BOX[0]) BOX[0] = x - r; if (x + r > BOX[1]) BOX[1] = x + r; if (y - r < BOX[2]) BOX[2] = y - r; if (y + r > BOX[3]) BOX[3] = y + r; };
  // How big one ship's part of the picture is, with its flames and shield.
  function measure(q, c, scale) {
    // Seen aslant, a hull turns round its own middle: its guns do not shift it on its stand.
    const S = c.width / 2 * scale, close = c.close !== undefined ? c.close : c.width * scale >= DETAIL.close, m = outfit(c, close), k = c.flat ? SHEAR : 0; c.turnMatrix(); if (c.flat) c.centre.fill(0); else { const h = hasGuns(c.def) ? prepare(c.def.id, close) : m; c.centre[0] = (h.lo[0] + h.hi[0]) / 2; c.centre[1] = (h.lo[1] + h.hi[1]) / 2; c.centre[2] = 0; } q.from = fxN; effects(c, m, S); q.upto = fxN;
    const lo = m.lo, hi = m.hi, pad = c.shield > 0.01 ? 0.09 : 0; BOX[0] = BOX[1] = BOX[2] = BOX[3] = 0;
    if (c.persp) for (let i = 0; i < 8; i++) { eyeK = k; eyeS = S; const p = to(c, i & 1 ? hi[0] + pad : lo[0] - pad, i & 2 ? hi[1] + pad : lo[1] - pad, i & 4 ? hi[2] + pad : lo[2] - pad); grow(p[0], p[1], 2); }
    else { let x = 0, y = 0, X = 2, Y = 2; const t = c.m, o = c.centre; for (let i = 0; i < 3; i++) { const a = t[i * 3] * S, b = (t[i * 3 + 1] + k * t[i * 3 + 2]) * S, h = (hi[i] - lo[i]) / 2 + pad, d = (hi[i] + lo[i]) / 2 - o[i]; x += a * d; y += b * d; X += abs(a) * h; Y += abs(b) * h; } BOX[0] = min(0, x - X); BOX[1] = max(0, x + X); BOX[2] = min(0, y - Y); BOX[3] = max(0, y + Y); }
    for (let i = q.from; i < q.upto; i++) { const e = FX[i]; grow(e.x, e.y, e.w); if (!e.mid) grow(e.x + e.ax, e.y + e.ay, e.w); } const x0 = floor(BOX[0]) - 1, y1 = ceil(BOX[3]) + 1; q.c = c; q.g = m; q.close = close; q.S = S; q.ox = -x0; q.oy = y1; q.w = ceil(BOX[1]) - x0 + 2; q.h = y1 - floor(BOX[2]) + 2; q.x = q.y = 0; q.scale = scale; return q;
  }
  function render(list, scale = 1) {
    const g = open(); if (!g) return false; crew.length = 0; for (const c of list) if (c) { crew.push(c); if (c.lines.length) { c.route(); for (const o of c.lines) crew.push(o.claw); } } let W, H;
    for (;;) {                                                       // smaller until it fits a phone's texture limit
      cells.length = fxN = 0; let area = 0, wide = 1; for (let i = 0; i < crew.length; i++) { const q = measure(cellPool[i] || (cellPool[i] = {}), crew[i], crew[i].first ? scale : scale * COARSE[step]); cells.push(q); area += q.w * q.h; wide = max(wide, q.w); } cells.sort(taller);
      wide = max(ceil(sqrt(area) * 1.12), wide); let x = 0, y = 0, row = 0; W = H = 1; for (const q of cells) { if (x + q.w > wide && x > 0) { x = 0; y += row; row = 0; } q.x = x; q.y = y; x += q.w; row = max(row, q.h); W = max(W, x); H = max(H, y + row); } if (max(W, H) <= 4096) break; scale *= 0.8;
    }
    const cv = g.canvas; if (cv.width < W || cv.height < H) g.r.setSize(max(cv.width, W + 63 & ~63), max(cv.height, H + 63 & ~63), false); if (g.copy.width < W || g.copy.height < H) { g.copy.width = max(g.copy.width, W + 63 & ~63); g.copy.height = max(g.copy.height, H + 63 & ~63); }
    // sz: side of one shadow square as a part of the map, no finer than the ships are drawn
    const n = max(1, ceil(sqrt(cells.length))); let most = 96; for (const q of cells) most = max(most, 2.8 * q.S); const sz = min(1 / n, 0.5, most / SHADOW); g.u.uAtlas.value[0] = W; g.u.uAtlas.value[1] = H;
    for (let i = 0; i < cells.length; i++) {
      const q = cells[i], o = slot(g, i), c = q.c, a = o.cell, h = o.sh; o.c = c; a[0] = q.x + q.ox; a[1] = H - q.y - q.oy; a[2] = q.S; a[3] = c.persp; h[0] = (i % n * 2 + 1) * sz - 1; h[1] = (floor(i / n) * 2 + 1) * sz - 1; h[2] = sz * 0.985; o.eye = c.flat ? FLATEYE : ID.Z; o.px = 1 / q.S; load(o, q.g);
      o.hull.geometry = q.g.geo; o.hull.material = q.close ? g.lit : g.far; o.hull.visible = true;
      o.bubble.geometry = q.g.bubble; o.bubble.visible = false; for (let k = q.from; k < q.upto; k++) { const e = FX[k]; e.px = e.x + a[0]; e.py = e.y + a[1]; } c.cell = q;
    }
    for (let i = cells.length; i < g.pool.length; i++) { const o = g.pool[i]; o.hull.visible = o.bubble.visible = false; } flushEffects(g);
    const { r } = g, fx = g.fxMesh.visible; g.fxMesh.visible = false; g.scene.overrideMaterial = g.deep; const side = ceil(n * sz * SHADOW); g.rt.scissor.set(0, 0, side, side); g.rt.scissorTest = true; r.setRenderTarget(g.rt); r.clear(); if (DETAIL.shadows) { for (let i = 0; i < cells.length; i++) { const q = cells[i]; g.pool[i].hull.visible = q.c.first || step < 2 && !plain(q.c, q.S); } r.render(g.scene, g.cam); }
    for (let i = 0; i < cells.length; i++) { const o = g.pool[i], c = cells[i].c; o.hull.visible = true; o.bubble.visible = c.shield > 0.01 && (step < 3 || c.first); } g.fxMesh.visible = fx; g.scene.overrideMaterial = null; r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, cv.width, cv.height); r.clear(); r.setViewport(0, cv.height - H, W, H); r.render(g.scene, g.cam);
    if (!CharRig.available()) return false; g.ctx.clearRect(0, 0, W + 2, H + 2); g.ctx.drawImage(cv, 0, 0, W, H, 0, 0, W, H); g.frame++; for (const q of cells) q.c.frame = g.frame; g.size[0] = W; g.size[1] = H; return true;
  }
  const memory = () => { const g = gpu; let worn = 0; for (const q of outfits.values()) worn += q.bytes; return { mesh: hulls.bytes() + worn, shadow: g ? SHADOW * SHADOW * 3 : 0, canvas: g ? g.canvas.width * g.canvas.height * 4 * 9 : 0, copy: g ? g.copy.width * g.copy.height * 4 : 0, atlas: g ? g.size : null }; };   // canvas: 4x colour and depth, plus the resolved picture
  // What station_rig.js shares with the ships: view and light, shaders, mesh store, and the flat pictures of light and smoke.
  const shared = { SHEAR, KEY, LU, LV, VERT, VERT_D, FRAG, VERT_S, FRAG_S, VERT_F, FRAG_F, store, flushEffects, to, spot, beam, FX, begin(k, S) { fxN = 0; eyeK = k; eyeS = S; }, count: () => fxN };
  return { available, create: (id, o) => new Ship(id, o), prepare, prepareStep, ready, keep, trim, render, release, aura, pace, level, quiet, sculpt, memory, fitting, wears: fn => { worn = fn; }, shared, DETAIL, SHIPS, FAMILIES, FITTINGS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ShipRig;
