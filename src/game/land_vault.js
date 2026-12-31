// land_vault.js — the Warden vault under the turned camera: its hall as an area of land_areas.js, and the ring of stones that turns in
// it. The models, the ring's measures and what each world has let into it are landmark_rig.js's; the rules are overworld.js's.
//
//   area(K, key, id, way)     the hall, one for each world
//   jobs(plan, key)           what parts() needs, picture by picture, for the dark while one comes in
//                             (def.panel: where Selene's panel stands, which overworld.js puts there dark or lit)
//   MID                       the middle of the ring, tiles
//   parts(plan, key, S, v)    what is drawn there anew with every picture, to sort among the people: [{ pic, x, y, up }], px on the floor and
//                             units over it. v: { turn, t, own: the ring lies on the plinth, found: [is each of the six in the wall] }
const LandVault = (() => {
  'use strict';
  const W = 16, H = 17, MID = [8, 9], { TILE: T, UNIT } = HallView, WALL = 2.5 * T;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  function area(K, key, id, way) {
    const slab = key === 'selene', rows = range(H, y => range(W, x => (x > 1 && x < 14 && y > 1 && y < 15) || (y === 15 && (x === 7 || x === 8)) ? '.' : '#').join(''));
    return { id, name: K.name, world: key, earth: key + '_cave', cave: 1, ikind: 'vault', vault: 1, fleeting: 1, panel: slab && [5, 3], at: [0, 0], top: 0, seed: 3, w: W, h: H, rim: 4, sight: [0, 0, W, H], walls: 'stone', stairs: [], streams: [], paths: [['stone', H, [0, 8], [W, 8]]], rows, start: { x: 7, y: 13 }, outlook: [...MID, 9, 0.8, 0], woods: [],
      things: [['sill', 7, 15], ['vault_track', 3, 13], ['vault_wall', 2, 2], ['vault_plinth', 7, 9], ...[[2, 4], [13, 4], [2, 14], [13, 14]].map(([x, y]) => ['torch', x, y])],
      ways: { out: { at: [7, 15, 8, 15], ...way, out: [7, 13] } } };
  }
  function parts(plan, key, S, { turn, t, own, found }) {
    const view = LandRig.VIEWS[0], [mx, my] = MID.map(v => v * T), ring = (k, size) => LandmarkRig.relic(k, S, size, view), out = LandmarkRig.ringBlocks(key, S, turn, view).map(b => ({ pic: b, x: mx + b.x, y: my + b.y, up: 0 })), slab = key === 'selene', at = LandmarkRig.ROOM[slab ? 'socketsAt' : 'nichesAt'];
    LandmarkRig.SETS.forEach((k, i) => { if (found[i]) out.push({ pic: ring(k, 40), x: mx + at[i][0] * UNIT, y: WALL + (slab ? T : 0) + 0.2 * UNIT, up: at[i][1], back: 1 }); });
    if (own) out.push({ pic: ring(key, 50), x: mx, y: my + 1, up: 1.15 + Math.sin(t * 2) * 0.03 }); return out;
  }
  // Every picture of those, ahead of time: [S => ...].
  const jobs = (plan, key) => LandmarkRig.vaultParts(key).filter(id => /_block_|_relic$|_panel_lit$/.test(id)).map(id => S => { const view = LandRig.VIEWS[0], p = id.endsWith('relic') ? null : BldgRig.picture(LandmarkRig.VAULT[id], S, view); if (p) plan.kept.push(p); else if (id.endsWith('relic')) for (const k of LandmarkRig.SETS) LandmarkRig.relic(k, S, k === key ? 50 : 40, view); });
  return { area, parts, jobs, MID };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LandVault;
