/*=== HARNESS:DRONE_PILOT ====================================================*/
// One flight system for every player drone. A behaviour (wing, tank, attack, retreat, beside, guard, screen, park,
// lane, follow) says where a drone should be and how fast that place moves; steer() flies it there with limited
// turn rate and acceleration, so no role can snap, jitter or slide sideways. A new behaviour is one small function
// that returns aim(...).
//
// Two kinds of drone:
//   free    the wing and outpost guards. The pilot moves d.x, d.y, d.vx, d.vy: combat reads those.
//   record  trade runs, freighters, reinforcements, search and destroy. The rules move d.x, d.y by the clock; the pilot flies a visible
//           path beside that record and never writes to it. Off screen it costs nothing: the drone is put on its path.
// A drone that goes from record to free duty flies on from where it was seen. If anything else moves a free drone
// (dock, respawn, battle bounds), the pilot takes that over.
//
// For the renderer, in every role, also for drones the pilot does not fly (a battle opponent's):
//   const v = DronePilot.view(d)
//   v.x, v.y      world place to draw; DronePilot.screen(GAME, d, out) puts the place on screen into out
//   v.heading     nose, screen angle, y down     v.bank    radians, as ShipRig banks (use with auto = false)
//   v.thrust, v.boost, v.damage, v.shield        0..1
//   v.shots, v.shotKind                          shots counts up on each shot: laser, cannon, missile (ShipRig.fire)
//   v.hits, v.hitAngle                           hits counts up on each hit taken (ShipRig.hit)
//   v.cls, v.tier, v.loadout                     'attack', 'tank' or 'repair', 0..2, the fitted modules
//   v.model                                      the ShipRig id, 'drone_repair_t1'; put v.loadout on it with fit()
//   v.mend                                       null, or the beam it holds now (game/drone_mend.js): { to, ship, hull,
//                                                shield, rate }. From v.x, v.y to the friend `to`: the ship when `ship`,
//                                                else a drone with a view of its own. hull, shield: which beams are on.
//   The view and the beam are the same objects every frame: read them, do not keep them.
// Flight state lives beside the drones, never on them, so nothing of it is saved.
const DronePilot = (() => {
  const { sin, cos, abs, min, max, atan2, sqrt, exp, ceil, sign, PI } = Math, hypot = (x, y) => sqrt(x * x + y * y);   // Math.hypot is slow and makes garbage
  const STEP = 1 / 60;            // longest physics step; a longer frame is flown in several
  const LIMIT = {
    turn: 4.2,                    // rad/s, nose
    veer: 3.6,                    // rad/s, flight path
    grip: 1500,                   // u/s² sideways: at speed this, not veer, limits the turn
    acc: 760, brake: 900,         // u/s² along the path
    hover: 50,                    // u/s: below this a drone may drift on its small jets, above it flies nose first
    hook: 95,                     // u/s kept up through an about-turn, so it is a tight loop and not a stop
  };
  const RING = { r: 130, rate: 0.5, clear: 104 };   // guards' orbit round an outpost (deck art reaches about 90)
  const PAD_R = 46, STATION_PAD_R = 150;
  const RAMP_S = 3;               // seconds a run takes to get up to speed, and to slow down again
  const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const ease = (from, to, rate, dt) => from + (to - from) * (1 - exp(-rate * dt));

  const bodies = new WeakMap(), wings = new WeakMap(), decks = new WeakMap();
  let live = [], now = 0;         // drones flown lately, and the game time: they keep clear of one another
  const others = b => live.filter(q => q !== b && abs(q.seen - now) < 0.3);

  // ---- flight state ---------------------------------------------------------
  function body(d) {
    let b = bodies.get(d);
    // Every field a drone can come to have is named here, so that all of them have one form: the browser reads numbers
    // from objects of many forms by making a new one each time, and every drone looks at every other.
    if (!b) bodies.set(d, b = { d, x: d.x, y: d.y, vx: d.vx || 0, vy: d.vy || 0, h: 0, spin: 0, bank: 0, roll: 0,
      thrust: 0, boost: 0, gx: d.x, gy: d.y, fresh: true, record: false, rx: d.x, ry: d.y, seen: -1, clock: 0,
      plane: 0, ride: 0, weave: 0, pool: (d.hp || 0) + (d.shield || 0), shots: 0, shotKind: "laser", hits: 0, hitAngle: 0,
      still: false, moved: false, side: 0, sideAt: null, sideT: 0, hook: 0, leg: null, shipKeep: null, foeKeep: null, foeId: null, eight: 0, eightAt: -9, quarter: 0, base: 0,
      mate: null, mateAt: 0, mateRun: 0, mateSide: 0, fireSide: 0, towSide1: 0, towSide2: 0, towSide3: 0, towSide4: 0, towSide5: 0, towSide6: 0, towSide7: 0, towSide8: 0, lookT: null, view: null });
    return b;
  }
  function put(b, x, y, h, vx, vy) {
    b.x = x; b.y = y; b.vx = vx || 0; b.vy = vy || 0; b.h = h || 0; b.spin = b.bank = b.roll = 0; b.fresh = false;
  }
  function out(b) { const d = b.d; d.x = b.rx = b.x; d.y = b.ry = b.y; d.vx = b.vx; d.vy = b.vy; }
  // Role changes made at a dock: start the drone at this place. moor: the same for the seen drone only, before a run.
  function moor(d, x, y, h) { const b = body(d); put(b, x, y, h); b.record = true; b.leg = b.mate = null; return b; }
  function place(d, x, y, h) { const b = moor(d, x, y, h); b.record = false; out(b); }
  // Free drones: take over what others wrote. False = it has no place yet, the behaviour gives one.
  function takeOver(b) {
    const d = b.d;
    if (b.record && !b.fresh) { b.record = false; out(b); return true; }
    b.record = false;
    if (d.x !== b.rx || d.y !== b.ry) {
      if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) return false;
      b.x = d.x; b.y = d.y; b.moved = true;
    }
    b.vx = d.vx || 0; b.vy = d.vy || 0;
    return !b.fresh;
  }
  const onScreen = (s, x, y) => !s.docked && !s.onPlanet
    && hypot(x - s.cam.x, y - s.cam.y) < max(CONFIG.W, CONFIG.H) * 0.6 / s.cam.zoom + 300;

  // ---- the steering core ------------------------------------------------------
  // The place to be, its speed and acceleration. face: nose while hovering. keep: circles to fly round.
  const aim = (x, y, vx, vy, o) => Object.assign({ x, y, vx: vx || 0, vy: vy || 0, ax: 0, ay: 0, cap: FLEET.maxSpeed,
    face: null, push: 0, keep: null, turn: LIMIT.turn, apart: true, plane: 0, ride: 0, still: false }, o);

  // Way round a circle to the goal: returns the point to head for and the length of the way.
  function around(b, g, tx, ty, o) {
    const cx = o.x - b.x, cy = o.y - b.y, D = hypot(cx, cy) || 1, L = hypot(tx, ty) || 1;
    if (hypot(g.x - o.x, g.y - o.y) < o.r) return null;
    const along = (cx * tx + cy * ty) / L, off = (tx * cy - ty * cx) / L;        // off > 0: circle lies clockwise of the way
    if (D > o.r && (along <= 0 || along >= L + o.r || abs(off) >= o.r)) return null;
    const side = b.side && b.sideAt === o ? b.side : (off > 0 ? -1 : 1);
    b.side = side; b.sideAt = o; b.sideT = 0.4;
    const half = D > o.r ? Math.asin(min(1, o.r / D)) : PI / 2 + min(0.9, (o.r - D) / o.r * 2.5);
    const a = atan2(cy, cx) + side * (half + 0.05), len = max(30, sqrt(max(0, D * D - o.r * o.r)));
    return { x: cos(a) * len, y: sin(a) * len, far: len + hypot(g.x - b.x - cos(a) * len, g.y - b.y - sin(a) * len) };
  }

  // Speed to add so that drones on crossing paths miss each other. World velocities, both sides give way.
  const PUSH = [0.5, 0.5];
  function apart(b) {
    let px = 0, py = 0;
    for (const q of live) {
      if (q === b || q.still || abs(q.seen - now) >= 0.3) continue;
      let rx = b.x - q.x, ry = b.y - q.y, d = rx * rx + ry * ry;   // every drone looks at every other
      if (d > 67600) continue; d = sqrt(d);
      if (d < 0.5) { const a = (b.d.id || 0) * 2.4; rx = cos(a); ry = sin(a); d = 1; }
      if (d < 54) { const k = (54 - d) * 5 / d; px += rx * k; py += ry * k; }
      const wx = b.vx - q.vx, wy = b.vy - q.vy, w2 = wx * wx + wy * wy;
      const t = w2 > 100 ? -(rx * wx + ry * wy) / w2 : 0;
      if (t > 0 && t < 0.9) {
        let mx = rx + wx * t, my = ry + wy * t, m = sqrt(mx * mx + my * my);
        if (m < 46) {
          if (m < 3) { const w = sqrt(w2), f = 1; mx = -wy / w * f; my = wx / w * f; m = 1; }   // head on: both keep right
          const k = (46 - min(46, m)) * 3.4 * (1 - t / 0.9) / m; px += mx * k; py += my * k;
        }
      }
    }
    const p = sqrt(px * px + py * py), top = 130, k = p > top ? top / p : 1; PUSH[0] = px * k; PUSH[1] = py * k; return PUSH;
  }

  function steer(b, g, h) {
    b.gx = g.x; b.gy = g.y;
    let tx = g.x - b.x, ty = g.y - b.y, far = hypot(tx, ty);
    if ((b.sideT -= h) <= 0) b.side = 0;
    if (g.keep) for (const o of g.keep) { const w = around(b, g, tx, ty, o); if (w) { tx = w.x; ty = w.y; far = w.far; break; } }
    const acc = LIMIT.acc + g.push, brake = LIMIT.brake + g.push, grip = LIMIT.grip + g.push;
    // speed wanted: that of the place, plus closing speed that can still be braked off in time
    const tl = hypot(tx, ty) || 1, close = min(far * 3.4, sqrt(2 * brake * 0.55 * far));
    let wx = g.vx + g.ax * 0.14 + tx / tl * close, wy = g.vy + g.ay * 0.14 + ty / tl * close;
    if (g.apart) { const p = apart(b); wx += p[0]; wy += p[1]; }
    let want = hypot(wx, wy);
    if (want > g.cap) { wx *= g.cap / want; wy *= g.cap / want; want = g.cap; }

    let sp = hypot(b.vx, b.vy), gain = 0, veer = 0;
    if (sp >= LIMIT.hover) {                                   // flying: turn the path, change the speed
      const dir = atan2(b.vy, b.vx); let off = wrap(atan2(wy, wx) - dir), goal = want * max(0, cos(off));
      const top = min(LIMIT.veer, grip / sp);
      if (abs(off) > 1.25 && want > LIMIT.hook) {              // about-turn: a hook, all the way to one side
        const k = g.keep && g.keep[0], close = k && hypot(b.x - k.x, b.y - k.y) < k.r + 120;    // away from ship or deck
        b.hook = b.hook || (close ? sign((b.y - k.y) * b.vx - (b.x - k.x) * b.vy) : g.hook || sign(off)) || 1; off = b.hook * PI; goal = max(LIMIT.hook, min(sp, want, grip / LIMIT.veer));
      } else b.hook = 0;
      veer = clamp(off * 7, -top, top) * min(1, want / 30);
      gain = clamp((goal - sp) * 7, -brake, acc);
      sp = max(0, sp + gain * h); const a = dir + veer * h; b.vx = cos(a) * sp; b.vy = sin(a) * sp;
    } else {                                                   // hovering: small jets any way, more only nose first
      b.hook = 0;
      if (want > LIMIT.hover * 0.9 && abs(wrap(atan2(wy, wx) - b.h)) > 0.7) { const k = LIMIT.hover * 0.8 / want; wx *= k; wy *= k; }
      let ax = (wx - b.vx) * 7, ay = (wy - b.vy) * 7; const a = hypot(ax, ay), top = acc * 0.8;
      if (a > top) { ax *= top / a; ay *= top / a; }
      b.vx += ax * h; b.vy += ay * h; const n = hypot(b.vx, b.vy); gain = h > 0 ? (n - sp) / h : 0; sp = n;
    }
    b.x += b.vx * h; b.y += b.vy * h;

    // nose: along the path and a little into the turn; towards the way out when starting; g.face at rest
    let nx = b.vx, ny = b.vy; const slow = max(0, LIMIT.hover * 1.2 - sp);
    if (slow > 0) { const f = want > LIMIT.hover * 0.9 ? atan2(wy, wx) : g.face == null ? b.h : g.face; nx += cos(f) * slow; ny += sin(f) * slow; }
    const err = wrap(atan2(ny, nx) + veer * 0.06 - b.h), spin = clamp(err * 11, -g.turn, g.turn);
    b.spin += clamp(spin - b.spin, -60 * h, 60 * h); b.h = wrap(b.h + b.spin * h);

    const lean = clamp(b.spin * 0.24, -0.62, 0.62); b.roll += ((lean - b.bank) * 90 - b.roll * 15) * h; b.bank += b.roll * h;
    const burn = g.still && sp < 6 ? 0 : clamp(0.12 + 0.4 * min(1, sp / 320) + 0.6 * max(0, gain) / acc + 0.07 * abs(b.spin), 0, 1);
    b.thrust = ease(b.thrust, burn, 9, h);
    b.boost = ease(b.boost, far > 130 && gain > acc * 0.5 || sp > FLEET.maxSpeed * 1.2 && far > 90 && want > g.cap * 0.9 ? 1 : 0, 6, h);
    b.plane = ease(b.plane, g.plane, 3, h); b.ride = ease(b.ride, g.ride, 3, h);
    b.still = g.still && sp < 20; b.clock += h;
  }

  // Fly one drone for dt. goal(b, ago) gives aim() as it was `ago` seconds before the end of the frame.
  function fly(s, b, dt, goal) {
    dt = min(dt, 0.5); now = b.seen = s.t;
    if (!live.includes(b)) live = others(b).concat(b);
    const n = max(1, ceil(dt / STEP - 1e-3)), h = dt / n;
    for (let i = 1; i <= n; i++) steer(b, goal(b, dt - i * h), h);
    feel(s, b);
  }
  // a hit is any loss of shield or hull, whoever caused it
  function feel(s, b) {
    const d = b.d, pool = (d.hp || 0) + (d.shield || 0);
    if (pool < b.pool - 0.01) {
      let best = 1e9, a = b.h + PI;
      for (const f of s.aliens || []) { const q = hypot(f.x - b.x, f.y - b.y); if (q < best && f.state !== "DEAD") { best = q; a = atan2(f.y - b.y, f.x - b.x); } }
      b.hits++; b.hitAngle = a;
    }
    b.pool = pool;
  }

  // ---- escort wing --------------------------------------------------------------
  // Places in the ship's own frame, [to the right, behind], for 1 to 6 escorts. The rear row clears the hull:
  // ships with more deck slots are longer.
  function slot(n, i, cap) {
    const L = 80 + max(0, cap - 4) * 6, B = 74 + 9 * cap;
    const w = [[-L, 0], [L, 0], [0, B], [-1.75 * L, 60], [1.75 * L, 60], [0, B + 70]];
    if (n === 4) { w[2] = [0.62 * L, B]; w[3] = [-0.62 * L, B]; }
    return w[i] || [0, B];
  }
  // Tanks with nothing to stop yet: on point, side by side.
  const pointSlot = (n, i, cap) => { const x = (i - (n - 1) / 2) * 76; return [x, -(86 + 9 * cap) + abs(x) * 0.3]; };
  // The wing's own heading swings after the ship's at a pace its outermost drone can fly. The ship may spin on the
  // spot; the wing starts its turn at once, before the ship's course has changed.
  function wing(s, dt, n) {
    let w = wings.get(s);
    if (!w || hypot(s.x - w.x, s.y - w.y) > 1500) wings.set(s, w = { h: s.heading || 0, rate: 0, vx: s.vx, vy: s.vy, ax: 0, ay: 0, push: 0 });
    if (dt > 0) {
      const top = n > 4 ? 1.25 : n > 2 ? 1.7 : 2.2, k = min(dt, 0.1);
      w.rate = ease(w.rate, clamp(wrap((s.heading || 0) - w.h) * 4, -top, top), 9, k); w.h = wrap(w.h + w.rate * min(dt, 0.5));
      const ax = (s.vx - w.vx) / dt, ay = (s.vy - w.vy) / dt, a = hypot(ax, ay), c = a > 2600 ? 2600 / a : 1;
      w.ax = ease(w.ax, ax * c, 10, k); w.ay = ease(w.ay, ay * c, 10, k);
      w.push = max(min(a, 2600), ease(w.push, 0, 2, k));       // the wing may pull as hard as the ship just did
    }
    w.x = s.x; w.y = s.y; w.vx = s.vx; w.vy = s.vy;
    w.cap = max(FLEET.maxSpeed, hypot(s.vx, s.vy) * 1.25 + 200);                 // room above the ship's speed to catch up
    return w;
  }
  // Move a place out of the strip along a line (line of fire, tow line). It keeps to the side it is on.
  function clear(b, key, p, ax, ay, bx, by, gap) {
    const L = hypot(bx - ax, by - ay); if (L < 1) return;
    const ux = (bx - ax) / L, uy = (by - ay) / L, along = (p.x - ax) * ux + (p.y - ay) * uy, off = (p.x - ax) * -uy + (p.y - ay) * ux;
    if (along < -10 || along > L + 20) { b[key] = 0; return; }
    if (abs(off) >= gap + 14) { b[key] = 0; return; }
    if (!b[key]) b[key] = abs(off) > 4 ? sign(off) : (b.d.formationIdx || 0) % 2 ? 1 : -1;
    const add = b[key] * max(gap, off * b[key]) - off; p.x += -uy * add; p.y += ux * add;
  }
  // [right, behind] in the wing's frame to a moving place in the world
  function berth(s, w, off, ago) {
    const a = w.h - w.rate * ago + PI / 2, c = cos(a), n = sin(a), x = off[0] * c - off[1] * n, y = off[0] * n + off[1] * c;
    return { x: s.x - s.vx * ago + x, y: s.y - s.vy * ago + y, vx: s.vx - w.rate * y, vy: s.vy + w.rate * x };
  }
  const hull = (G, s) => ({ x: s.x, y: s.y, r: 38 + 4 * G.escortCap() });
  function wingFlight(G, d, dt, foe, spot) {
    const s = G.state, w = wings.get(s) || wing(s, 0, 1), b = body(d), cap = w.cap;
    const go = spot(b, 0);
    if (!takeOver(b) || b.moved && hypot(b.x - s.x, b.y - s.y) < 1) put(b, go.x, go.y, w.h, s.vx, s.vy);   // out of the bay: straight to its place
    b.moved = false; b.leg = null;
    const keep = [b.shipKeep = Object.assign(b.shipKeep || {}, hull(G, s))], chain = s.tows && s.tows.length ? [s, ...s.tows.map(t => G.towBody(t))] : null;
    fly(s, b, dt, (q, ago) => {
      const p = spot(q, ago);
      if (!p.fight) {
        if (foe) clear(q, "fireSide", p, s.x, s.y, foe.x, foe.y, 42);
        if (chain) for (let i = 1; i < chain.length; i++) if (chain[i]) clear(q, "towSide" + i, p, chain[i - 1].x, chain[i - 1].y, chain[i].x, chain[i].y, 48);
      }
      const R = G.radioControlRange() * 0.92, far = hypot(p.x - s.x, p.y - s.y);  // never past the radio leash
      if (far > R) { p.x = s.x + (p.x - s.x) / far * R; p.y = s.y + (p.y - s.y) / far * R; }
      return aim(p.x, p.y, p.vx, p.vy, { ax: p.fight ? 0 : w.ax, ay: p.fight ? 0 : w.ay, cap, push: w.push, keep: p.keep ? keep.concat(p.keep) : keep,
        face: p.face == null ? w.h : p.face, ride: p.fight ? 0 : 1 });
    });
    out(b);
  }
  // In formation: the place reindexFormation gave it.
  function escort(G, d, dt, foe) { const s = G.state, w = wings.get(s) || wing(s, 0, 1), off = [d.offsetX || 0, d.offsetY || 0]; wingFlight(G, d, dt, foe, (b, ago) => berth(s, w, off, ago)); }

  // Tank: between the ship and the threat, just off the line of fire; tanks take turns left and right of it.
  function tank(G, d, dt, foe) {
    const s = G.state, w = wings.get(s) || wing(s, 0, 1), all = G.tanks(s), j = max(0, all.indexOf(d)), lane = (j % 2 ? 1 : -1) * (44 + 50 * (j >> 1));
    if (!foe) return escort(G, d, dt, null);
    wingFlight(G, d, dt, null, (b, ago) => {
      const dx = foe.x - s.x, dy = foe.y - s.y, L = hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hold = clamp(L * 0.35, 95, 140);
      const sway = 16 * sin(b.clock * 1.5 + j);
      return { x: s.x - s.vx * ago + ux * hold - uy * (lane + sway * sign(lane) * 0.5), y: s.y - s.vy * ago + uy * hold + ux * (lane + sway * sign(lane) * 0.5), vx: s.vx, vy: s.vy, face: atan2(dy, dx) };
    });
  }

  // Attack: each drone takes its own quarter round the target, clear of the line back to its leader, and flies a figure
  // of eight there: it cuts in towards the target, curls away, cuts in from the other side. The whole figure stays
  // inside FLEET.fireRange, so the guns bear as long as they did when drones stood still.
  const QUARTERS = [-1, 1, -1.9, 1.9, -2.7, 2.7];
  const fighting = b => b.clock - b.eightAt < 0.1;
  function quarter(b, id, tgt, leader) {
    const base = atan2(leader.y - tgt.y, leader.x - tgt.x);
    if (b.foeId !== id || !fighting(b)) {
      const now = atan2(b.y - tgt.y, b.x - tgt.x), D = FLEET.standoff, busy = others(b).filter(fighting);
      let best = null, bd = 1e9;
      for (const a of QUARTERS) { const e = abs(wrap(base + a - now)) + abs(a) * 0.3 + busy.filter(q => hypot(tgt.x + cos(base + a) * D - q.sx, tgt.y + sin(base + a) * D - q.sy) < 130).length * 5; if (e < bd) { bd = e; best = a; } }
      b.quarter = best; b.foeId = id; b.eight = 0; b.eightAt = b.clock; b.base = base;
    }
    return base;
  }
  function strafe(b, id, tgt, leader, cap, ago) {
    const base = quarter(b, id, tgt, leader), dt = b.clock - b.eightAt; b.eightAt = b.clock;
    b.base = wrap(b.base + clamp(wrap(base - b.base), -0.9 * dt, 0.9 * dt));      // a turning fight does not whip the stations round
    const tvx = tgt.vx || 0, tvy = tgt.vy || 0, a = b.base + b.quarter, ux = cos(a), uy = sin(a), D = FLEET.standoff - 12;
    b.sx = tgt.x + ux * D; b.sy = tgt.y + uy * D;
    const w = 1.75 * clamp((cap * 0.95 - hypot(tvx, tvy)) / 165, 0.3, 1); b.eight += w * dt;
    const A = 74, B = 27, e = b.eight, side = A * sin(e), inn = B * sin(2 * e), vs = A * w * cos(e), vi = 2 * B * w * cos(2 * e);
    const x = tgt.x - tvx * ago + ux * (D - inn) - uy * side, y = tgt.y - tvy * ago + uy * (D - inn) + ux * side;
    const near = 1 - smooth((hypot(x - b.x, y - b.y) - 60) / 160);               // from far away: fly to the station, not after the figure
    return { x, y, vx: tvx + near * (-ux * vi - uy * vs), vy: tvy + near * (-uy * vi + ux * vs), face: a + PI, fight: true, keep: [b.foeKeep = Object.assign(b.foeKeep || {}, { x: tgt.x, y: tgt.y, r: 100 })] };
  }
  function attack(G, d, dt, tgt) {
    const s = G.state, w = wings.get(s) || wing(s, 0, 1);
    wingFlight(G, d, dt, tgt, (b, ago) => strafe(b, d.targetAlienId, tgt, s, w.cap, ago));
  }

  // Badly hurt: tuck in behind the ship, away from the fight, one beside the other.
  function retreat(G, d, dt, foe) {
    const s = G.state, w = wings.get(s) || wing(s, 0, 1), hurt = G.escorts(s).filter(q => q.state === "retreat"), j = hurt.indexOf(d);
    const off = [(j - (hurt.length - 1) / 2) * 58, 66 + 9 * G.escortCap() + 34];
    wingFlight(G, d, dt, foe, (b, ago) => berth(s, w, off, ago));
  }

  // Keep station beside a friend, the ship or another drone, on the side the drone comes from. The friend may change at
  // any time. For repair drones on their round.
  function beside(G, d, dt, mate, gap) {
    const s = G.state; gap = gap || (mate === s ? 80 : 60);
    wingFlight(G, d, dt, null, (b, ago) => {
      const v = hypot(mate.vx || 0, mate.vy || 0), run = v > 30 ? atan2(mate.vy, mate.vx) : mate === s ? s.heading : body(mate).h, lx = -sin(run), ly = cos(run);
      if (b.mate !== mate) {
        b.mate = mate; b.mateAt = b.clock; b.mateRun = run; b.mateSide = (b.x - mate.x) * lx + (b.y - mate.y) * ly < 0 ? -1 : 1;
        const at = b.mateSide * gap; if (others(b).some(q => hypot(q.x - mate.x - lx * at, q.y - mate.y - ly * at) < 45)) b.mateSide *= -1;   // that side is taken
        const at2 = b.mateSide * gap; if (mate !== s && hypot(mate.x + lx * at2 - s.x, mate.y + ly * at2 - s.y) < hull(G, s).r + 12) b.mateSide *= -1;   // or the ship is there
      }
      const swing = 1.8 * (b.clock - b.mateAt); b.mateAt = b.clock;
      b.mateRun = wrap(b.mateRun + clamp(wrap(run - b.mateRun), -swing, swing));
      const k = b.mateSide * gap, x = -sin(b.mateRun) * k, y = cos(b.mateRun) * k;
      return { x: mate.x - (mate.vx || 0) * ago + x, y: mate.y - (mate.vy || 0) * ago + y, vx: mate.vx, vy: mate.vy, face: atan2(-y, -x), fight: true };
    });
  }

  // ---- outpost guards --------------------------------------------------------------
  const deck = o => { let k = decks.get(o); if (!k) decks.set(o, k = { x: o.x, y: o.y, r: RING.clear }); return k; };
  // Pads on the deck: three for the garrison, three between them for freighters calling from other outposts.
  function pad(o, i, home) {
    const odd = home && home !== o ? (String(home.id).charCodeAt(String(home.id).length - 1) || 0) % 2 : 0;
    const a = ((i % 3) / 3 + (home && home !== o ? 1 / 6 : 0)) * TAU + 0.5, r = PAD_R + odd * 24 + (i > 2 ? 32 : 0);
    return { x: o.x + cos(a) * r, y: o.y + sin(a) * r, face: a };
  }
  function lift(s, o, b, i) {
    if (b.record && hypot(b.x - o.x, b.y - o.y) > 700 && !onScreen(s, b.x, b.y)) b.fresh = true;     // nobody saw it come home
    if (!takeOver(b) || b.moved && hypot(b.x - o.x, b.y - o.y) < 2) { const p = pad(o, max(0, i)); put(b, p.x, p.y, p.face); } b.moved = false; b.leg = null;
  }

  // Everyone in the crew, stationed or bought, shares one circle. A drone joins it where it meets it, then flies a
  // little faster or slower until it is midway between the one ahead and the one behind: equal gaps for any number,
  // and nobody turns back against the traffic. Returns how far the drone is off the circle.
  function guard(G, o, d, crew, dt) {
    const s = G.state, b = body(d), i = crew.indexOf(d);
    lift(s, o, b, i);
    const keep = [deck(o)];
    fly(s, b, dt, (q, ago) => {
      const a = atan2(q.y - o.y, q.x - o.x), c = cos(a), n = sin(a); let ahead = TAU, behind = TAU;
      crew.forEach((m, k) => {
        if (m === d) return;
        const e = body(m), g = ((atan2(e.y - o.y, e.x - o.x) - a) % TAU + TAU) % TAU || (k > i ? 1e-3 : TAU - 1e-3);
        ahead = min(ahead, g); behind = min(behind, TAU - g);
      });
      const late = crew.length > 1 ? (ahead - behind) / 2 : 0;
      const w = RING.rate * clamp(1 + late * 2.6, 0.45, 2.4), V = w * RING.r;
      return aim(o.x + c * RING.r, o.y + n * RING.r, -n * V, c * V, { ax: -c * V * w, ay: -n * V * w, face: a + PI / 2, keep, plane: 1, cap: max(FLEET.maxSpeed, hypot(q.x - o.x, q.y - o.y) * 0.45) });
    });
    out(b); return abs(hypot(b.x - o.x, b.y - o.y) - RING.r);
  }
  // Guards without guns of their own in a live fight: a line between the outpost and the raider, facing it.
  function screenLine(G, o, d, i, n, foe, dt) {
    const s = G.state, b = body(d); lift(s, o, b, i);
    const keep = [deck(o)];
    fly(s, b, dt, () => { const a = atan2(foe.y - o.y, foe.x - o.x) + (i - (n - 1) / 2) * 0.42; return aim(o.x + cos(a) * 158, o.y + sin(a) * 158, 0, 0, { face: atan2(foe.y - b.y, foe.x - b.x), keep, plane: 1 }); });
    out(b);
  }
  function defend(G, o, d, tgt, dt) {
    const s = G.state, b = body(d); lift(s, o, b, (o.stationedDrones || []).indexOf(d));
    const keep = [deck(o)];
    fly(s, b, dt, (q, ago) => { const p = strafe(q, d.targetAlienId, tgt, o, FLEET.maxSpeed, ago);
      return aim(p.x, p.y, p.vx, p.vy, { face: p.face, keep: keep.concat(p.keep) }); });
    out(b);
  }
  function park(G, o, d, i, dt) {
    const s = G.state, b = body(d), p = pad(o, i); lift(s, o, b, i);
    fly(s, b, dt, q => aim(p.x, p.y, 0, 0, { face: p.face, turn: 1.6, still: true, apart: hypot(p.x - q.x, p.y - q.y) > 36, plane: 1, cap: max(FLEET.maxSpeed, hypot(p.x - b.x, p.y - b.y) * 0.45) }));
    out(b);
  }

  // ---- runs along a lane: the clock is the truth, this is what is seen -----------------
  // Share of the way flown at share p of the time: speeds up, cruises, slows to a stop, on time.
  function pace(p, f) { p = clamp(p, 0, 1); const v = 1 / (1 - f); return p < f ? v * p * p / (2 * f) : p > 1 - f ? 1 - v * (1 - p) * (1 - p) / (2 * f) : v * (p - f / 2); }
  // from A (where it was when the leg began) to pad B, on the line from O to T shifted sideways by off
  function onLane(l, p) {
    const q = pace(p, l.f), along = l.a0 + (l.a1 - l.a0) * q, side = lerp(lerp(l.n0, l.off, smooth((along - l.a0) / l.blend)), l.n1, 1 - smooth((l.a1 - along) / l.blend));
    return [l.ox + l.ux * along - l.uy * side, l.oy + l.uy * along + l.ux * side];
  }
  function lane(G, d, dt, r) {   // r: key, p, dur (s), O, T, off, start, end {x, y, face}, busy
    const s = G.state, b = body(d), step = 0.05 / r.dur;
    if (!b.leg || b.leg.key !== r.key) {
      const L = hypot(r.T.x - r.O.x, r.T.y - r.O.y) || 1, ux = (r.T.x - r.O.x) / L, uy = (r.T.y - r.O.y) / L;
      const near = !b.fresh && r.p < 0.2 && hypot(b.x - r.start.x, b.y - r.start.y) < (r.reach || 420), A = near ? b : r.start;
      const inLane = q => [(q.x - r.O.x) * ux + (q.y - r.O.y) * uy, (q.y - r.O.y) * ux - (q.x - r.O.x) * uy], [a0, n0] = inLane(A), [a1, n1] = inLane(r.end);
      b.leg = { key: r.key, ox: r.O.x, oy: r.O.y, ux, uy, a0, n0, a1, n1, off: r.off, blend: min(420, L * 0.3), f: clamp(RAMP_S / r.dur, 0.02, 0.3) };
      if (!near && b.fresh) { const [x, y] = onLane(b.leg, r.p); put(b, x, y, atan2(uy, ux)); }
    }
    const at = onLane(b.leg, r.p), was = onLane(b.leg, r.p - step), nx = (at[0] - was[0]) / 0.05, ny = (at[1] - was[1]) / 0.05;
    b.weave = ease(b.weave, r.busy ? 1 : 0, 1.5, dt);
    const sway = b.weave * 24, turn = b.leg, w = 2.5;
    follow(G, d, dt, (q, ago) => { const e = q.clock * w, k = sway * sin(e), kv = sway * w * cos(e);
      return { x: at[0] - nx * ago - turn.uy * k, y: at[1] - ny * ago + turn.ux * k, vx: nx - turn.uy * kv, vy: ny + turn.ux * kv, face: r.p >= 1 ? r.end.face : null }; }, r.p >= 1);
  }
  // Fly after a moving mark. Out of sight the drone is simply on it; a mark that jumps in sight is flown to.
  function follow(G, d, dt, mark, still) {
    const s = G.state, b = body(d), m = mark(b, 0), seen = onScreen(s, b.x, b.y) || onScreen(s, m.x, m.y);
    b.record = true;
    if (b.fresh || !seen) { const v = hypot(m.vx, m.vy); put(b, m.x, m.y, v > 5 ? atan2(m.vy, m.vx) : m.face == null ? b.h : m.face, m.vx, m.vy); b.gx = m.x; b.gy = m.y; b.plane = 1; b.ride = 0; b.thrust = v > 5 ? 0.6 : 0; b.boost = 0; b.still = !!still; feel(s, b); return; }
    fly(s, b, dt, (q, ago) => { const p = mark(q, ago), v = hypot(p.vx, p.vy), gap = hypot(p.x - q.x, p.y - q.y);
      return aim(p.x, p.y, p.vx, p.vy, { cap: max(FLEET.maxSpeed, v * 1.3 + 120 + gap * 0.3), face: p.face, still, hook: 1, apart: !still || gap > 36, turn: still ? 1.8 : LIMIT.turn, plane: 1 }); });
  }
  // Search and destroy (battle): the rules fly the record in a straight line to within reach of the target. What is
  // seen follows it, swings in when it arrives, and weaves there, each drone in its own time, while it shoots.
  function sortie(G, d, dt, foe, moving) {
    follow(G, d, dt, (q, ago) => {
      if (moving) return { x: d.x - d.vx * ago, y: d.y - d.vy * ago, vx: d.vx, vy: d.vy };
      const e = q.clock * 1.9 + (d.id || 0) * 2.4, w = 1.9, R = 38;
      return { x: d.x + cos(e) * R, y: d.y + sin(e) * R, vx: -sin(e) * R * w, vy: cos(e) * R * w, face: foe ? atan2(foe.y - q.y, foe.x - q.x) : null };
    });
  }
  // An opponent's drone: its rules move the record, often several to one spot; what is seen follows close by, keeps
  // clear of its mates, turns like any other drone and faces its target.
  function shadow(G, d, dt, foe) {
    follow(G, d, dt, (q, ago) => ({ x: d.x - d.vx * ago, y: d.y - d.vy * ago, vx: d.vx, vy: d.vy, face: foe ? atan2(foe.y - q.y, foe.x - q.x) : null }));
  }
  // Pads of a station for a run to or from another place: a row on the side that faces it.
  function stationPad(at, to, off) {
    const L = hypot(to.x - at.x, to.y - at.y) || 1, ux = (to.x - at.x) / L, uy = (to.y - at.y) / L;
    return { x: at.x + ux * STATION_PAD_R - uy * off * 0.85, y: at.y + uy * STATION_PAD_R + ux * off * 0.85, face: atan2(uy, ux) };
  }

  // ---- what the renderer reads ---------------------------------------------------------
  const NONE = [], MODEL = {}, tier = d => clamp(d.tier | 0, 0, DRONES.tiers.length - 1);
  for (const cls of ["attack", "tank", "repair"]) MODEL[cls] = [0, 1, 2].map(t => "drone_" + cls + "_t" + t);
  function view(d) {
    const s = GAME.state, b = body(d);
    if (abs(b.seen - s.t) > 0.06 && !b.record) {                // not flown here: follow its own movement
      const dt = clamp(s.t - (b.lookT == null ? s.t : b.lookT), 0, 0.1); b.lookT = s.t;
      if (Number.isFinite(d.x)) { b.x = b.rx = d.x; b.y = b.ry = d.y; }
      b.vx = d.vx || 0; b.vy = d.vy || 0; const sp = hypot(b.vx, b.vy);
      if (sp > 8) { const a = atan2(b.vy, b.vx), e = wrap(a - b.h); b.spin = b.fresh || dt <= 0 ? 0 : clamp(e * 11, -LIMIT.turn, LIMIT.turn); b.h = b.fresh ? a : wrap(b.h + b.spin * dt); b.fresh = false; }
      b.bank = ease(b.bank, clamp(b.spin * 0.24, -0.62, 0.62), 8, dt); b.thrust = ease(b.thrust, sp > 8 ? 0.6 : 0.1, 8, dt); b.boost = 0; b.plane = b.ride = 0;
      if (dt > 0) feel(s, b);
    }
    const job = DroneMend.job(d), v = b.view || (b.view = {});
    v.x = b.x; v.y = b.y; v.vx = b.vx; v.vy = b.vy; v.heading = b.h; v.bank = b.bank; v.thrust = b.thrust; v.boost = b.boost;
    v.damage = d.maxHp ? 1 - clamp((d.hp || 0) / d.maxHp, 0, 1) : 0; v.shield = d.maxShield ? clamp((d.shield || 0) / d.maxShield, 0, 1) : 0;
    v.shots = b.shots; v.shotKind = b.shotKind; v.hits = b.hits; v.hitAngle = b.hitAngle; v.cls = GAME.droneClass(d); v.tier = tier(d); v.loadout = d.loadout || NONE; v.model = MODEL[v.cls][v.tier];
    v.mend = job && job.rate > 0 && !job.self ? job : null; v.goalX = b.gx; v.goalY = b.gy; return v;
  }
  // Outposts, stations and lanes are drawn on the pitched plane, ships in a fight on the flat one. A drone on duty at
  // an outpost or on a lane is drawn with them, an escort with its ship; it moves over smoothly when its duty changes.
  function screen(G, d, out) {
    const s = G.state, c = s.cam, b = body(d), p = out || {}, squash = (CONFIG.pitch - 1) * c.zoom;
    p.x = (b.x - c.x) * c.zoom + CONFIG.W / 2; p.y = (b.y - c.y) * c.zoom + CONFIG.H / 2 + squash * (b.plane * (b.y - c.y) + b.ride * (s.y - c.y)); return p;
  }
  function shot(d, mod) {
    const b = body(d), w = mod.srcItem && mod.srcItem.weapon;
    b.shots++; b.shotKind = w ? w.type : /cannon/i.test(mod.name || "") ? "cannon" : "laser";
  }

  return { LIMIT, RING, view, screen, shot, place, moor, slot, pointSlot, pad, stationPad, wing, escort, tank, attack, retreat, beside, guard, screenLine, defend, park, lane, follow, sortie, shadow };
})();

Object.assign(GAME, {
  // Flies real behaviours on a stand-in state (reads fall through to the real one, writes stay here), at 30, 60 and
  // 120 steps a second, and checks what a player would see.
  dronePilotSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    if (!this.state) this.init();
    const real = this.state, realNow = this._nowMs, P = DronePilot, hyp = Math.hypot, near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    let s, clock = 5e6;
    const fresh = () => { s = this.state = Object.assign(Object.create(real), { x: 0, y: 0, vx: 0, vy: 0, heading: 0, t: clock, cam: { x: 0, y: 0, zoom: 1 }, docked: false, onPlanet: null,
      dead: false, aliens: [], tows: [], playerFleet: [], battle: null, playMode: "campaign", scanActiveId: null }); };
    const drone = (role, tier = 0, cls) => { const q = DRONES.tiers[tier]; return { id: 990000 + s.playerFleet.length, tier, role, cls, state: "follow", x: undefined, y: undefined, vx: 0, vy: 0, wcd: 1e9,
      targetAlienId: null, hp: q.maxHp, maxHp: q.maxHp, shield: q.maxShield, maxShield: q.maxShield, fuel: q.maxFuel, maxFuel: q.maxFuel, loadout: q.loadout.map(m => ({ ...m })) }; };
    const wing = (n, cls) => { for (let i = 0; i < n; i++) s.playerFleet.push(drone("escort", i % 3, cls)); this.reindexFormation(s); };
    const foe = (x, y) => { const a = { id: "pilot-test-" + s.aliens.length, x, y, vx: 0, vy: 0, state: "COMBAT", hp: { hull: 1e9, hullMax: 1e9, armor: 0, shield: 0 } }; s.aliens.push(a); return a; };
    // Step the world; watch every drone for overlap, jumps, too hard a turn or push, flying sideways.
    const watch = (label, hz, list) => { const m = { sep: 1e9, turn: 0, step: 0, slip: 0, gain: 0 }, last = new Map();
      m.look = () => { const v = list().map(d => [d, P.view(d)]), h = 1 / hz;
        v.forEach(([d, a], i) => {
          for (let j = 0; j < i; j++) m.sep = Math.min(m.sep, hyp(a.x - v[j][1].x, a.y - v[j][1].y));
          const b = last.get(d), sp = hyp(a.vx, a.vy);
          if (b) { m.turn = Math.max(m.turn, near(a.heading, b.heading) / h); m.step = Math.max(m.step, hyp(a.x - b.x, a.y - b.y) - Math.max(sp, hyp(b.vx, b.vy)) * h); m.gain = Math.max(m.gain, Math.abs(sp - hyp(b.vx, b.vy)) / h); }
          if (sp > 80) m.slip = Math.max(m.slip, near(Math.atan2(a.vy, a.vx), a.heading));
          if (!Number.isFinite(a.x + a.y + a.heading + a.bank + a.thrust + a.boost)) fails.push("FAIL: " + label + ": not a number");
          if (a.thrust < 0 || a.thrust > 1 || a.boost < 0 || a.boost > 1 || Math.abs(a.bank) > 1) fails.push("FAIL: " + label + ": bank, thrust or boost out of range");
          last.set(d, a);
        }); };
      m.judge = (sep, pull) => { const at = label + " at " + hz + " steps/s: ";
        check(m.sep > sep, at + "drones overlap, " + m.sep.toFixed(1) + "u apart"); check(m.turn < P.LIMIT.turn + 0.05, at + "turns at " + m.turn.toFixed(2) + " rad/s");
        check(m.step < 0.6, at + "jumps " + m.step.toFixed(1) + "u"); check(m.gain < pull, at + "speed changes at " + Math.round(m.gain) + " u/s²"); check(m.slip < 0.75, at + "flies sideways by " + m.slip.toFixed(2) + " rad"); };
      return m; };
    const off = d => { const p = this.fleetSlotPos(d, s); return hyp(p.x - d.x, p.y - d.y); };
    try {
      this._nowMs = () => clock * 1000;
      for (const hz of [30, 60, 120]) {
        const h = 1 / hz, tick = f => { s.t += h; clock += h; f(); };
        const fly = (sec, m, each) => { for (let i = 0; i < Math.round(sec * hz); i++) tick(() => { if (each) each(i * h); s.x += s.vx * h; s.y += s.vy * h; s.cam.x = s.x; s.cam.y = s.y; this.updateFleet(h); if (m) m.look(); }); };

        // a full wing: cruise, a hard turn, a boost, a stop
        fresh(); for (let i = 0; i < 6; i++) { const d = drone("escort", i % 3), q = P.slot(6, i, 6); d.formationIdx = i; d.offsetX = q[0]; d.offsetY = q[1]; s.playerFleet.push(d); }
        let m = watch("full wing", hz, () => s.playerFleet), sp = 0; const crew = s.playerFleet, course = () => { s.vx = Math.cos(s.heading) * sp; s.vy = Math.sin(s.heading) * sp; };
        fly(2, m, () => { sp = Math.min(500, sp + 600 * h); course(); });
        check(crew.every(d => off(d) < 14), "wing holds formation in cruise, worst " + Math.max(...crew.map(off)).toFixed(0) + "u");
        const bearing = d => Math.atan2(d.y - s.y, d.x - s.x), from = crew.map(bearing);   // the bow swings, the ship still flies straight on
        fly(0.4, m, () => { s.heading += 2 * h; }); const swung = Math.min(...crew.map((d, i) => near(bearing(d), from[i])));
        check(swung > 0.05, "wing swings with the bow, before the ship's course changes, by " + swung.toFixed(3) + " rad");
        fly(1.2, m, () => { s.heading += 1.2 * h; const a = Math.atan2(s.vy, s.vx), e = Math.atan2(Math.sin(s.heading - a), Math.cos(s.heading - a)), n = a + Math.max(-2 * h, Math.min(2 * h, e)); s.vx = Math.cos(n) * sp; s.vy = Math.sin(n) * sp; });
        fly(1, m, () => { sp = Math.min(1100, sp + 900 * h); course(); }); fly(1.5, m, () => { sp = Math.max(0, sp - 900 * h); course(); });
        fly(3, m); check(crew.every(d => off(d) < 14), "formation regained 3 s after a turn, a boost and a stop, worst " + Math.max(...crew.map(off)).toFixed(0) + "u");
        m.judge(30, 3600);

        // attack: leave, take separate stations in range and off the line of fire, come back
        fresh(); wing(3); const crew3 = s.playerFleet.slice(0, 3); fly(1); const a = foe(520, -60);
        crew3.forEach(d => { d.state = "attack"; d.targetAlienId = a.id; }); m = watch("attack", hz, () => crew3);
        let shots = 0, inRange = 0, inLine = 0;
        const engage = (sec, count) => { for (let i = 0; i < sec * hz; i++) tick(() => { a.x += 25 * h; P.wing(s, h, 3); for (const d of crew3) { P.attack(this, d, h, a); if (!count) continue;
          const L = hyp(a.x, a.y), al = (d.x * a.x + d.y * a.y) / L, ac = Math.abs(d.x * a.y - d.y * a.x) / L; shots++; inRange += hyp(d.x - a.x, d.y - a.y) <= FLEET.fireRange; inLine += al > 0 && al < L && ac < 28; } m.look(); }); };
        engage(4); engage(6, true);
        check(inRange / shots > 0.99, "attackers keep the target in range, " + (inRange / shots).toFixed(2)); check(inLine / shots < 0.01, "attackers stay out of the player's line of fire, in it " + (inLine / shots).toFixed(2));
        check(crew3.every(d => hyp(d.vx, d.vy) > 40), "attackers keep moving"); s.aliens = []; crew3.forEach(d => { d.state = "follow"; d.targetAlienId = null; });
        fly(7, m); check(crew3.every(d => off(d) < 14), "attackers rejoin within 7 s, worst " + Math.max(...crew3.map(off)).toFixed(0) + "u"); m.judge(30, 1000);

        // changes of duty in flight, then keeping beside a friend that changes
        fresh(); wing(2); s.vx = 180; fly(1); const [d, mate] = s.playerFleet, b = foe(700, 300); m = watch("role change", hz, () => [d]);
        const run = (sec, f) => { for (let i = 0; i < sec * hz; i++) tick(() => { s.x += s.vx * h; s.cam.x = s.x; P.wing(s, h, 2); P.escort(this, mate, h, null); f(); m.look(); }); };
        run(0.7, () => P.tank(this, d, h, b)); run(0.7, () => { d.targetAlienId = b.id; P.attack(this, d, h, b); }); run(0.7, () => P.retreat(this, d, h, b)); run(0.7, () => P.escort(this, d, h, b));
        run(3, () => P.beside(this, d, h, mate)); check(hyp(d.x - s.x, d.y - s.y) > 70, "beside a wing drone and not on the ship, " + hyp(d.x - s.x, d.y - s.y).toFixed(0) + "u"); check(Math.abs(hyp(d.x - mate.x, d.y - mate.y) - 60) < 12, "keeps station beside a wing drone, " + hyp(d.x - mate.x, d.y - mate.y).toFixed(0) + "u");
        run(3, () => P.beside(this, d, h, s)); check(Math.abs(hyp(d.x - s.x, d.y - s.y) - 80) < 12, "then beside the ship, " + hyp(d.x - s.x, d.y - s.y).toFixed(0) + "u"); m.judge(30, 1000);

        // garrisons of 1 to 6: equal gaps, nose along the path, never over the deck
        for (const n of hz === 60 ? [1, 2, 3, 4, 5, 6] : [3, 6]) {
          fresh(); const o = { x: 0, y: 0, id: "o1" }, g = []; for (let i = 0; i < n; i++) g.push(drone("stationed", i % 3)); m = watch("garrison of " + n, hz, () => g); let deck = 1e9;
          const orbit = sec => { for (let i = 0; i < sec * hz; i++) tick(() => { for (const q of g) P.guard(this, o, q, g, h); m.look(); if (i > 4 * hz) for (const q of g) deck = Math.min(deck, hyp(q.x, q.y)); }); };
          const even = () => { const at = g.map(q => Math.atan2(q.y, q.x)).sort((x, y) => x - y); return Math.max(...at.map((x, i) => Math.abs((i + 1 < at.length ? at[i + 1] : at[0] + TAU) - x - TAU / g.length))); };
          orbit(18); check(even() < 0.09, n + " guards share the circle evenly, off by " + even().toFixed(2) + " rad");
          check(g.every(q => near(P.view(q).heading, Math.atan2(q.y, q.x) + Math.PI / 2) < 0.2), "guards face along the circle"); check(deck > 110, "guards stay clear of the deck, " + deck.toFixed(0) + "u");
          if (n > 1) { g.pop(); orbit(14); check(even() < 0.09, "the gap closes when a guard leaves, off by " + even().toFixed(2)); } m.judge(26, 1000);
        }

        // a raid: guards go out, bought guards form a line, all return round the outpost and not through it
        fresh(); const o = Object.assign(Object.create(real.outposts[0]), { x: 0, y: 0, owner: "player", neighborIds: [], droneGuards: [drone("g")], stationedDrones: [0, 1, 2].map(i => drone("stationed", i)) }), all = o.stationedDrones.concat(o.droneGuards);
        all.forEach((q, i) => { q.id += i; q.state = "stationed"; }); m = watch("raid", hz, () => all); let deck = 1e9;
        const guardFor = (sec, log) => { for (let i = 0; i < sec * hz; i++) tick(() => { this.updateOutpostDefense(o, h); m.look(); if (log) for (const q of all) deck = Math.min(deck, hyp(q.x, q.y)); }); };
        guardFor(6);
        for (const side of [-1, 1]) {
          foe(520 * side, 60); guardFor(8, true); check(o.stationedDrones.every(q => q.state === "defend" && hyp(q.x - 520 * side, q.y - 60) <= FLEET.fireRange), "guards meet a raider");
          s.aliens = []; guardFor(0.1, true); check(o.stationedDrones.every(q => q.state === "return"), "guards turn home when the raid is over"); guardFor(12, true);
          check(o.stationedDrones.every(q => q.state === "stationed"), "guards are back on duty");
        }
        check(deck > 85, "guards fly round the outpost, nearest " + deck.toFixed(0) + "u"); m.judge(26, 1000);
      }

      // tank with a threat: in front of the ship, beside the line of fire; two do not stack
      fresh(); wing(2, "tank"); const t1 = foe(400, 0); for (let i = 0; i < 240; i++) { s.t += 1 / 60; P.wing(s, 1 / 60, 2); for (const d of s.playerFleet) P.tank(this, d, 1 / 60, t1); }
      check(s.playerFleet.every(d => d.x > 70 && Math.abs(d.y) > 28 && Math.abs(d.y) < 80) && s.playerFleet[0].y * s.playerFleet[1].y < 0, "tanks shield the ship, one on each side of the line of fire");
      // in formation, a drone ahead of the bow clears the line of fire; a drone behind clears the tow line
      fresh(); wing(3); s.tows = [{}]; const towAt = this.towBody; this.towBody = () => ({ x: -260, y: 0 });
      try { for (let i = 0; i < 300; i++) { s.t += 1 / 60; P.wing(s, 1 / 60, 3); for (const d of s.playerFleet) P.escort(this, d, 1 / 60, { x: 0, y: -600 }); } } finally { this.towBody = towAt; }
      for (const d of s.playerFleet) { check(!(d.x < -10 && d.x > -260 && Math.abs(d.y) < 38), "clear of the tow line"); check(!(d.y < -20 && Math.abs(d.x) < 34), "clear of the line of fire"); }

      // a pause, a warp, a respawn on the ship, a stub without a place: no harm, back in formation
      fresh(); wing(2); const step = dt => { s.t += dt; this.updateFleet(dt); }, w = s.playerFleet; for (let i = 0; i < 60; i++) step(1 / 60);
      const settle = what => { for (let i = 0; i < 240; i++) step(1 / 60); check(w.every(d => off(d) < 14), "in formation again after " + what); };
      s.t += 600; step(1 / 20); settle("a pause"); step(0.5); step(0); settle("a long frame"); s.x += 9000; step(1 / 60); settle("a warp"); w.forEach(d => { d.x = s.x; d.y = s.y; d.vx = d.vy = 0; }); step(1 / 60);
      check(hyp(w[0].x - w[1].x, w[0].y - w[1].y) > 60, "a respawn does not stack the wing on the ship"); settle("a respawn");
      const keys = JSON.stringify(Object.keys(w[0]).sort()), plain = drone("escort"); check(keys === JSON.stringify(Object.keys(Object.assign(plain, { formationIdx: 0, offsetX: 0, offsetY: 0 })).sort()), "flying puts nothing new on a drone (saves), has " + keys);

      // a trade run by the game's own rules: time, record and pay as ever; what is seen leaves a pad, flies the lane, stops at a pad
      fresh(); const st = ForgeWorld.getStations(), A = st[0], B = st.slice(1).sort((p, q) => hyp(p.pos.x - A.pos.x, p.pos.y - A.pos.y) - hyp(q.pos.x - A.pos.x, q.pos.y - A.pos.y))[0], L = hyp(B.pos.x - A.pos.x, B.pos.y - A.pos.y);
      wing(3); w.length = 0; const trader = s.playerFleet[2], eta = L / DRONES.tradeSpeed; s.x = A.pos.x; s.y = A.pos.y; s.cam.x = s.x; s.cam.y = s.y; s.docked = true; s.dockStationId = A.id;
      check(Math.abs(this._beginTradeRun(trader, A, B, { share: 123, surviveP: 1, laneOffset: 55 }) - eta) < 1e-6, "trade run takes distance / trade speed"); trader.laneMarks = [1e9]; s.docked = false; this.reindexFormation(s);
      let slow = 1e9, worst = 0, rec = 0, arrive = null, prev = null, jump = 0, cruise = 0, brake = 1e9;
      for (let i = 0; i < (eta + 3) * 30; i++) { clock += 1 / 30; s.t += 1 / 30; const p0 = i / 30; s.cam.x = trader.x; s.cam.y = trader.y; this.updateFleet(1 / 30);
        const v = P.view(trader); if (trader.role === "claim" && arrive == null) arrive = (i + 1) / 30;
        if (trader.role === "trade") { brake = hyp(v.vx, v.vy); const q = this.dronePos(trader); rec = Math.max(rec, Math.abs(hyp(q.x - trader.x, q.y - trader.y) - 55)); if (p0 > 8 && p0 < eta - 8) { worst = Math.max(worst, hyp(v.x - trader.x, v.y - trader.y)); cruise = Math.max(cruise, hyp(v.vx, v.vy)); } }
        if (i === 0) check(Math.abs(hyp(v.x - A.pos.x, v.y - A.pos.y) - 157) < 30, "a trader leaves from its pad"); if (prev) jump = Math.max(jump, hyp(v.x - prev.x, v.y - prev.y)); prev = v; if (arrive != null) slow = Math.min(slow, hyp(v.vx, v.vy)); }
      check(arrive != null && Math.abs(arrive - eta) <= 0.07, "arrives when it always did, " + arrive + " s for " + eta.toFixed(2)); check(trader.payout === 123, "pay unchanged"); check(rec < 0.01, "the pilot never writes to the record of a run, off by " + rec.toFixed(1));
      check(worst < 260, "what is seen stays with the record, off by " + worst.toFixed(0) + "u"); check(jump < DRONES.tradeSpeed * 1.3 / 30 + 1, "no jump on the lane, " + jump.toFixed(1) + "u"); check(cruise < DRONES.tradeSpeed * 1.25, "cruise speed " + cruise.toFixed(0)); check(brake < DRONES.tradeSpeed * 0.2, "slows down before the pad, " + brake.toFixed(0) + " u/s on arrival"); check(slow < 5, "stops on the pad, " + slow.toFixed(1) + " u/s");
      check(P.view(trader).tier === 2 && P.view(trader).model === "drone_attack_t2", "a trader keeps its own tier");
      for (const role of ["escort", "trade", "claim", "stationed", "reinforce", "hangar", "snd", "guard"]) for (const cls of ["attack", "tank", "repair"]) for (const tier of [0, 1, 2]) check(P.view(drone(role, tier, cls)).model === "drone_" + cls + "_t" + tier, "class and tier of " + role);

      // shots and hits are counted for the renderer
      fresh(); wing(1); const g1 = s.playerFleet[0]; step(1 / 60); const v0 = { ...P.view(g1) }; foe(0, 900); P.shot(g1, { name: "x", srcItem: { weapon: { type: "missile" } } }); g1.hp -= 5; step(1 / 60); const v1 = P.view(g1);
      check(v1.shots === v0.shots + 1 && v1.shotKind === "missile", "a shot is counted"); check(v1.hits === v0.hits + 1 && Math.abs(v1.hitAngle - Math.PI / 2) < 0.3, "a hit is counted, with its side");
    } catch (e) { fails.push("FAIL: dronePilotSelfTest threw: " + (e && e.stack || e).slice(0, 500)); }
    finally { this.state = real; this._nowMs = realNow; }
    return fails;
  },
});
