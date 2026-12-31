// hall_view.js — how the floor of a hall or of open land lies on the screen. One object holds it, and whatever draws, taps, picks,
// sorts, steers or throws a shadow asks that object. Walking itself (grid, collision, paths) is flat and knows nothing of it.
//
//   turned   one true camera, 30 degrees above the horizon, the floor turned by 45: a square tile is a diamond, twice as wide as high.
//            Used by hall_rig.js (the halls of a station) and land_rig.js (open land). Every other room hangs upright and needs no view
//
// Three spaces: the floor (x, y in px, a tile is 48), the scene (units, [right along x, up, along y], a grown-up is 1 tall) and
// the picture (px, y down, from the floor's corner 0, 0).
//   to(x, y, h), from(X, Y, h)   floor to picture and back; h: how high the spot lies, in units
//   place(x, y, h), px(p)        floor to scene, scene to picture
//   right, up, eye               the camera, in the scene; eye points to the viewer
//   depth(x, y)                  larger is nearer to the viewer
//   steer(ax, ay)                a push on the screen as a push on the floor, just as strong
//   bearing(dx, dy, straight)    'north', 'southwest' ...: of the module itself
//   facing(a), step(dx, dy)      a direction and a stretch of the way on the floor, as the figures of CharRig want them
const HallView = (() => {
  'use strict';
  const { sin, cos, hypot, PI } = Math, { TILE, UNIT } = BldgRig, U = TILE / UNIT;
  const turned = (() => {
    const pitch = PI / 6, yaw = PI / 4, c = cos(yaw), s = sin(yaw), P = sin(pitch), Q = cos(pitch), right = [c, 0, -s], up = [-s * P, Q, -c * P], eye = [s * Q, P, c * Q], a = right[0], b = -up[0], k = up[1] * UNIT;   // a right and b down for each px along x; k up for each unit of height
    return {
      pitch, right, up, eye, body: pitch, px: p => ({ x: (p[0] * right[0] + p[2] * right[2]) * UNIT, y: -(p[0] * up[0] + p[1] * up[1] + p[2] * up[2]) * UNIT }),
      to: (x, y, h = 0) => ({ x: (x - y) * a, y: (x + y) * b - h * k }),
      from(X, Y, h = 0) { const d = X / a, s = (Y + h * k) / b; return { x: (s + d) / 2, y: (s - d) / 2 }; },
      place: (x, y, h = 0) => [x / UNIT, h, y / UNIT], depth: (x, y) => x + y,
      steer(ax, ay) { const d = ax / a, s = ay / b, x = (s + d) / 2, y = (s - d) / 2, l = hypot(x, y), m = hypot(ax, ay); return l ? [x / l * m, y / l * m] : [0, 0]; },
      facing: t => t + yaw, step: (dx, dy) => [(dx - dy) * a, (dx + dy) * a],
    };
  })();

  // The view of one floor: rise(x, y) tells how high it lies at a spot, up to `top`; what lies below 0 is seen there but not tapped. see() and spot() are to() and from() on it.
  function floor(V, rise, top) {
    const N = 24, at = (x, y) => rise(x + 1e-6, y + 1e-6), off = (X, Y, h) => { const p = V.from(X, Y, h); return at(p.x, p.y) - h; };   // a hair further in: a spot on an edge belongs to the tile behind it, whatever the rounding
    return {
      see: (x, y) => V.to(x, y, at(x, y)),
      spot(X, Y) {                                                   // the highest floor that is drawn there
        if (!top) return V.from(X, Y); if (off(X, Y, top) > -1e-6) return V.from(X, Y, top); let hi = top;
        for (let i = N - 1; i >= 0; i--) { let lo = top * i / N; if (off(X, Y, lo) < 0) { hi = lo; continue; } for (let j = 0; j < 24; j++) { const m = (lo + hi) / 2; if (off(X, Y, m) < 0) hi = m; else lo = m; } if (Math.abs(off(X, Y, lo)) < 0.01) return V.from(X, Y, lo); hi = top * i / N; }
        return V.from(X, Y, 0);
      },
    };
  }
  // Which way something lies, dx and dy tiles off, as the picture and the map show it: north is up the screen.
  const bearing = (dx, dy, straight) => { const x = straight ? dx : dx - dy, y = straight ? dy : dx + dy; return (Math.abs(y) > Math.abs(x) * 0.4 ? (y < 0 ? 'north' : 'south') : '') + (Math.abs(x) > Math.abs(y) * 0.4 ? (x < 0 ? 'west' : 'east') : ''); };
  return { turned, floor, bearing, U, UNIT, TILE };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HallView;
