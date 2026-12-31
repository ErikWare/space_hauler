/*=== HARNESS:RENDERING ======================================================*/
// Ship + station sprites, plus the world draw pass. Central star, planets with
// moons, fog of war overlay. Pitched projection S() for static; flat SF() for
// dynamic Forge entities.
SPRITES.define("ship", { w: 64, h: 64, brief: "mining tug, 3/4 iso, nose right",
  bake(g, w, h) {
    const cx = 32, cy = 33;
    g.fillStyle = "#28324a";
    g.beginPath(); g.ellipse(cx - 17, cy, 4, 7.5, 0, 0, TAU); g.fill();
    g.fillStyle = "#c3d0de";
    g.beginPath(); g.moveTo(cx - 13, cy - 17); g.quadraticCurveTo(cx + 3, cy - 9, cx + 6, cy - 2);
    g.lineTo(cx - 9, cy - 2); g.closePath(); g.fill();
    g.fillStyle = "#94a4b8";
    g.beginPath(); g.moveTo(cx - 13, cy + 17); g.quadraticCurveTo(cx + 3, cy + 9, cx + 6, cy + 2);
    g.lineTo(cx - 9, cy + 2); g.closePath(); g.fill();
    const grd = g.createLinearGradient(0, cy - 12, 0, cy + 12);
    grd.addColorStop(0, "#ffe08a"); grd.addColorStop(0.5, "#f0b73c"); grd.addColorStop(1, "#a8781c");
    g.fillStyle = grd; g.beginPath(); g.moveTo(cx + 23, cy - 1);
    g.quadraticCurveTo(cx + 8, cy - 11, cx - 12, cy - 8);
    g.quadraticCurveTo(cx - 18, cy, cx - 12, cy + 8);
    g.quadraticCurveTo(cx + 8, cy + 11, cx + 23, cy + 1); g.closePath(); g.fill();
    g.strokeStyle = "#7a5a14"; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = "#274068";
    g.beginPath(); g.ellipse(cx + 7, cy - 3, 5, 3.4, -0.25, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.beginPath(); g.ellipse(cx + 8, cy - 4.4, 2.4, 1.2, -0.25, 0, TAU); g.fill();
  },
});
// Companion drone (loadout-screen portrait; in-world fleet keeps the cheap
// teal triangle). Teal wedge echoing the fleet silhouette, nose right; tier
// identity is an overlay ring drawn by the panel, not baked here.
SPRITES.define("drone", { w: 48, h: 48, brief: "companion drone, teal wedge, nose right",
  bake(g, w, h) {
    const cx = 24, cy = 24;
    g.fillStyle = "#0b2e2a";                                        // engine block
    g.beginPath(); g.ellipse(cx - 12, cy, 3.4, 5.6, 0, 0, TAU); g.fill();
    g.fillStyle = "#0e6b60";                                        // lower wing
    g.beginPath(); g.moveTo(cx - 10, cy + 12); g.lineTo(cx + 3, cy + 4); g.lineTo(cx - 7, cy + 2); g.closePath(); g.fill();
    g.fillStyle = "#12857a";                                        // upper wing
    g.beginPath(); g.moveTo(cx - 10, cy - 12); g.lineTo(cx + 3, cy - 4); g.lineTo(cx - 7, cy - 2); g.closePath(); g.fill();
    const grd = g.createLinearGradient(0, cy - 8, 0, cy + 8);       // hull wedge
    grd.addColorStop(0, "#5ff2de"); grd.addColorStop(0.5, "#00e5cc"); grd.addColorStop(1, "#00907e");
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(cx + 17, cy);
    g.quadraticCurveTo(cx + 4, cy - 8, cx - 9, cy - 5);
    g.quadraticCurveTo(cx - 13, cy, cx - 9, cy + 5);
    g.quadraticCurveTo(cx + 4, cy + 8, cx + 17, cy); g.closePath(); g.fill();
    g.strokeStyle = "#065f55"; g.lineWidth = 1.1; g.stroke();
    g.fillStyle = "#0d1017";                                        // sensor eye
    g.beginPath(); g.ellipse(cx + 6, cy - 1, 3.2, 2.2, -0.2, 0, TAU); g.fill();
    g.fillStyle = "rgba(160,255,240,0.5)";
    g.beginPath(); g.ellipse(cx + 7, cy - 1.8, 1.4, 0.8, -0.2, 0, TAU); g.fill();
  },
});
// Procedural TWIN-TORUS station — two segmented rings stacked on a central
// spine (a tall spool silhouette), reactor glow between them, solar wings off
// the mid-spine, and a command dome + antenna beacon on top. Baked once; drawn
// large & tall (native 240×300 → ~330×412 on screen).
SPRITES.define("station", { w: 240, h: 300, brief: "twin-torus station: stacked rings on a central spine",
  bake(g, w, h) {
    const cx = 120, upperY = 120, lowerY = 198, rx = 82, ry = 32, P = ry / rx;
    const midY = (upperY + lowerY) / 2, domeY = upperY - 24;
    g.lineJoin = "round"; g.lineCap = "round";
    // ambient halo around the whole structure
    let halo = g.createRadialGradient(cx, midY, rx * 0.2, cx, midY, rx * 1.7);
    halo.addColorStop(0, "rgba(96,134,196,0.12)"); halo.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = halo; g.beginPath(); g.ellipse(cx, midY, rx * 1.6, (lowerY - upperY) / 2 + ry * 2.4, 0, 0, TAU); g.fill();

    // one segmented torus ring centred at yy
    const ring = (yy) => {
      g.strokeStyle = "#2b3450"; g.lineWidth = 20;                    // dark tube base
      g.beginPath(); g.ellipse(cx, yy, rx, ry, 0, 0, TAU); g.stroke();
      g.strokeStyle = "#455574"; g.lineWidth = 16;                    // mid tube
      g.beginPath(); g.ellipse(cx, yy, rx, ry, 0, 0, TAU); g.stroke();
      g.strokeStyle = "#8299c0"; g.lineWidth = 11;                    // front-lit highlight arc
      g.beginPath(); g.ellipse(cx, yy, rx, ry, 0, 0.12, Math.PI - 0.12); g.stroke();
      g.strokeStyle = "#1a2136"; g.lineWidth = 2;                     // panel ticks
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU;
        const ox = cx + Math.cos(a) * (rx + 8), oy = yy + Math.sin(a) * (ry + 8 * P);
        const ix = cx + Math.cos(a) * (rx - 8), iy = yy + Math.sin(a) * (ry - 8 * P);
        g.beginPath(); g.moveTo(ix, iy); g.lineTo(ox, oy); g.stroke(); }
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.1;   // docking lights
        g.fillStyle = i % 4 === 0 ? "#ffd27a" : "#7fd0ff";
        g.beginPath(); g.arc(cx + Math.cos(a) * rx, yy + Math.sin(a) * ry, 1.9, 0, TAU); g.fill(); }
    };
    // spokes from an axle point (cx, hy) out to a ring at yy
    const spokes = (yy, hy) => {
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3;
        const ex = cx + Math.cos(a) * rx * 0.9, ey = yy + Math.sin(a) * ry * 0.9;
        g.strokeStyle = "#3d4c6c"; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, hy); g.lineTo(ex, ey); g.stroke();
        g.strokeStyle = "#6d82a8"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, hy); g.lineTo(ex, ey); g.stroke(); }
    };
    // solar wing off the mid-spine
    const wing = (sgn) => {
      const bx = cx + sgn * (rx + 6), by = midY;
      g.strokeStyle = "#48597c"; g.lineWidth = 4;
      g.beginPath(); g.moveTo(cx, midY); g.lineTo(bx, by); g.stroke();
      const pw = 26, ph = 40, x0 = sgn > 0 ? bx : bx - pw, y0 = by - ph / 2;
      g.fillStyle = "#16294a"; g.fillRect(x0, y0, pw, ph);
      g.strokeStyle = "#3f6db0"; g.lineWidth = 1.3; g.strokeRect(x0, y0, pw, ph);
      g.strokeStyle = "rgba(120,180,255,0.4)"; g.lineWidth = 1;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x0 + pw * i / 4, y0); g.lineTo(x0 + pw * i / 4, y0 + ph); g.stroke(); }
      for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x0, y0 + ph * i / 6); g.lineTo(x0 + pw, y0 + ph * i / 6); g.stroke(); }
    };

    // ── draw back-to-front ──
    wing(-1); wing(1);                                                // wings behind everything
    ring(lowerY); spokes(lowerY, midY);                              // lower/back ring
    // reactor glow between the rings
    const rg = g.createRadialGradient(cx, midY, 2, cx, midY, 30);
    rg.addColorStop(0, "rgba(127,208,255,0.55)"); rg.addColorStop(1, "rgba(127,208,255,0)");
    g.fillStyle = rg; g.beginPath(); g.arc(cx, midY, 30, 0, TAU); g.fill();
    // central spine cylinder connecting the two rings
    const sw = 14;
    const sp = g.createLinearGradient(cx - sw, 0, cx + sw, 0);
    sp.addColorStop(0, "#28324a"); sp.addColorStop(0.5, "#54648a"); sp.addColorStop(1, "#28324a");
    g.fillStyle = sp; g.fillRect(cx - sw, upperY - 6, sw * 2, lowerY - upperY + 12);
    g.strokeStyle = "#1a2136"; g.lineWidth = 1;                       // spine panel bands
    for (let i = 1; i < 5; i++) { const yy = upperY + (lowerY - upperY) * i / 5;
      g.beginPath(); g.moveTo(cx - sw, yy); g.lineTo(cx + sw, yy); g.stroke(); }
    spokes(upperY, domeY + 10);
    ring(upperY);                                                    // upper/front ring
    // ── command dome + antenna on top ──
    g.fillStyle = "#33405e"; g.beginPath(); g.ellipse(cx, domeY + 8, 26, 12, 0, 0, TAU); g.fill();   // platform
    g.strokeStyle = "#5570a0"; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = "#3c4a6a"; g.beginPath(); g.ellipse(cx, domeY + 2, 19, 9, 0, 0, TAU); g.fill();     // mid tier
    g.fillStyle = "#4a5c82"; g.beginPath(); g.arc(cx, domeY - 2, 11, Math.PI, TAU); g.fill();          // dome cap
    g.strokeStyle = "#6d82a8"; g.stroke();
    const glow = g.createRadialGradient(cx, domeY - 3, 1, cx, domeY - 3, 18);
    glow.addColorStop(0, "rgba(191,233,255,0.95)"); glow.addColorStop(1, "rgba(127,208,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(cx, domeY - 3, 18, 0, TAU); g.fill();
    g.fillStyle = "#bfe9ff"; g.beginPath(); g.arc(cx, domeY - 3, 3.2, 0, TAU); g.fill();
    g.strokeStyle = "#8fa6cc"; g.lineWidth = 1.6;                     // antenna spire
    g.beginPath(); g.moveTo(cx, domeY - 12); g.lineTo(cx, domeY - 34); g.stroke();
    g.fillStyle = "#ff6b6b"; g.beginPath(); g.arc(cx, domeY - 35, 2.4, 0, TAU); g.fill();
  },
});

// ---- ships in flight as models (game/ship_rig.js) ----
// The one place where game state becomes model state. A source says, every frame, which ships there are and what they do:
//   FLIGHT.from((G, see) => { for (const t of G.state.npcTraders) { const q = see(t); if (q) { q.id = ...; q.width = ...; } } });
// see(t) or see(t, place) is null while it is far away; else a record that stays with t, so nothing is made anew per frame. Fill in:
//   id      ShipRig id           width, heading     as handed to ART.draw(): screen px, and the game's angle
//   shield, hull   points, and what is left of the hull 0..1       shot, fired   weapon type, and a timer that jumps up with each shot
//   thrust, boost  0..1; left alone, thrust comes from the speed of t against cruise
//   loadout, tows           a drone's modules or a ship's slots, and loads on the line, as ShipRig takes them
//   bank                    if t's own flight gives it: then its heading is smooth too, and both are taken as they are
//   hitFrom                 where a hit came from, if no shot is found that landed there
//   friend, mends, charges  whom t helps (another ship a source has given), and with which beams: hull, shield
//   side                    "friend" or "foe": the light round a ship that is small on screen, the colour of its beams
//   x, y    screen px, already set for the flat plane (SF); set them if t is drawn elsewhere
// The draw code then says: if (!FLIGHT.draw(g, t, x, y)) ART.draw(...the old sprite...), and FLIGHT.lines(g, t, x, y) if t
// tows. FLIGHT.beams(g) draws all beams, once a frame. Banking, flames, flashes, shield hits, smoke, loading, culling and the one render call follow from that.
// What a frame may cost is set in ShipRig.DETAIL.
// Where the last hit on o came from, as an angle: the newest shot that landed there; undefined when there is none.
function hitFrom(o, r) {
  const list = ForgeCombat.getProjectiles();
  for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; if (p.hit && Math.hypot(p.tx - o.x, p.ty - o.y) < r + 40) return Math.atan2(p.from.y - o.y, p.from.x - o.x); }
}
const FLIGHT = (() => {
  const BUILD = 2;               // ms a frame for building meshes that are about to be needed
  const GRIP = ["claw", "claw_open"], kept = new WeakMap(), sources = [], seen = [], show = [], rigs = [], soon = [], fine = [], parkedShip = {};
  const one = [];
  let ahead = false, tick = 0, drawn = -9, last = 0, dt = 0, G = null, open = false, reach = 0;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), want = (list, id) => { if (!list.includes(id)) list.push(id); };

  // Anything further off than reach cannot be on screen soon.
  function see(o, at = o) {
    const c = G.state.cam; if (Math.abs(at.x - c.x) > reach || Math.abs(at.y - c.y) > reach) return null;
    let k = kept.get(o); if (!k) kept.set(o, k = { o, rig: null, at: -9, shield: 0, fired: 0, cds: [], volley: [], turn: 0, live: -9, drew: false, fit: null, id: "", x: 0.5, y: 0.5, width: 0.5, heading: 0.5, thrust: undefined, boost: 0, cruise: 100, hull: 1, loadout: null, tows: null, shot: "laser", bank: undefined, hitFrom: undefined, side: "none", friend: null, mends: false, charges: false, seen: -9, aim: null, patient: null, repair: 0, shieldUp: 0, wasShield: 0.5, wasFired: 0.5 });
    k.wasShield = k.shield; k.wasFired = k.fired; k.x = (at.x - c.x) * c.zoom + CONFIG.W / 2; k.y = (at.y - c.y) * c.zoom + CONFIG.H / 2; k.seen = tick; seen.push(k); return k;
  }
  function pose(k) {
    // What sits on the mounts: a drone's modules, a ship's guns, which are its first slots.
    const mounts = ShipRig.SHIPS[k.id].mounts, kit = mounts && (k.loadout || k.o.slots) || BARE, n = mounts ? Math.min(mounts.length, kit.length) : 0; k.volley.length = 0;
    want(soon, k.id); for (let i = 0; i < n; i++) { const part = ShipRig.fitting(kit[i]); if (part) want(soon, part); }
    const aim = k.friend && k.mends + k.charges ? aimAt(k) : null, m = Math.max(k.width * 0.8, aim ? Math.hypot(aim.x, aim.y) : 0); if (k.x < -m || k.x > CONFIG.W + m || k.y < -m || k.y > CONFIG.H + m) return;
    const o = k.o; if (!k.rig || k.rig.def.id !== k.id) { k.rig = ShipRig.create(k.id); k.at = -9; k.fit = null; }
    const r = k.rig, fresh = k.at !== tick - 1; k.at = tick; k.drew = false; r.width = k.width;
    // The game turns ships at once, traders at every corner and the player at every key. The model swings round after the
    // nose: quick enough to feel direct, slow enough to bank. Big hulls take a little longer.
    if (k.bank !== undefined) { r.auto = false; r.heading = k.heading; r.bank = k.bank; r.nose = 0.05 * r.power + 0.07 * r.push; }
    else if (fresh) { r.heading = k.heading; r.last = null; k.turn = 0; }
    else {
      const top = clamp(900 * G.state.cam.zoom / k.width, 6, 10);
      k.turn += (clamp(wrap(k.heading - r.heading) * 14, -top, top) - k.turn) * (1 - Math.exp(-30 * dt)); r.heading += k.turn * dt;
    }
    let same = k.fit && k.fit.length === n; for (let i = 0; same && i < n; i++) same = k.fit[i] === kit[i]; if (!same) { k.fit = kit.slice(0, n); r.fit(k.fit); }
    const cds = mounts && k.o.weaponCds;          // a gun that has just fired has a new wait: it flashes, and the shot is its own
    if (cds) for (let i = 0; i < n; i++) { const now = cds[i] || 0; if (now > (k.cds[i] || 0) && !fresh) { r.fire(null, i); k.volley.push(i); } k.cds[i] = now; }
    else if (!fresh && k.fired > k.wasFired) r.fire(k.shot || "laser");
    if (!fresh && k.shield < k.wasShield - 0.5) r.hit(struckFrom(k));
    r.thrust = k.thrust !== undefined ? k.thrust : clamp(Math.hypot(o.vx || 0, o.vy || 0) / k.cruise, 0, 1);
    r.first = o === G.state; r.boost = k.boost; r.damage = clamp(1 - k.hull, 0, 1);
    if (k.tows) r.towing(k.tows); r.beam = aim; r.side = k.side; r.advance(dt); show.push(k);
  }
  // The beam from k to its friend, both as they stand in this frame.
  function aimAt(k) {
    const f = kept.get(k.friend); if (!f || f.seen !== tick) return null;
    const a = k.aim || (k.aim = { type: "both", x: 0.5, y: 0.5, r: 0.5, key: null }); k.patient = f;
    a.type = k.mends ? k.charges ? "both" : "repair" : "shield"; a.x = f.x - k.x; a.y = f.y - k.y; a.r = f.width * 0.52; a.key = k.friend; return a;
  }
  // Where the last hit on o came from: the newest shot that landed there, else the player's side, else ahead.
  function struckFrom(k) {
    const s = G.state, o = k.o, a = hitFrom(o, o.r || CONFIG.shipR); if (a !== undefined) return a;
    return k.hitFrom !== undefined || o === s ? k.hitFrom : Math.atan2(s.y - o.y, s.x - o.x);
  }
  // New shots start at the middle of the ship that fired: move their tail to the gun that fired, or to all its guns when
  // that is not known. A picture only: these shots have already hit or missed. Missiles have not: see missiles().
  function muzzles() {
    const c = G.state.cam, z = c.zoom, W = CONFIG.W / 2, H = CONFIG.H / 2;
    for (const p of shots) {
      if (placed.has(p)) continue; placed.add(p);
      let best = null, bd = 40;
      for (const k of show) { const d = Math.hypot((k.x - W) / z + c.x - p.from.x, (k.y - H) / z + c.y - p.from.y); if (d < bd) { bd = d; best = k; } }
      if (!best || !ShipRig.ready(best.id)) continue;
      const fits = best.rig.fits, at = best.volley.findIndex(i => fits.some(f => f.i === i && f.kind === p.type)), own = at < 0 ? undefined : best.volley.splice(at, 1)[0];
      if (p.type === "missile" && own === undefined) continue;
      const guns = best.rig.points("gun", own); if (!guns.length) continue;
      let x = 0, y = 0; for (const v of guns) { x += v.x / guns.length; y += v.y / guns.length; }
      x = (best.x + x - W) / z + c.x; y = (best.y + y - H) / z + c.y;
      if (p.type === "missile") { tubes.set(p, { dx: x - p.from.x, dy: y - p.from.y, far: Math.hypot(p.tx - p.from.x, p.ty - p.from.y) || 1, x: 0, y: 0 }); continue; }
      if ((p.tx - x) * (p.tx - p.from.x) + (p.ty - y) * (p.ty - p.from.y) <= 0) continue;   // the target is nearer than the guns
      p.from.x = p.x = x; p.from.y = p.y = y;
    }
  }
  let shots = [];
  const BARE = [], tubes = new WeakMap(), placed = new WeakSet();
  return {
    // Where on the map the gun lies that o has fired in this step; null when o was not drawn as a model with mounts.
    muzzle(o) {
      const k = kept.get(o), cds = o.weaponCds; if (!k || k.live !== tick || drawn !== tick) return null;
      let i = cds.length; while (i-- > 0 && cds[i] <= (k.cds[i] || 0)); const f = i < 0 ? null : k.rig.fits.find(f => f.i === i); if (!f) return null;
      const p = k.rig.points("gun", i)[0], z = G.state.cam.zoom; return { x: o.x + p.x / z, y: o.y + p.y / z };
    },
    // A missile flies from the middle of the ship, and its way decides when it lands. Only while draw() runs it lies on the
    // line from its tube to the target.
    missiles(draw) {
      const moved = shots.filter(p => tubes.has(p) && !p.blast);
      for (const p of moved) { const o = tubes.get(p), part = Math.min(1, Math.hypot(p.tx - p.x, p.ty - p.y) / o.far); o.x = p.x; o.y = p.y; p.x += o.dx * part; p.y += o.dy * part; }
      draw(); for (const p of moved) { const o = tubes.get(p); p.x = o.x; p.y = o.y; }
    },
    from(fn) { sources.push(fn); },
    // Once per frame, before anything is drawn.
    frame(game, g) {
      if (HEADLESS || typeof ShipRig === "undefined") return;
      G = game; const s = G.state, D = ShipRig.DETAIL; dt = clamp(s.t - last, 0, 0.05); last = s.t; tick++; reach = Math.max(CONFIG.W, CONFIG.H) / 2 / s.cam.zoom + 1500;
      seen.length = show.length = rigs.length = soon.length = fine.length = 0; shots = ForgeCombat.getProjectiles();
      for (const fn of sources) fn(G, see);
      for (const k of seen) if (ShipRig.SHIPS[k.id]) pose(k);
      if (!ShipRig.available()) return;          // the sprites draw; poses and tow lines keep running
      open = true; muzzles();
      const scale = g.getTransform().a, grip = ShipRig.ready(GRIP[0]) && ShipRig.ready(GRIP[1]); let area = 0;
      for (const k of show) {
        const r = k.rig, wide = k.width * scale >= D.close; if (wide) want(fine, k.id);
        r.close = wide && ShipRig.ready(k.id, true); let ok = k.width >= D.small && ShipRig.ready(k.id) && (grip || !r.lines.length);
        for (const f of r.fits) { if (wide) want(fine, f.id); if (!ShipRig.ready(f.id)) ok = false; else if (!ShipRig.ready(f.id, true)) r.close = false; }
        if (ok) { k.live = tick; rigs.push(r); area += (k.width * scale) ** 2; }
      }
      // A mesh takes 30 to 100 ms: a little per frame, before the ship is in view. Until it is there the sprite draws.
      // In quiet moments drones' and enemies' hulls are built ahead, so a launch or a raid that warps in finds its models ready.
      want(soon, GRIP[0]); want(soon, GRIP[1]);
      if (!ShipRig.prepareStep(soon, BUILD) && !(fine.length && ShipRig.prepareStep(fine, BUILD, true)) && !PLACES.build(BUILD) && !ahead && ShipRig.quiet()) {
        const next = Object.keys(ShipRig.SHIPS).find(id => /^(drone|(vex|krag|nox|pirate)_(fighter|raider|gunship|carrier)$)/.test(id) && !ShipRig.ready(id));
        if (next) { one[0] = next; ShipRig.prepareStep(one, 1); } else ahead = true;
      }
      drawn = rigs.length && ShipRig.render(rigs, scale * Math.min(1, Math.sqrt(D.pixels / area))) ? tick : -9;
    },
    draw(g, o, x, y) { const k = kept.get(o); return !!k && drawn === tick && k.live === tick && (k.drew = k.rig.draw(g, x, y)); },   // never a picture from an older frame
    pace(cpu, gap) { if (!HEADLESS) ShipRig.pace(cpu, gap, drawn === tick && !G.state.docked); },
    drew(o) { const k = kept.get(o); return !!k && k.at === tick && k.drew; },
    // Every beam from a drone to its friend, over the ships, once a frame; what a friend wears is drawn once, whoever helps
    // it. Needs no WebGL.
    beams(g) {
      for (const k of show) { const r = k.rig, f = k.patient; if (!f || r.beamOn <= 0) continue; r.drawBeam(g, k.x, k.y);
        if (r.aim.type !== "shield") f.repair = Math.max(f.repair, r.beamOn); if (r.aim.type !== "repair") f.shieldUp = Math.max(f.shieldUp, r.beamOn); }
      for (const f of seen) { if (f.repair) ShipRig.aura(g, f.side, false, f.x, f.y, f.width * 0.52, f.repair, last); if (f.shieldUp) ShipRig.aura(g, f.side, true, f.x, f.y, f.width * 0.52, f.shieldUp, last); f.repair = f.shieldUp = 0; }
    },
    // Tow lines, over the ships and the loads; they need no WebGL.
    lines(g, o, x, y) { const k = kept.get(o); if (k && k.at === tick) k.rig.drawLines(g, x, y); },
    // Flight has ended: free the ships' part of the shared canvas. Meshes stay for the next take-off.
    rest() { if (open) { open = false; ShipRig.release(); } PLACES.rest(); },
    // A parked ship, nose right, engines cold: drawn once, then only copied. draw(g, x, y) puts its middle there.
    parked(id, width, scale) {
      if (HEADLESS || typeof ShipRig === "undefined" || !ShipRig.SHIPS[id] || !ShipRig.available()) return null;
      const px = Math.ceil(scale * 2) / 2, key = [id, Math.round(width), px, CharRig.revived(), gunsOn(id)].join();
      if (parkedShip.key !== key) {
        const r = ShipRig.create(id, { width, auto: false, cold: true }), c = document.createElement("canvas"), side = Math.ceil(width * 1.1);
        if (!ShipRig.render([r], px)) return null;
        c.width = c.height = Math.ceil(side * px); const x = c.getContext("2d"); x.scale(px, px); r.draw(x, side / 2, side / 2); if (!open) ShipRig.release();
        Object.assign(parkedShip, { key, draw: (g, x, y) => g.drawImage(c, x - side / 2, y - side / 2, side, side) });
      }
      return parkedShip;
    },
  };
})();

// ---- stations, outposts and enemy bases as models (game/station_rig.js) ----
// The one place where their game state becomes model state: STATE below, one function per kind. frame() runs once a frame;
// after it draw(g, o, x, y) puts o's model at a screen place, or returns false: then draw the old picture. A model turns up
// when its meshes are built, a few ms a frame from AHEAD units before it comes into view. Out of sight its picture is freed
// after 2 s, its meshes after 20 s. What a picture may cost is set in ShipRig.DETAIL.places.
const PLACES = (() => {
  const AHEAD = 3200, FADE = 0.5, IDLE = 120, GONE = 1200, kept = new WeakMap(), inView = [], shown = new Set(), rigs = [], soon = [], fine = [], sites = [], wanted = new Map(), one = [];
  const CYAN = 0x22cccc, GREY = 0x9aa7b8, RIVAL = 0xff6a5e, hues = {}, hue = c => hues[c] || (hues[c] = parseInt(c.slice(1), 16));
  let tick = 0, last = 0, dt = 0, G = null, scale = 1, idle = 0, debt = 0;
  const put = (list, id, first) => { if (!list.includes(id)) first ? list.unshift(id) : list.push(id); };

  // k.id is the model, k.rig its state. seen: k was drawn in the last frame too, so a change is news and may be shown as an event.
  const STATE = {
    // Charted stations cannot be fought over. Their lamps run when DOCK works, and turn red for an outlaw, whom their guns fire at.
    station(k, st) {
      const s = G.state, r = k.rig, own = s.playerFaction, land = own && own !== st.faction && politicalRegionAt(st.pos.x, st.pos.y);
      owned(k, land && land.controller === "player" ? CYAN : null);                   // taken by the player from another faction (outpost majority, game/regions.js)
      r.power = G.isNewFind(st) ? NEW_FIND.lamps : 1;
      r.dock = s.atStation && s.dockStationId === st.id ? 1 : 0;
      r.alarm = ForgeNPC.getStatus(st.id).status === "outlaw" ? 1 : 0;
    },
    outpost(k, o, seen) {
      const s = G.state, r = k.rig, mine = o.owner === "player", foe = !mine && o.provoked && !o.capturable, d = Math.hypot(s.x - o.x, s.y - o.y);
      owned(k, mine ? CYAN : o.owner === "rival" ? RIVAL : o.owner === "vex" || o.owner === "krag" || o.owner === "nox" ? null : GREY);
      if (seen && o.shield < k.shield - 0.5) { const a = hitFrom(o, 60); r.hit(a === undefined ? Math.atan2(s.y - o.y, s.x - o.x) : a); }
      if (seen && o.shield + o.armor + o.hull < k.pool - 0.5) k.hurtAt = last;
      k.shield = o.shield; k.pool = o.shield + o.armor + o.hull;
      r.damage = clamp(1 - (o.armor + o.hull) / (o.armorMax + o.hullMax), 0, 1);
      r.power = !mine && o.capturable ? 0 : 1;                                       // defences down: only the pad stays lit
      r.alarm = o.underAttack || foe && d < o.turretRange * 2 || last - k.hurtAt < 4 ? 1 : 0;
      r.dock = d < CONFIG.outpostDockR && !foe ? 1 : 0;
      // the turrets follow the player who comes into range of a hostile platform, else the last target for a while
      const cool = o.turretCooldown || 0; if (seen && cool > k.cool + 100 && s.outpostShots) for (let i = s.outpostShots.length - 1; i >= 0; i--) { const q = s.outpostShots[i]; if (q.x0 === o.x && q.y0 === o.y) { r.fire(Math.atan2(q.y1 - o.y, q.x1 - o.x)); k.aimAt = last; break; } }
      k.cool = cool; if (last - k.aimAt > 2.5) r.aim = foe && d < o.turretRange * 1.1 ? Math.atan2(s.y - o.y, s.x - o.x) : null;
    },
    // No shield, no guns: damage, alarm while its ships fight or it is hit, and the blast that leaves a wreck.
    base(k, b, seen) {
      const r = k.rig, s = G.state; r.owner = hue((ForgeFaction.FACTIONS[b.faction] || {}).color || "#ff5060");
      if (seen && b.hp.hull < k.pool - 0.5) k.hurtAt = last; k.pool = b.hp.hull;
      r.damage = b.destroyed ? 1 : clamp(1 - b.hp.hull / b.hp.hullMax, 0, 1); r.alarm = last - k.hurtAt < 5 || ForgeCombat.getLock().targetId === b.id ? 1 : 0;
      if (b.destroyed && !r.wreck) { if (seen) r.destroy(); else { r.wreck = 1; r.lamp = null; } }
    },
  };
  // A new owner: a wave of light when it happens in view, else just the colour.
  function owned(k, colour) { const r = k.rig; if (r.owner === colour) return; if (k.fresh) r.owner = colour; else r.capture(colour); }

  // The enemy bases are old alien stations that a faction has moved into: which of the two is a matter of the base's
  // number, so a base keeps its look; veins and eye burn in the faction's colour.
  const alien = b => (parseInt(b.id.slice(5), 10) || 0) % 2 ? "alien_station_b" : "alien_station_a";

  const LOOK = { station: st => STATION_TABLE[st.id].model, outpost: o => G.outpostSkin(o), base: b => alien(b) };

  // far: how many units o is outside of the screen.
  function visit(kind, o, at, size) {   // at: what holds its x and y
    const x = at.x, y = at.y, c = G.state.cam, z = c.zoom, far = Math.max(Math.abs(x - c.x) - CONFIG.W / 2 / z, Math.abs(y - c.y) - CONFIG.H / 2 / z / CONFIG.pitch); if (far > AHEAD) return; const id = LOOK[kind](o);
    const width = Math.max(24, size * z), wide = width * scale >= StationRig.CLOSE, near = far < size / 2 + 60, close = StationRig.ready(id, true); put(soon, id, near); if (wide || far < 900) put(fine, id, near); if (!near) return;
    let k = kept.get(o); if (!k) kept.set(o, k = { o, id, rig: null, old: null, fade: 0, fresh: true, at: -9, live: -9, x: 0.5, y: 0.5, shield: 0.5, pool: 0.5, cool: 0.5, hurtAt: -99, aimAt: -99 });
    const p = G.S(x, y), seen = k.at === tick - 1, ready = close || StationRig.ready(id); k.id = id; k.x = p.x; k.y = p.y; k.at = tick;
    if (ready && (!k.rig || k.rig.def.id !== id)) {                                  // first seen, or taken over by another civ: the new model fades in over the old one
      const was = k.rig; k.rig = StationRig.create(id); k.fresh = !was;
      if (was) { const r = k.rig; r.t = was.t; r.owner = was.owner; r.old = was.old; r.wave = was.wave; r.damage = was.damage; r.lamp = was.lamp; if (was.pic) { k.old = was; k.fade = 1; } }
    }
    const r = k.rig; if (!r || !StationRig.ready(r.def.id, true) && !StationRig.ready(r.def.id)) return;
    STATE[kind](k, o, seen && !k.fresh); k.fresh = false; r.advance(dt); r.width = width; r.close = StationRig.ready(r.def.id, true) && (wide || !StationRig.ready(r.def.id));
    const E = CONFIG.EDGE, v = r.see || (r.see = [0, 0, 0, 0]); v[0] = -p.x - E.l; v[1] = -p.y - E.t; v[2] = CONFIG.W + E.r - p.x; v[3] = CONFIG.H + E.b - p.y;
    if (k.old && (k.fade -= dt / FADE) <= 0) { k.old.rest(); k.old = null; }
    k.live = tick; inView.push(k); rigs.push(r); shown.add(k);
  }
  function drop(k) { if (k.rig) k.rig.rest(); if (k.old) k.old.rest(); k.old = null; shown.delete(k); }
  const stale = (id, close) => tick - (wanted.get(close ? id + "+" : id) || 0) > GONE;
  const find = o => { const k = kept.get(o); return k && k.live === tick && k.rig.pic && StationRig.available() ? k : null; };

  function ofSites(ms) {
    debt = Math.max(0, debt - ms); if (debt > 0) return true;
    const from = performance.now(), left = StationRig.prepareStep(sites, ms / 2) > 0 || G.buildSites(ms / 2); debt = performance.now() - from; return left;
  }

  return {
    LAMPS: 64,       // px of width below which the lamps are too small to tell the owner: a ring says it there
    // Once per frame, before FLIGHT and before anything is drawn.
    frame(game, g) {
      if (HEADLESS || typeof StationRig === "undefined") return;
      G = game; const s = G.state; dt = clamp(s.t - last, 0, 0.05); last = s.t; tick++; scale = g.getTransform().a; inView.length = rigs.length = soon.length = fine.length = 0;
      for (const st of ForgeWorld.getStations()) if (st.discovered) visit("station", st, st.pos, 560);
      if (s.outposts) for (const o of s.outposts) if (o.discovered) visit("outpost", o, o, 170);
      for (const b of s.enemyBases) visit("base", b, b, b.r * 2.4);
      sites.length = 0; for (const id of G.siteModels()) put(sites, id); for (const id of G.nextSiteModels()) put(sites, id);
      for (const id of soon) wanted.set(id, tick); for (const id of sites) wanted.set(id, tick); for (const id of fine) wanted.set(id + "+", tick);
      if (tick % 60 === 0) { for (const k of shown) if (tick - k.at > IDLE) drop(k); StationRig.drop(stale); }
      if (rigs.length) { idle = 0; StationRig.render(rigs, scale); } else if (++idle === IDLE) StationRig.release();
    },
    // Builds meshes for ms; true while there are any to build. Called by FLIGHT, after those of the ships in view. Those of a site are
    // many: a frame that took longer than its share is paid for by the next ones.
    build(ms) { return StationRig.available() && (StationRig.prepareStep(soon, ms) > 0 || StationRig.prepareStep(fine, ms, true) > 0 || ofSites(ms)); },
    busy() { return rigs.length > 0; },   // a station, outpost or base is in the picture
    draw(g, o, x, y) {
      const k = find(o); if (!k || !k.rig.draw(g, x, y)) return false;
      if (k.old) { const a = g.globalAlpha; g.globalAlpha = a * k.fade; k.old.width = k.rig.width; k.old.draw(g, x, y); g.globalAlpha = a; } return true;
    },
    // Where o belongs in the drawing order: a model lies under everything that flies, an old picture stands among it.
    under(o, y) { return find(o) ? y - 1e9 : y; },
    // px from its middle up to its highest part, for a label
    top(o) { const k = find(o); return k ? -k.rig.point("top").y : 0; },
    // Screen place of the muzzle that a turret's shot leaves from; null when no model shows there.
    gun(sh) { for (const k of inView) if (k.o.x === sh.x0 && k.o.y === sh.y0 && find(k.o)) { const m = k.rig.muzzle(Math.atan2(sh.y1 - sh.y0, sh.x1 - sh.x0)); return m && { x: k.x + m.x, y: k.y + m.y }; } return null; },
    // Screen place of the landing pad of the station or outpost that stands at x, y; null when no model shows there.
    pad(x, y) { for (const k of inView) { const q = k.o.pos || k.o; if (q.x === x && q.y === y) { if (!find(k.o)) return null; const m = k.rig.point("dock"); m.x += k.x; m.y += k.y; return m; } } return null; },
    rest() { for (const k of shown) drop(k); if (typeof StationRig !== "undefined") StationRig.release(); },
  };
})();

const NEW_FIND = { speed: 250, lamps: 1.8, top: 215, side: 52 };   // the moment a station or a site is found, see stepNewFinds: a faster ship would be past it too soon; how much brighter; px at the screen's edges that belong to the HUD

Object.assign(GAME, {
  // The glow of a loot orb and, for a find, the light that stands over it: one picture for each colour. The glow is 64 wide, the light 256 high on its middle.
  lootLight(col, stands) {
    const all = this._lootLights || (this._lootLights = {}), key = col + stands; if (all[key]) return all[key];
    const c = all[key] = document.createElement("canvas"), up = stands ? 256 : 32, g = c.getContext("2d"); c.width = 64; c.height = up + 32;
    if (stands) {
      const across = g.createLinearGradient(14, 0, 50, 0); for (const [at, a] of [[0, 0], [0.32, 0.22], [0.44, 0.8], [0.5, 1], [0.56, 0.8], [0.68, 0.22], [1, 0]]) across.addColorStop(at, hexA(col, a));
      g.fillStyle = across; g.fillRect(14, 0, 36, up);
      const fade = g.createLinearGradient(0, 0, 0, up); fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(0.55, "rgba(0,0,0,0.6)"); fade.addColorStop(1, "rgba(0,0,0,0.95)");
      g.globalCompositeOperation = "destination-in"; g.fillStyle = fade; g.fillRect(0, 0, 64, up); g.globalCompositeOperation = "source-over";
    }
    const r = g.createRadialGradient(32, up, 0, 32, up, 32); r.addColorStop(0, hexA(col, 0.9)); r.addColorStop(1, hexA(col, 0)); g.fillStyle = r; g.fillRect(0, up - 32, 64, 64); return c;
  },
  nebulaHex(color) { return { cyan: "#4fd6c8", purple: "#b06cff", orange: "#ff9a3c" }[color] || "#8a6cff"; },

  // Shared procedural drone hull — a little arrowhead craft with side nacelles,
  // an engine bloom, a spine highlight, and a glowing cockpit. Used by the fleet
  // escorts and outpost-stationed/guard drones so every drone reads as a ship,
  // not a bare triangle. Drawn in SCREEN space at (x,y), heading `ang`, scale `sz`
  // (≈ hull half-length). opts.thrust:false kills the bloom (for tiny orbiters).
  drawDroneShape(g, x, y, ang, sz, col, opts) {
    opts = opts || {};
    const dark = "#0b0f16", lw = Math.max(0.7, sz * 0.11);
    g.save(); g.translate(x, y); g.rotate(ang);
    if (opts.thrust !== false) {                       // engine bloom aft
      const gr = g.createRadialGradient(-sz * 0.85, 0, 0, -sz * 0.85, 0, sz * 0.85);
      gr.addColorStop(0, hexA(col, 0.75)); gr.addColorStop(1, hexA(col, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(-sz * 0.85, 0, sz * 0.85, 0, TAU); g.fill();
    }
    g.lineJoin = "round"; g.strokeStyle = dark; g.lineWidth = lw;
    g.fillStyle = shade(col, -0.4);                    // side nacelles
    for (const sgn of [-1, 1]) {
      g.beginPath(); g.ellipse(-sz * 0.1, sgn * sz * 0.6, sz * 0.36, sz * 0.2, 0, 0, TAU);
      g.fill(); g.stroke();
    }
    g.fillStyle = col;                                 // main hull (hex arrowhead)
    g.beginPath();
    g.moveTo(sz * 1.05, 0);
    g.lineTo(sz * 0.2, sz * 0.52);
    g.lineTo(-sz * 0.72, sz * 0.34);
    g.lineTo(-sz * 0.52, 0);
    g.lineTo(-sz * 0.72, -sz * 0.34);
    g.lineTo(sz * 0.2, -sz * 0.52);
    g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = hexA("#ffffff", 0.4); g.lineWidth = Math.max(0.5, sz * 0.09);   // spine
    g.beginPath(); g.moveTo(sz * 0.85, 0); g.lineTo(-sz * 0.45, 0); g.stroke();
    g.fillStyle = opts.eye || "#dff6ff";               // cockpit
    g.beginPath(); g.arc(sz * 0.32, 0, sz * 0.19, 0, TAU); g.fill();
    g.restore();
  },

  stationTop(st) { return (PLACES.top(st) || 142 * this.state.cam.zoom - 2) + 6; },   // px from its middle up to its label
  // The moment a station or a heavy body site is found: its name and a line below stand over it and its lamps burn brighter, once.
  // main.js and game/site_log.js put it into s.newFinds, { of, at, npc, name, sub, colour, lines, time, from }, not saved; there it waits until it is in
  // view, the ship slows down and no fight is on, one after the other. of: the station or site; at: its place; npc: a station's number;
  // lines: more to read; time: seconds; from: when its moment began, null: still waiting.
  isNewFind(of) { return this.state.newFinds.some(f => f.of === of && f.from !== null); },
  stepNewFinds() {
    const s = this.state, list = s.newFinds; if (!list.length) return;
    const now = list.findIndex(f => f.from !== null), fight = s.dead || s._battle || s.outpostShots.length || ForgeCombat.getLock().status !== "none";   // _battle: a hostile is after the player (game/objectives.js)
    if (now >= 0) { if (fight || s.t - list[now].from > list[now].time) list.splice(now, 1); return; }
    if (fight || s.galaxyMapOpen || Math.hypot(s.vx, s.vy) > NEW_FIND.speed) return;
    const next = list.find(f => { const p = this.S(f.at.x, f.at.y); return (f.npc == null || ForgeNPC.getStatus(f.npc).status !== "outlaw") && p.x > 0 && p.x < CONFIG.W && p.y > 0 && p.y < CONFIG.H; });
    if (next) next.from = s.t;
  },
  // Over the ships and the fog.
  drawNewFind(g) {
    const f = this.state.newFinds.find(q => q.from !== null); if (!f) return;
    const p = this.S(f.at.x, f.at.y), t = this.state.t - f.from, name = f.name.toUpperCase(), rows = [];
    g.save(); g.globalAlpha = clamp(Math.min(t, f.time - t) / 0.35, 0, 1); g.textAlign = "center";
    g.font = "11px monospace"; for (const line of f.lines) { const full = g.measureText(line).width, fit = full > 262 ? Math.min(262, full / Math.ceil(full / 262) * 1.15) : 262; let row = ""; for (const w of line.split(" ")) if (row && g.measureText(row + " " + w).width > fit) { rows.push(row); row = w; } else row += (row && " ") + w; rows.push(row); }
    let half = Math.max(0, ...rows.map(r => g.measureText(r).width)) / 2 + 10, size = 18; g.font = "bold 18px monospace"; if (g.measureText(name).width > 256) g.font = `bold ${size = 14}px monospace`; half = Math.max(half, g.measureText(name).width / 2 + 10);
    const x = clamp(p.x, half + NEW_FIND.side, CONFIG.W - half - NEW_FIND.side), edge = NEW_FIND.top * Math.min(CONFIG.W / 390, CONFIG.H / 700), y = clamp(p.y - (f.npc == null ? CONFIG.H : this.stationTop(f.of)), edge, CONFIG.H - edge);   // clear of the HUD, which has this scale; a site fills the picture, its name stands at the top
    g.fillStyle = `rgba(5,7,13,${rows.length ? 0.78 : 0.62})`; g.fillRect(x - half, y - 35, half * 2, 44 + (rows.length && 8 + 15 * rows.length));
    g.fillStyle = "#e8edf4"; g.fillText(name, x, y - 16);
    g.font = "bold 11px monospace"; g.fillStyle = f.colour; g.fillText(f.sub, x, y);
    g.font = "11px monospace"; g.fillStyle = "#c3ccd8"; rows.forEach((r, i) => g.fillText(r, x, y + 21 + i * 15));
    g.restore();
  },

  // Sprite width multiplier per class (times hull r). Keep in lockstep with
  // drawEnemyShip / pickAlienAt. Capitals must dwarf fighters on-screen.
  enemySpriteW(cls) {
    return { fighter: 3.2, raider: 3.6, gunship: 4.8, carrier: 5.6 }[cls] || 3.4;
  },

  // HP bar + shield ring + leader name drawn over an ART alien PNG — the bits
  // ForgeFaction.drawAlienShip draws around its hull triangle, replicated here
  // because we swapped that triangle for a faction sprite (screen-space, SF).
  drawAlienStatus(g, al, p, z, isLocked, model) {
    // anchor radius tracks the drawn sprite (r × class width mult / 2 — keep in
    // sync with drawEnemyShip's sprW) so ring/bar/name clear the bigger hulls
    const sprW = this.enemySpriteW(al.shipClass);
    const hp = al.hp || {}, s = (al.r || 13) * sprW * 0.5 * z, clamp01 = v => Math.max(0, Math.min(1, v));
    if (hp.shieldMax > 0 && !model) {
      g.globalAlpha = 0.6 * clamp01((hp.shield || 0) / hp.shieldMax);
      g.strokeStyle = "#4ad2ff"; g.lineWidth = 1;
      g.beginPath(); g.arc(p.x, p.y, s + 4 * z, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    // the always-on mini hull bar is replaced by the rich segmented bar when locked
    if (!isLocked) {
      const barW = 26 * z, by = p.y - s - 8 * z;
      g.fillStyle = "#1c2430"; g.fillRect(p.x - barW / 2, by, barW, 3 * z);
      g.fillStyle = "#ff5060"; g.fillRect(p.x - barW / 2, by, barW * clamp01((hp.hull || 0) / (hp.hullMax || 1)), 3 * z);
      // the model lights its own shield where it is hit; how much is left reads here instead of on a ring
      if (model && hp.shieldMax > 0) {
        g.fillStyle = "#1c2430"; g.fillRect(p.x - barW / 2, by - 3 * z, barW, 2 * z);
        g.fillStyle = "#4ad2ff"; g.fillRect(p.x - barW / 2, by - 3 * z, barW * clamp01((hp.shield || 0) / hp.shieldMax), 2 * z);
      }
    }
    const spec = al.look ? al.look.tag : al.specialistTag || (
      al.packRole === "logi" ? "LOGI"
      : al.packRole === "tackle" ? "SCRAM"
      : al.packRole === "webber" ? "WEB"
      : al.packRole === "neuter" ? "NEUT"
      : al.packRole === "emp" ? "EMP"
      : al.packRole === "torpedo" ? "TORP"
      : al.packRole === "bomber" ? "BOMB"
      : null);
    if (al.isLeader || spec) {
      g.fillStyle = al.look ? al.look.col : spec === "LOGI" ? "#57e6ff"
        : (spec === "WEB" || spec === "SCRAM" || spec === "NEUT" || spec === "EMP") ? "#ff8a3c"
        : (spec === "TORP" || spec === "BOMB") ? "#ffd24a"
        : (al.color || "#e8edf4");
      g.font = "bold " + Math.max(1, Math.round(8 * z)) + "px monospace";
      g.textAlign = "center"; g.textBaseline = "bottom";
      const tag = spec || (al.name || al.faction);
      g.fillText(tag, p.x, p.y - s - (isLocked ? 20 : 11) * z);
      g.textAlign = "left"; g.textBaseline = "alphabetic";
    }
  },

  // Width of the player's hull over CONFIG.shipR, stepping up per hull so the
  // progression reads in flight (and on the pad, which scales by the same ratio).
  hullWidth(key) {
    return { vulture: 5.0, atlas: 6.0, aegis: 6.8,
             krag_ironclad: 6.6, krag_warbarge: 7.6, krag_dreadnought: 8.8,
             vex_lance: 6.8, vex_saber: 7.8, vex_executor: 9.0,
             nox_veil: 7.8, nox_umbra: 9.0, nox_eclipse: 10.4 }[key] || 5.4;
  },
  hullKeyNow() { const a = this.activeShip(); return (a && a.hullKey) || "vulture"; },
  // Length of the first tow link, middle to middle: hull and load, as large as they are drawn at any heading, lie side by
  // side on the screen, where the flight plane is foreshortened. No floater's picture reaches further than 38 from its middle.
  firstLink(t) { return (this.hullWidth(this.hullKeyNow()) / 2 * CONFIG.shipR + (t.arr === "rocks" ? this.towRadius(t) * 1.22 : 38)) / CONFIG.pitch; },
  // Home miners steer onto their station centre (npc.js): parked there they
  // would draw over the station. The ones out at the ore rings still show.
  minerDocked(m) {
    const hs = (this.state._npcStations || []).find(h => h.id === m.stationId);
    return !!hs && (m.x - hs.x) * (m.x - hs.x) + (m.y - hs.y) * (m.y - hs.y) < CONFIG.dockR * CONFIG.dockR;
  },

  // Enemy ship: the model, else its sprite, else a procedural hull whose
  // silhouette + size vary by CLASS (fighter/raider/gunship/carrier, from
  // tier+leader in faction.js), tinted the faction colour. True = the model drew.
  drawEnemyShip(g, al, p, z) {
    const col = al.color || "#e8edf4", cls = al.shipClass || "fighter";
    const R = (al.r || 12) * z, s = this.state, dark = "#0c1420";
    // Clay fleet sprite first (sprites/space/, per faction × class). Width tracks
    // the class hull radius (HULLR_BY_CLASS in faction.js) so a squad reads as a
    // capital ship + escorts; carriers get an extra bump for flagship drama.
    // Sprites are top-down, nose right at angle 0 — same convention as the
    // procedural hulls. Falls back to the tinted procedural shape (headless /
    // missing art).
    // Size ladder @ z=1: fighter ~45 / raider ~80 / gunship ~173 / carrier ~314.
    const sprW = this.enemySpriteW(cls);

    // Warp-in portal (staggered arrivals from quest skirmish / ambush).
    if (al._warpIn && (al._warpIn.t || 0) >= 0) {
      const k = Math.max(0, Math.min(1, al._warpIn.t / (al._warpIn.dur || 0.9)));
      const ringR = (18 + 42 * (1 - k)) * z;
      g.globalAlpha = 0.35 + 0.55 * (1 - k);
      g.strokeStyle = "#ff8a3c"; g.lineWidth = Math.max(1.2, 2.2 * z * (1 - k * 0.5));
      g.beginPath(); g.arc(p.x, p.y, ringR, 0, TAU); g.stroke();
      g.strokeStyle = "#57e6ff"; g.lineWidth = Math.max(1, 1.4 * z);
      g.beginPath(); g.arc(p.x, p.y, ringR * 0.55, 0, TAU); g.stroke();
      g.globalAlpha = Math.min(1, k * 1.15);
      const model = FLIGHT.draw(g, al, p.x, p.y);
      const drew = model || ART.draw(g, "ship_" + (al.faction || "vex") + "_" + cls, p.x, p.y, R * sprW * (0.2 + 0.8 * k), al.angle || 0);
      g.globalAlpha = 1;
      if (drew) return model;
      // art missing: the procedural hull below, at full size
    }

    if (FLIGHT.draw(g, al, p.x, p.y)) return true;
    if (ART.draw(g, "ship_" + (al.faction || "vex") + "_" + cls, p.x, p.y, R * sprW, al.angle || 0))
      return false;
    const pulse = 0.55 + 0.45 * Math.sin((s.t || 0) * 8 + (al._jitter || 0) * 9);
    g.save(); g.translate(p.x, p.y); g.rotate(al.angle || 0);
    const eng = (x, y, rr) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, hexA(col, 0.85 * pulse)); gr.addColorStop(1, hexA(col, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
    };
    g.lineJoin = "round"; g.strokeStyle = "#0a0f18"; g.lineWidth = Math.max(1, 1.2 * z);
    const cockpit = (x, r) => { g.fillStyle = "#dff6ff"; g.beginPath(); g.arc(x, 0, r, 0, TAU); g.fill(); };
    if (cls === "fighter") {
      eng(-R * 0.9, 0, R * 0.7);
      g.fillStyle = col; g.beginPath();
      g.moveTo(R * 1.15, 0); g.lineTo(-R * 0.6, R * 0.75); g.lineTo(-R * 0.25, 0); g.lineTo(-R * 0.6, -R * 0.75);
      g.closePath(); g.fill(); g.stroke();
      cockpit(R * 0.4, R * 0.17);
    } else if (cls === "raider") {
      eng(-R * 0.9, R * 0.35, R * 0.55); eng(-R * 0.9, -R * 0.35, R * 0.55);
      g.fillStyle = col; g.beginPath();
      g.moveTo(R * 1.25, 0); g.lineTo(-R * 0.15, R * 0.95); g.lineTo(-R * 0.85, R * 0.5); g.lineTo(-R * 0.5, 0);
      g.lineTo(-R * 0.85, -R * 0.5); g.lineTo(-R * 0.15, -R * 0.95);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = dark; g.beginPath(); g.moveTo(R * 0.75, 0); g.lineTo(-R * 0.25, R * 0.22); g.lineTo(-R * 0.25, -R * 0.22); g.closePath(); g.fill();
      cockpit(R * 0.5, R * 0.15);
    } else if (cls === "gunship") {
      eng(-R * 1.0, R * 0.4, R * 0.5); eng(-R * 1.0, -R * 0.4, R * 0.5);
      g.fillStyle = dark;   // side gun pods
      g.fillRect(-R * 0.15, R * 0.55, R * 0.95, R * 0.3); g.strokeRect(-R * 0.15, R * 0.55, R * 0.95, R * 0.3);
      g.fillRect(-R * 0.15, -R * 0.85, R * 0.95, R * 0.3); g.strokeRect(-R * 0.15, -R * 0.85, R * 0.95, R * 0.3);
      g.fillStyle = col; g.beginPath();   // hex hull
      g.moveTo(R * 1.2, 0); g.lineTo(R * 0.5, R * 0.62); g.lineTo(-R * 0.8, R * 0.55); g.lineTo(-R * 1.0, 0);
      g.lineTo(-R * 0.8, -R * 0.55); g.lineTo(R * 0.5, -R * 0.62);
      g.closePath(); g.fill(); g.stroke();
      cockpit(R * 0.4, R * 0.2);
    } else {   // carrier / flagship
      eng(-R * 1.15, R * 0.45, R * 0.6); eng(-R * 1.15, 0, R * 0.72); eng(-R * 1.15, -R * 0.45, R * 0.6);
      g.fillStyle = col; g.beginPath();   // long deck hull
      g.moveTo(R * 1.35, 0); g.lineTo(R * 0.95, R * 0.48); g.lineTo(-R * 1.0, R * 0.62); g.lineTo(-R * 1.2, R * 0.32);
      g.lineTo(-R * 1.2, -R * 0.32); g.lineTo(-R * 1.0, -R * 0.62); g.lineTo(R * 0.95, -R * 0.48);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = dark; g.fillRect(-R * 0.95, -R * 0.3, R * 1.75, R * 0.6);   // flight deck
      g.fillStyle = hexA(col, 0.35 + 0.4 * pulse); g.fillRect(-R * 1.2, -R * 0.24, R * 0.24, R * 0.48);   // hangar mouth
      g.fillStyle = col; g.beginPath();   // bridge tower
      g.moveTo(R * 0.15, R * 0.12); g.lineTo(R * 0.6, 0); g.lineTo(R * 0.15, -R * 0.12); g.closePath(); g.fill(); g.stroke();
      cockpit(R * 0.35, R * 0.1);
      g.fillStyle = "#ffd24a";   // deck running lights
      for (let i = -2; i <= 2; i++) { const lx = -R * 0.15 + i * R * 0.3, lr = Math.max(0.6, 1.1 * z);
        g.beginPath(); g.arc(lx, R * 0.5, lr, 0, TAU); g.fill();
        g.beginPath(); g.arc(lx, -R * 0.5, lr, 0, TAU); g.fill(); }
    }
    g.restore();
  },

  // Locked-target health bar: a segmented shield→armor→hull strip floating above
  // whatever the player has locked (enemy ship, enemy base, or hostile outpost).
  // Blue drains first, then yellow, then red — a clear "keep fighting or bail?" read.
  drawLockedHealthBar(g) {
    if (HEADLESS) return;
    const s = this.state, lock = ForgeCombat.getLock();
    if (!lock || lock.targetId == null || lock.status === "none") return;
    const t = this.findCombatTarget(lock.targetId);
    if (!t || t.kind === "rock" || t.takeDamage) return;   // a part of a site has bars of its own
    const hp = t.hp || {};
    const shield = hp.shield != null ? hp.shield : (t.shield || 0);
    const shieldMax = hp.shieldMax != null ? hp.shieldMax : (t.shieldMax || 0);
    const armor = hp.armor != null ? hp.armor : (t.armor || 0);
    const armorMax = hp.armorMax != null ? hp.armorMax : (t.armorMax || 0);
    const hull = hp.hull != null ? hp.hull : (t.hull || 0);
    const hullMax = hp.hullMax != null ? hp.hullMax : (t.hullMax || 0);
    const totalMax = shieldMax + armorMax + hullMax;
    if (totalMax <= 0) return;
    const z = s.cam.zoom, p = this.SF(t.x, t.y);
    let tr = t.r || (t.kind === "outpost" ? 34 : 14);
    if (t.shipClass) tr = (t.r || 14) * this.enemySpriteW(t.shipClass) * 0.45;
    const barW = Math.max(56, (tr * 2 + 30) * z), barH = 6 * z;
    const bx = p.x - barW / 2, by = p.y - (tr + 20) * z;
    g.fillStyle = "rgba(6,10,18,0.85)"; g.fillRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);   // backing
    let x = bx;
    const seg = (cur, max, col) => {
      if (max <= 0) return;
      const w = barW * (max / totalMax);
      g.fillStyle = "#1c2430"; g.fillRect(x, by, w, barH);
      g.fillStyle = col; g.fillRect(x, by, w * clamp(cur / max, 0, 1), barH);
      x += w;
      g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, by); g.lineTo(x, by + barH); g.stroke();
    };
    seg(shield, shieldMax, "#4ad2ff");
    seg(armor, armorMax, "#ffb040");
    seg(hull, hullMax, "#ff5060");
    g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = 1; g.strokeRect(bx, by, barW, barH);
    const label = (t.name || (t.kind === "outpost" ? "OUTPOST" : t.kind === "enemyBase" ? "ENEMY BASE" : t.faction) || "TARGET").toUpperCase();
    g.fillStyle = "#e8edf4"; g.font = "bold " + Math.max(7, Math.round(8 * z)) + "px monospace";
    g.textAlign = "center"; g.textBaseline = "bottom";
    g.fillText(label, p.x, by - 3 * z);
    g.textAlign = "left"; g.textBaseline = "alphabetic";
  },

  drawSelectRing(g, pt, rad, color, z) {
    const r = Math.max(6, rad), c = r * 0.5;
    g.strokeStyle = color; g.lineWidth = Math.max(1, 1.6 * z);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = pt.x + sx * r, y = pt.y + sy * r;
      g.beginPath(); g.moveTo(x - sx * c, y); g.lineTo(x, y); g.lineTo(x, y - sy * c); g.stroke();
    }
  },

  drawPlanetRing(g, p, sp, z, front) {
    const P = CONFIG.pitch, def = CONFIG.planetDefs[p.type];
    if (!def) return;
    if (!front) {
      g.strokeStyle = def.ring; g.globalAlpha = 0.10;
      g.lineWidth = Math.max(1, p.r * (CONFIG.pRingOut - CONFIG.pRingIn) * 0.5 * z);
      g.beginPath(); g.ellipse(sp.x, sp.y, p.r * 1.8 * z, p.r * 1.8 * z * P, 0, 0, TAU); g.stroke();
    }
    g.fillStyle = def.ring; g.globalAlpha = 0.7;
    for (const d of p.dots) {
      const wy = Math.sin(d.a) * d.u * p.r;
      if (front ? wy <= 0 : wy > 0) continue;
      const x = sp.x + Math.cos(d.a) * d.u * p.r * z, y = sp.y + wy * z * P;
      const sz = Math.max(0.8, d.s * z);
      g.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    }
    g.globalAlpha = 1;
  },

  drawStar(g, z) {
    const sp = this.S(0, 0), P = CONFIG.pitch;
    const sr = CONFIG.STAR_RADIUS * z;
    if (sp.x < -sr * 1.3 || sp.x > CONFIG.W + sr * 1.3 || sp.y < -sr * 1.3 || sp.y > CONFIG.H + sr * 1.3) return;
    const grd = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sr * 1.3);
    grd.addColorStop(0, "rgba(255,240,200,0.9)");
    grd.addColorStop(0.3, "rgba(255,200,80,0.6)");
    grd.addColorStop(0.7, "rgba(255,140,40,0.15)");
    grd.addColorStop(1, "rgba(255,100,20,0)");
    g.fillStyle = grd; g.beginPath(); g.arc(sp.x, sp.y, sr * 1.3, 0, TAU); g.fill();
    const core = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sr);
    core.addColorStop(0, "#fffbe8");
    core.addColorStop(0.6, "#ffd060");
    core.addColorStop(1, "#cc8020");
    g.fillStyle = core; g.beginPath(); g.arc(sp.x, sp.y, sr, 0, TAU); g.fill();
  },

  drawMoon(g, moon, z) {
    const sp = this.S(moon.x, moon.y);
    const mr = Math.max(2, moon.r * z);
    if (sp.x < -mr || sp.x > CONFIG.W + mr || sp.y < -mr || sp.y > CONFIG.H + mr) return;
    // Clay moon variants, hashed off the moon's stable orbit anchor so each
    // moon keeps its face; baked-sprite fallback.
    const mh = (Math.abs((moon.ox || moon.x) * 13 + (moon.oy || moon.y) * 7) | 0) % 3;
    if (!ART.draw(g, "moon_" + "abc"[mh], sp.x, sp.y, moon.r * 2.05 * z, 0))
      SPRITES.draw(g, "moon", sp.x, sp.y, moon.r / 50 * z, 0);
  },

  // The dial is a LOCAL instrument. Rim-clamped markers are filtered to
  // CONFIG.minimapLocalR (a ~5×5 region window) — previously every discovered
  // outpost and station in the galaxy clamped to the rim, so late game the dial
  // was a solid ring of diamonds telling you nothing about where you actually are.
  buildMinimap() {
    const s = this.state, stations = ForgeWorld.getStations();
    const rg = s.derived.scanRange * 1.15, rg2 = rg * rg;   // only rocks on the disc — 1000+ rocks would swamp the HUD pass
    const lr = CONFIG.minimapLocalR, lr2 = lr * lr;
    const near = (x, y) => { const dx = x - s.x, dy = y - s.y; return dx * dx + dy * dy <= lr2; };
    return {
      range: s.derived.scanRange,
      ship: { x: s.x, y: s.y },
      planets: s.planets.filter(p => this.isTileExplored(p.x, p.y))
        .map(p => ({ x: p.x, y: p.y, r: p.r, mid: CONFIG.planetDefs[p.type].mid })),
      rocks: s.rocks.filter(r => { if (!r.active) return false; const dx = r.x - s.x, dy = r.y - s.y; return dx * dx + dy * dy <= rg2; })
        .map(r => ({ x: r.x, y: r.y, color: r.col })),
      outposts: (s.outposts || []).filter(o => o.discovered && near(o.x, o.y))
        .map(o => ({ x: o.x, y: o.y, color: this.outpostFactionCol(o),
          owned: o.owner === "player", attacked: !!o.underAttack })),
      sites: (s.sites || []).filter(t => t.discovered && near(t.x, t.y))
        .map(t => ({ x: t.x, y: t.y, color: (SITE_DEFS[t.type] || {}).mapCol || "#9fb4c8",
          fortified: this.siteStands(t) })),
      // survey contacts: position only, identity withheld until you fly there
      contacts: this.scanContactsNear(s.x, s.y, lr),
      stations: stations.filter(st => st.discovered && near(st.pos.x, st.pos.y))
        .map(st => ({ x: st.pos.x, y: st.pos.y, id: st.id,
          discovered: st.discovered, home: st.id === s.homeStationId, rep: st.reputation })),
    };
  },

  // drawFogOverlay lives in world/fog.js (inked star-chart) — it loads after this
  // file so its version wins the Object.assign. Call site is unchanged.

  // Battle sky: full-screen nebula plate instead of the bright campaign sun.
  // Parallax drifts slowly with the camera so the plate feels like deep space.
  drawBattleSky(g) {
    if (HEADLESS) return;
    const s = this.state, sky = s.battle && s.battle.sky;
    const W = CONFIG.W, H = CONFIG.H;
    g.fillStyle = (sky && sky.fill) || "#050816";
    g.fillRect(0, 0, W, H);
    const plate = (sky && sky.plate) || "nebula_blue";
    const sc = (sky && sky.scale) || 1.2;
    const px = (sky && sky.px) || 0, py = (sky && sky.py) || 0;
    // gentle parallax from camera
    const driftX = -(s.cam.x || 0) * 0.012 + px;
    const driftY = -(s.cam.y || 0) * 0.012 + py;
    const wPx = Math.max(W, H) * sc * 1.35;
    let drew = false;
    if (typeof ART !== "undefined" && ART.draw) {
      g.globalAlpha = 0.72;
      drew = ART.draw(g, plate, W * 0.5 + driftX, H * 0.45 + driftY, wPx, 0);
      // second softer plate offset for depth
      if (drew) {
        g.globalAlpha = 0.28;
        ART.draw(g, plate, W * 0.62 - driftX * 0.4, H * 0.58 - driftY * 0.4, wPx * 0.85, 0.3);
      }
      g.globalAlpha = 1;
    }
    if (!drew) {
      // procedural fall-back wash
      const col = (sky && sky.glow) || "rgba(70,120,220,0.22)";
      const grd = g.createRadialGradient(W * 0.5 + driftX, H * 0.4 + driftY, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      grd.addColorStop(0, col);
      grd.addColorStop(0.55, "rgba(20,30,60,0.25)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
    }
    // soft vignette so the plate doesn't wash out ships
    const vig = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.45)");
    g.fillStyle = vig; g.fillRect(0, 0, W, H);
  },

  drawWorld(g) {
    if (HEADLESS) return;
    this.stepNewFinds(); PLACES.frame(this, g); FLIGHT.frame(this, g); this.siteFrame(g.getTransform().a);
    const s = this.state, c = s.cam, z = c.zoom, P = CONFIG.pitch, cam = this.drawCamera();
    const inBattle = s.playMode === "battle";
    const reach = Math.max(CONFIG.W, CONFIG.H) * 0.6 / z + 220, inReach = (o, radius) => { const dx = o.x - c.x, dy = o.y - c.y, R = reach + radius; return dx * dx + dy * dy <= R * R; };   // takes o whole: hundreds of rocks are asked every frame, and numbers handed over one by one are garbage
    const isWorldVisible = (wx, wy, radius = 50) => { const dx = wx - c.x, dy = wy - c.y, R = reach + radius; return dx * dx + dy * dy <= R * R; };
    if (inBattle) {
      this.drawBattleSky(g);
    } else {
      g.fillStyle = "#05070d"; g.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
    // 3-layer parallax star field
    const starCol = (inBattle && s.battle && s.battle.sky && s.battle.sky.star) || "#bfd0e8";
    const W = CONFIG.W, H = CONFIG.H, cx = c.x, cy = c.y; g.fillStyle = starCol;
    for (const st of STARS) {
      const sx = (st.x - cx * st.z) * z + W / 2, sy = (st.y - cy * st.z) * z + H / 2;
      const wx = ((sx % W) + W) % W, wy = ((sy % H) + H) % H;
      g.globalAlpha = st.b * (0.3 + st.z * 0.7) * (inBattle ? 0.85 : 1);
      const px = st.z > 0.7 ? 2 : 1; g.fillRect(wx, wy, px, px);
    }
    g.globalAlpha = 1;

    // Campaign: bright central sun. Battle: nebula sky only (no washed-out sun).
    if (!inBattle) this.drawStar(g, z);

    // orbital ring guides (faint) — campaign solar system only
    if (!inBattle) {
      const starS = this.S(0, 0);
      for (const pdef of CONFIG.solarPlanets) {
        const rr = pdef.orbit * z;
        if (rr < 2) continue;
        g.strokeStyle = "rgba(60,80,110,0.08)"; g.lineWidth = 1;
        g.beginPath(); g.ellipse(starS.x, starS.y, rr, rr * P, 0, 0, TAU); g.stroke();
      }
    }

    // nebula clouds (ForgeWorld) — campaign atmosphere; battle uses full-screen plate
    if (!inBattle) for (const neb of ForgeWorld.getNebulas()) {
      const col = this.nebulaHex(neb.color), np = this.S(neb.pos.x, neb.pos.y), rr = neb.radius * z;
      if (np.x < -rr || np.x > CONFIG.W + rr || np.y < -rr || np.y > CONFIG.H + rr) continue;
      const grd = g.createRadialGradient(np.x, np.y, 0, np.x, np.y, rr);
      // belt clouds are flagged dense → thicker core
      grd.addColorStop(0, hexA(col, neb.dense ? 0.30 : 0.20));
      grd.addColorStop(0.55, hexA(col, neb.dense ? 0.14 : 0.09));
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd; g.beginPath(); g.ellipse(np.x, np.y, rr, rr * P, 0, 0, TAU); g.fill();
    }
    // planets: back ring → globe → front ring. Moons are drawn AFTER the parent
    // cull — they orbit at ~2.5–4× planet r (Selene at Mira), while the cull box
    // only covers the globe/rings (~pRingOut×r). At Mira station (≈2.8×r out),
    // zooming in used to drop Mira off-screen and skip Selene even when the moon
    // was still on camera. drawMoon() has its own screen cull.
    for (const p of s.planets) {
      const sp = this.S(p.x, p.y), ext = p.r * CONFIG.pRingOut * z + 20;
      const planetVis = !(sp.x < -ext || sp.x > CONFIG.W + ext || sp.y < -ext || sp.y > CONFIG.H + ext);
      if (planetVis) {
        if (p.dots && p.dots.length) this.drawPlanetRing(g, p, sp, z, false);
        // Clay planet globe per planetDefs type (region variants reuse the nearest
        // concept); rings stay procedural above/below. Baked-sprite fallback.
        const pKey = { ice_world: "planet_ice", fire_world: "planet_lava" }["" + p.type] || ("planet_" + p.type);
        if (!ART.draw(g, pKey, sp.x, sp.y, p.r * 2.05 * z, 0))
          SPRITES.draw(g, this.planetSprite(p.type), sp.x, sp.y, p.r * z / 230, 0);
        if (p.dots && p.dots.length) this.drawPlanetRing(g, p, sp, z, true);
      }
      for (const m of (p.moons || [])) this.drawMoon(g, m, z);
    }
    // ore ring guides around home station (n:0 exotic ores have no home ring)
    const base = this.S(this._oreCenter ? this._oreCenter.x : 0, this._oreCenter ? this._oreCenter.y : 0);
    for (const ring of CONFIG.rings) {
      if (!ring.n) continue;
      g.strokeStyle = "rgba(90,110,150,0.13)"; g.lineWidth = 1;
      g.beginPath(); g.ellipse(base.x, base.y, ring.r * z, ring.r * z * P, 0, 0, TAU); g.stroke();
    }
    // dormant mining-field markers (the zoomed-out "discoverable zones")
    this.drawFields(g, z);
    // depth-sorted static entities
    const items = [];
    for (const st of ForgeWorld.getStations()) {
      if (!st.discovered) continue;
      if (!isWorldVisible(st.pos.x, st.pos.y, 300)) continue;   // tall twin-torus station → wider cull margin
      const pt = this.S(st.pos.x, st.pos.y);
      items.push({ y: PLACES.under(st, st.pos.y), f: () => {
        // warp-active (charted) station → portal behind the hull (larger, so its ring
        // frames it); fall back to the pulsing purple ellipse when the PNG is absent
        if (st.warpActive && !ART.draw(g, "warp_gate", pt.x, pt.y, 370 * z, 0)) {
          g.strokeStyle = `rgba(150,110,255,${0.5 + Math.sin(s.t * 3) * 0.2})`; g.lineWidth = Math.max(1, 2 * z);
          g.beginPath(); g.ellipse(pt.x, pt.y, 42 * z, 42 * z * P, 0, 0, TAU); g.stroke();
        }
        // Stations are the sector landmarks (native draw width 500→560px @
        // z=1, Phase 2 size bump). Scales ×z like the ship/rocks, but with a
        // 24px screen-size floor so the landmark stays findable at max
        // zoom-out (z=0.08 → 45px today; the floor only binds if the zoom
        // range ever widens).
        const stW = Math.max(24, 560 * z), model = PLACES.draw(g, st, pt.x, pt.y);
        if (!model && !ART.draw(g, "station_" + st.faction, pt.x, pt.y, stW, 0))
          SPRITES.draw(g, "station", pt.x, pt.y, stW / 240, 0);   // procedural fallback at the same width (native 240px)
        if (z > 0.22 && !this.isNewFind(st)) { g.font = `bold ${Math.max(9, 11 * z) | 0}px monospace`; g.textAlign = "center";
          g.fillStyle = st.id === s.homeStationId ? "#7fd0ff" : "#cdd8e6";
          g.fillText((st.id === s.homeStationId ? "⌂ " : "") + st.name, pt.x, pt.y - this.stationTop(st)); g.textAlign = "left"; }
      } });
    }
    const battleRocks = s.playMode === "battle";
    // Only what is in reach gets as far as a function of its own: a loop whose body holds one makes garbage for every rock.
    const rock = r => {
      const pt = this.S(r.x, r.y);
      // Battle scenery: skip tint/gradient path (fill-rate + CPU on iOS)
      if (battleRocks && r.battle) {
        items.push({ y: r.y, f: () => {
          const rh = (parseInt(String(r.id).slice(2), 10) || 0);
          const rKey = "asteroid_" + "abc"[rh % 3];
          if (!ART.draw(g, rKey, pt.x, pt.y, r.size * 40 * z, r.rot || 0) &&
              !ART.draw(g, "asteroid", pt.x, pt.y, r.size * 40 * z, r.rot || 0)) {
            g.fillStyle = r.col || "#8a8070";
            g.beginPath(); g.arc(pt.x, pt.y, Math.max(3, r.size * 14 * z), 0, TAU); g.fill();
          }
        } });
        return;
      }
      items.push({ y: r.y, f: () => {
        if (r.outer) {
          const gr = Math.max(6, r.size * 30 * z);
          const grd = g.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, gr);
          grd.addColorStop(0, hexA(r.col, 0.3)); grd.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = grd; g.beginPath(); g.arc(pt.x, pt.y, gr, 0, TAU); g.fill();
        }
        const rh = (parseInt(String(r.id).slice(2), 10) || 0);
        const rKey = r.size >= 1.7 ? "planetoid_" + "abc"[rh % 3]
          : (r.type === "gold" || r.type === "platinum" || r.type === "iridium" ||
             r.type === "cryonite" || r.type === "solarite") ? "asteroid_crystal"
          : "asteroid_" + "abc"[rh % 3];
        if (!ART.drawTint(g, rKey, pt.x, pt.y, r.size * 44 * z, r.rot, hexA(r.col, 0.45)) &&
            !ART.drawTint(g, "asteroid", pt.x, pt.y, r.size * 44 * z, r.rot, hexA(r.col, 0.45)))
          SPRITES.draw(g, this.spriteKey(r), pt.x, pt.y, r.size * 20 / 26 * z, r.rot);
        if (r.hitFlash > 0) { g.globalAlpha = r.hitFlash * 2.5; g.fillStyle = "#ffffff";
          g.beginPath(); g.arc(pt.x, pt.y, r.size * 20 * z, 0, TAU); g.fill(); g.globalAlpha = 1; }
        if (r.hp < r.maxHp) { const bw = Math.max(16, r.size * 34 * z), by = pt.y - r.size * 22 * z - 6;
          g.fillStyle = "#1c2430"; g.fillRect(pt.x - bw / 2, by, bw, 3);
          g.fillStyle = "#ff8f6b"; g.fillRect(pt.x - bw / 2, by, bw * Math.max(0, r.hp / r.maxHp), 3); }
      } });
    };
    for (const r of s.rocks) if (r && r.active !== false && inReach(r, r.size * 20)) rock(r);
    const floater = j => {
      const pt = this.S(j.x, j.y);
      // Real PNG hero shot per junk type (junk_can/panel/crate/debris). ×3.6
      // (was ×5, 2026-07-17 look/feel pass): salvage should read as pickups a
      // notch under the ore rocks, not compete with them for the screen.
      items.push({ y: j.y, f: () => {
        if (!ART.draw(g, j.key, pt.x, pt.y, j.r * 3.6 * z, j.rot))
          SPRITES.draw(g, j.key, pt.x, pt.y, j.r * 2.6 / SPRITES.defs[j.key].w * z, j.rot); } }); };
    for (const j of s.junk) if (j.active && inReach(j, j.r)) floater(j);
    for (const b of s.enemyBases) {
      if (!isWorldVisible(b.x, b.y, b.r * 2)) continue;
      const pt = this.S(b.x, b.y);
      items.push({ y: PLACES.under(b, b.y), f: () => this.drawEnemyBase(g, b, pt, z) });
    }
    this.drawOutposts(g, items, isWorldVisible, z);
    this.drawObstacles(g, items, isWorldVisible, z);   // large non-minable terrain bodies
    this.drawSites(g, items, isWorldVisible, z);       // region landmark sites (game/sites.js)
    const shipS = this.S(s.x, s.y);
    items.push({ y: s.y, f: () => {
      if (s.invuln > 0 && (s.t * 10 | 0) % 2) g.globalAlpha = 0.45;
      const model = FLIGHT.draw(g, s, shipS.x, shipS.y);
      g.globalAlpha = 1;
      if (model) return;
      // the old sprite, with its engine glow and shield ring
      const glow = Math.max(s.charge, s.flare);
      if (glow > 0.02) { const gx = shipS.x - Math.cos(s.heading) * 18 * z, gy = shipS.y - Math.sin(s.heading) * 18 * z * P;
        const gr = Math.max(2, (3 + glow * 11) * z);
        const grd = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
        grd.addColorStop(0, chargeColor(glow)); grd.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grd; g.beginPath(); g.arc(gx, gy, gr, 0, TAU); g.fill(); }
      if (s.invuln > 0 && (s.t * 10 | 0) % 2) g.globalAlpha = 0.45;
      const hullKey = this.hullKeyNow();
      if (!ART.draw(g, "ship_" + hullKey, shipS.x, shipS.y, CONFIG.shipR * this.hullWidth(hullKey) * z, s.heading))
        SPRITES.draw(g, "ship", shipS.x, shipS.y, 0.68 * z, s.heading);   // procedural fallback (headless / pre-load)
      g.globalAlpha = 1;
      if (s.hp.shield > 0 && s.hp.shieldMax > 0) {
        const sr = (CONFIG.shipR + 7) * z, a = 0.18 + (s.shieldFlash || 0) * 1.6 + 0.12 * (s.hp.shield / s.hp.shieldMax);
        g.strokeStyle = `rgba(125,249,255,${Math.min(0.9, a)})`; g.lineWidth = Math.max(1, 2 * z);
        g.beginPath(); g.ellipse(shipS.x, shipS.y, sr, sr * P, 0, 0, TAU); g.stroke();
      }
    } });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.f();

    // dynamic Forge entities (flat plane)
    for (const st of s._npcStations || []) {
      if (ForgeNPC.getStatus(st.id).status !== "outlaw") continue;
      g.save(); g.translate(0, CONFIG.H / 2 * (1 - P)); g.scale(1, P);   // round the station, which stands on the pitched plane
      ForgeNPC.drawTurretRange(g, st, cam); g.restore();
    }
    for (const m of s.miners) {
      if (m.state === "DEAD" || !isWorldVisible(m.x, m.y, 30)) continue;
      if (this.minerDocked(m)) continue;
      const mp = this.SF(m.x, m.y);
      const drew = FLIGHT.draw(g, m, mp.x, mp.y) || ART.draw(g, "drone_t0", mp.x, mp.y, 9 * z * 2.6, m.angle || 0);
      ForgeNPC.drawNPCShip(g, m, cam, { skipHull: drew });   // hull bar; a diamond when there is no art
    }
    const lockId = ForgeCombat.getLock().targetId;
    for (const al of s.aliens) {
      const visR = (al.r || 15) * this.enemySpriteW(al.shipClass) * 0.6;
      if (al.state === "DEAD" || !isWorldVisible(al.x, al.y, visR)) continue;
      const ap = this.SF(al.x, al.y);
      const model = this.drawEnemyShip(g, al, ap, z);
      this.drawAlienStatus(g, al, ap, z, al.id === lockId, model);   // shield ring + hull bar / leader name
      if (al._logiBeam && al.state !== "DEAD") {
        const bp = this.SF(al._logiBeam.x, al._logiBeam.y);
        g.strokeStyle = hexA(al._logiBeam.col || "#57d1c9", 0.55); g.lineWidth = Math.max(1.2, 2 * z);
        g.setLineDash([5 * z, 4 * z]);
        g.beginPath(); g.moveTo(ap.x, ap.y); g.lineTo(bp.x, bp.y); g.stroke();
        g.setLineDash([]);
      }
      // Multi-target hardpoints on gunships/carriers.
      if (al.subsystems && al.subsystems.length) {
        if (typeof ForgeFaction !== "undefined" && ForgeFaction.syncSubsystems)
          ForgeFaction.syncSubsystems(al);
        for (const sub of al.subsystems) {
          if (!sub || sub.dead) continue;
          const sp = this.SF(sub.x, sub.y);
          const locked = sub.id === lockId;
          const pulse = 0.55 + Math.sin((s.t || 0) * 7 + (sub.angOff || 0)) * 0.25;
          const rr = Math.max(4, (sub.r || 12) * z * (locked ? 1.15 : 0.9));
          g.strokeStyle = hexA(sub.color || "#ffd24a", locked ? 0.95 : 0.55 * pulse);
          g.lineWidth = Math.max(1.2, (locked ? 2.4 : 1.6) * z);
          g.beginPath(); g.arc(sp.x, sp.y, rr, 0, TAU); g.stroke();
          g.fillStyle = hexA(sub.color || "#ffd24a", locked ? 0.45 : 0.22);
          g.beginPath(); g.arc(sp.x, sp.y, rr * 0.45, 0, TAU); g.fill();
          // Mini hull pip
          const frac = Math.max(0, Math.min(1, (sub.hp.hull || 0) / (sub.hp.hullMax || 1)));
          g.fillStyle = "#1c2430";
          g.fillRect(sp.x - rr, sp.y - rr - 5 * z, rr * 2, 2.5 * z);
          g.fillStyle = sub.color || "#ffd24a";
          g.fillRect(sp.x - rr, sp.y - rr - 5 * z, rr * 2 * frac, 2.5 * z);
          if (locked || z > 0.55) {
            g.fillStyle = sub.color || "#ffd24a";
            g.font = "bold " + Math.max(1, Math.round(7 * z)) + "px monospace";
            g.textAlign = "center"; g.textBaseline = "bottom";
            g.fillText(sub.shortName || "HP", sp.x, sp.y - rr - 7 * z);
            g.textAlign = "left"; g.textBaseline = "alphabetic";
          }
        }
      }
      // EMP silence aura on disabled NPCs
      if ((al._empT || 0) > 0) {
        const pulse = 0.4 + Math.sin((s.t || 0) * 10) * 0.25;
        g.strokeStyle = hexA("#b06cff", pulse); g.lineWidth = Math.max(1.2, 1.8 * z);
        g.beginPath(); g.arc(ap.x, ap.y, ((al.r || 14) + 10) * z, 0, TAU); g.stroke();
      }
      // Engine-cripple smoke puffs
      if (al._engineCrippled && !model) {
        g.fillStyle = hexA("#8a6a4a", 0.35 + Math.sin((s.t || 0) * 5) * 0.15);
        g.beginPath(); g.arc(ap.x - 6 * z, ap.y + 4 * z, 5 * z, 0, TAU); g.fill();
      }
    }
    // Pass live lock target so P2 / drones / bases get a reticle even when not in s.aliens
    const lockT = lockId != null ? this.findCombatTarget(lockId) : null;
    FLIGHT.missiles(() => ForgeCombat.drawCombat(g, cam, { targets: s.aliens, lockTarget: lockT && lockT.takeDamage ? null : lockT }));
    // Player skill warheads (EMP / torpedo / cluster) — trail + head
    if (s.skillShots && s.skillShots.length) {
      for (const p of s.skillShots) {
        if (!isWorldVisible(p.x, p.y, 40)) continue;
        const pt = this.SF(p.x, p.y);
        const col = p.color || "#ffd24a";
        const rr = Math.max(3, (p.kind === "heavy_torpedo" ? 7 : p.kind === "emp_bomb" ? 6 : 5) * z);
        const ang = Math.atan2(
          (p.target ? p.target.y : p.y) - p.y,
          (p.target ? p.target.x : p.x + 1) - p.x
        );
        // Longer glowing trail
        g.strokeStyle = hexA(col, 0.35); g.lineWidth = Math.max(2, 3.5 * z);
        g.beginPath();
        g.moveTo(pt.x - Math.cos(ang) * rr * 5.5, pt.y - Math.sin(ang) * rr * 5.5);
        g.lineTo(pt.x, pt.y); g.stroke();
        g.strokeStyle = hexA(col, 0.75); g.lineWidth = Math.max(1.5, 2.2 * z);
        g.beginPath();
        g.moveTo(pt.x - Math.cos(ang) * rr * 3.2, pt.y - Math.sin(ang) * rr * 3.2);
        g.lineTo(pt.x, pt.y); g.stroke();
        const grd = g.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rr * 2.8);
        grd.addColorStop(0, hexA("#ffffff", 0.95));
        grd.addColorStop(0.35, hexA(col, 0.95));
        grd.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grd; g.beginPath(); g.arc(pt.x, pt.y, rr * 2.8, 0, TAU); g.fill();
        g.fillStyle = col; g.beginPath(); g.arc(pt.x, pt.y, rr, 0, TAU); g.fill();
        if (p.kind === "emp_bomb") {
          const pulse = 0.4 + Math.sin((s.t || 0) * 14) * 0.25;
          g.strokeStyle = hexA(col, pulse); g.lineWidth = Math.max(1, 1.4 * z);
          g.beginPath(); g.arc(pt.x, pt.y, rr * 3.2, 0, TAU); g.stroke();
        }
      }
    }
    // Ephemeral combat FX (web beams, EMP rings, hardpoint kills)
    if (s.combatFx && s.combatFx.length) {
      for (const fx of s.combatFx) {
        const k = Math.max(0, Math.min(1, 1 - fx.t / (fx.life || 0.4)));
        if (fx.kind === "beam" && fx.x1 != null) {
          const a = this.SF(fx.x, fx.y), b = this.SF(fx.x1, fx.y1);
          g.globalAlpha = 0.35 + 0.55 * k;
          g.strokeStyle = fx.color || "#ff8a3c";
          g.lineWidth = Math.max(1.5, 2.8 * z * k);
          g.setLineDash([6 * z, 4 * z]);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
          g.setLineDash([]);
          g.globalAlpha = 1;
        } else {
          const p = this.SF(fx.x, fx.y);
          const r0 = (fx.r0 || 8) * z, r1 = (fx.r1 || 48) * z;
          const rr = r0 + (r1 - r0) * (1 - k);
          g.globalAlpha = 0.25 + 0.6 * k;
          g.strokeStyle = fx.color || "#ffd24a";
          g.lineWidth = Math.max(1.2, 2.2 * z * k);
          g.beginPath(); g.arc(p.x, p.y, rr, 0, TAU); g.stroke();
          if (fx.kind === "emp_ring" || fx.kind === "blast") {
            g.globalAlpha = 0.15 * k;
            g.fillStyle = fx.color || "#ffd24a";
            g.beginPath(); g.arc(p.x, p.y, rr, 0, TAU); g.fill();
          }
          g.globalAlpha = 1;
        }
      }
    }
    // Active buff rings on the player ship
    if (s.buffs && !s.dead) {
      const sp = this.SF(s.x, s.y);
      const pulse = 0.55 + Math.sin((s.t || 0) * 8) * 0.2;
      if (s.buffs.burn && s.buffs.burn.t > 0 && !FLIGHT.drew(s)) {   // the model shows it with its flames
        g.strokeStyle = hexA("#ff9a3c", pulse); g.lineWidth = Math.max(1.5, 2.2 * z);
        g.beginPath(); g.arc(sp.x, sp.y, 18 * z, 0, TAU); g.stroke();
        const hx = Math.cos((s.heading || 0) + Math.PI), hy = Math.sin((s.heading || 0) + Math.PI);
        g.strokeStyle = hexA("#ffb060", pulse * 0.85); g.lineWidth = Math.max(1.5, 2.5 * z);
        g.beginPath();
        g.moveTo(sp.x + hx * 8 * z, sp.y + hy * 8 * z);
        g.lineTo(sp.x + hx * 28 * z, sp.y + hy * 28 * z); g.stroke();
      }
      if (s.buffs.evade && s.buffs.evade.t > 0) {
        g.strokeStyle = hexA("#7fdfff", pulse); g.lineWidth = Math.max(1.2, 1.8 * z);
        g.setLineDash([4 * z, 3 * z]);
        g.beginPath(); g.arc(sp.x, sp.y, 22 * z, 0, TAU); g.stroke();
        g.setLineDash([]);
      }
      if (s.buffs.hardener && s.buffs.hardener.t > 0) {
        g.strokeStyle = hexA("#4ad2ff", pulse); g.lineWidth = Math.max(1.5, 2 * z);
        g.beginPath(); g.arc(sp.x, sp.y, 15 * z, 0, TAU); g.stroke();
      }
      if (s.buffs.overload && s.buffs.overload.t > 0) {
        g.strokeStyle = hexA("#ff6b6b", pulse); g.lineWidth = Math.max(1.2, 1.8 * z);
        g.beginPath(); g.arc(sp.x, sp.y, 12 * z, 0, TAU); g.stroke();
      }
      if (s.buffs.painter && s.buffs.painter.t > 0) {
        g.strokeStyle = hexA("#ffd24a", pulse * 0.85); g.lineWidth = Math.max(1, 1.5 * z);
        g.beginPath(); g.arc(sp.x, sp.y, 26 * z, 0, TAU); g.stroke();
      }
    }
    // Player status auras: web / EMP
    if (!s.dead) {
      const sp = this.SF(s.x, s.y);
      if ((s._webT || 0) > 0) {
        const pulse = 0.45 + Math.sin((s.t || 0) * 9) * 0.2;
        g.strokeStyle = hexA("#ff8a3c", pulse); g.lineWidth = Math.max(1.5, 2 * z);
        g.setLineDash([3 * z, 3 * z]);
        g.beginPath(); g.arc(sp.x, sp.y, 20 * z, 0, TAU); g.stroke();
        g.setLineDash([]);
      }
      if ((s._empT || 0) > 0) {
        const pulse = 0.5 + Math.sin((s.t || 0) * 12) * 0.25;
        g.strokeStyle = hexA("#b06cff", pulse); g.lineWidth = Math.max(1.5, 2.2 * z);
        g.beginPath(); g.arc(sp.x, sp.y, 16 * z, 0, TAU); g.stroke();
      }
    }
    if (this.drawScanTargetMarkers) this.drawScanTargetMarkers(g);
    this.drawLockedHealthBar(g);   // rich shield→armor→hull bar for the locked enemy / outpost

    // loot orbs
    for (const L of s.loot) {
      const high = L.item ? (L.item.named ? CONFIG.loot.light.named : CONFIG.loot.light.find) : 0;   // px on the screen, at any zoom: a find is seen from afar
      if (!isWorldVisible(L.x, L.y, 30 + high / z)) continue; const pt = this.SF(L.x, L.y);
      const col = L.credits ? "#ffd24a"
        : L.ore ? ((CONFIG.rings.find(r => r.type === L.ore) || {}).col || "#c8d4e0")
        : this.findColour(L.item);
      const rr = (5 + Math.sin(s.t * 6 + L.t) * 1.5) * z;
      if (high) { const k = high / 256; g.drawImage(this.lootLight(col, true), pt.x - 32 * k, pt.y - high, 64 * k, 288 * k); }
      else g.drawImage(this.lootLight(col, false), pt.x - rr * 2.2, pt.y - rr * 2.2, rr * 4.4, rr * 4.4);
      g.fillStyle = col; g.beginPath(); g.arc(pt.x, pt.y, Math.max(2, rr * 0.7), 0, TAU); g.fill(); }

    // outpost turret shots
    if (s.outpostShots) for (const sh of s.outpostShots) {
      if (sh.type === "laser") {
        const a = PLACES.gun(sh) || this.SF(sh.x0, sh.y0), b = this.SF(sh.x1, sh.y1);
        const fade = Math.max(0.15, Math.min(1, (sh.life || 0) / 140));
        g.globalAlpha = 0.35 + 0.55 * fade;
        g.strokeStyle = sh.friendly ? "#ffd24a" : "#ff5060";
        g.lineWidth = Math.max(1.5, 2.8 * z);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.globalAlpha = 0.5 * fade;
        g.lineWidth = Math.max(1, 1.2 * z);
        g.strokeStyle = "#fff0e0";
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.globalAlpha = 1; g.lineWidth = 1;
        continue;
      }
      if (!isWorldVisible(sh.x, sh.y, 6)) continue;
      const sp = this.SF(sh.x, sh.y);
      g.fillStyle = sh.friendly ? "#ffd24a" : "#ff3030"; g.beginPath(); g.arc(sp.x, sp.y, Math.max(2, 3 * z), 0, TAU); g.fill();
    }

    // tractor HUD
    const beamRange = s.derived.tractorRange, pulse = 0.45 + Math.sin(s.t * 6) * 0.25;
    const inBeam = o => { const dx = o.x - s.x, dy = o.y - s.y; return dx * dx + dy * dy <= beamRange * beamRange; };
    for (let i = 0; i < s.rocks.length; i++) { const r = s.rocks[i]; if (!r.active || !inBeam(r) || this.isTowed("rocks", i)) continue; this.drawSelectRing(g, this.S(r.x, r.y), (r.size * 20 + 7) * z, `rgba(87,209,201,${pulse})`, z); }
    for (let i = 0; i < s.junk.length; i++) { const j = s.junk[i]; if (!j.active || !inBeam(j) || this.isTowed("junk", i)) continue;
      this.drawSelectRing(g, this.S(j.x, j.y), (j.r + 6) * z, `rgba(255,180,80,${pulse * 0.8})`, z); }
    FLIGHT.lines(g, s, shipS.x, shipS.y);
    // charge arc; with CONSTANT engines it only says "on", which the model's flames say already
    if (s.charge > 0 && !(s.mode === "constant" && FLIGHT.drew(s))) { const ar = Math.max(15, 26 * z);
      g.strokeStyle = chargeColor(s.charge); g.lineWidth = 3; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(shipS.x, shipS.y, ar, -Math.PI / 2, -Math.PI / 2 + s.charge * TAU); g.stroke(); g.globalAlpha = 1; }
    for (const p of particles) { g.globalAlpha = 1 - p.t / p.life; g.fillStyle = p.color;
      const pp = this.S(p.x, p.y); g.fillRect(pp.x - 2, pp.y - 2, 4, 4); }
    g.globalAlpha = 1;
    this.drawSiteOver(g);   // missiles, beams and signs of an armed site (game/site_battle.js)
    // planet labels at far zoom
    if (z <= 0.25) { g.font = "bold 10px monospace"; g.textAlign = "center";
      for (const p of s.planets) { const sp = this.S(p.x, p.y);
        g.fillStyle = "#e8edf4"; g.fillText(p.name || CONFIG.planetDefs[p.type].label, sp.x, sp.y - p.r * z * P - 8); }
      g.textAlign = "left"; }

    // fog of war overlay
    this.drawFogOverlay(g, z);
    this.drawNewFind(g);

    // outpost proximity banner + territory-under-attack alert (screen space)
    this.drawOutpostHUD(g);
  },
});

// ---- who flies: the player, enemies and mining drones (others register beside their own draw code) ----
const LOADS = [], TOWED = [];   // the player's loads as ShipRig wants them; the records are used again every frame
FLIGHT.from((G, see) => {
  const s = G.state, q = see(s); if (!q) return;
  const z = s.cam.zoom, p = G.S(s.x, s.y), burn = s.buffs && s.buffs.burn;
  q.id = G.hullKeyNow(); q.x = p.x; q.y = p.y; q.width = CONFIG.shipR * G.hullWidth(q.id) * z; q.heading = s.heading;
  q.side = "friend"; q.thrust = s.thrusting || (s.mode !== "constant" && s.flare > 0.1) ? 1 : 0; q.boost = burn && burn.t > 0 ? 1 : 0;
  q.shield = s.hp.shield; q.hull = s.hp.hull / (s.hp.hullMax || 1); q.loadout = wornBy(q.id);
  LOADS.length = 0; q.tows = LOADS;
  for (let k = 0; k < s.tows.length; k++) {
    const t = s.tows[k], b = G.towBody(t), a = k ? G.towBody(s.tows[k - 1]) : s, at = G.S(b.x, b.y), r = G.towRadius(t), dx = b.x - a.x, dy = b.y - a.y, l = TOWED[k] || (TOWED[k] = {});
    const flat = Math.hypot(dx, dy * CONFIG.pitch) / (Math.hypot(dx, dy) || 1);   // the line is as foreshortened as the plane it lies in
    l.key = b; l.x = at.x - p.x; l.y = at.y - p.y; l.r = r * z * (t.arr === "junk" ? 1.4 : 1); l.leash = G.towLeash(k) * z * flat; LOADS.push(l);   // junk is drawn wider than it collides
  }
});
const CRUISE = { fighter: 195, raider: 165, gunship: 78, carrier: 55 };   // top speeds, as in modules/faction.js
FLIGHT.from((G, see) => {
  const z = G.state.cam.zoom;
  for (const al of G.state.aliens) {
    const q = al.state !== "DEAD" && see(al); if (!q) continue;
    const cls = al.shipClass || "fighter", hp = al.hp || {}, w = al._warpIn, k = w && w.t >= 0 ? clamp(w.t / (w.dur || 0.9), 0, 1) : 1;
    q.id = al.look ? al.look.model : (al.faction || "vex") + "_" + cls; q.width = (al.look ? al.look.width : (al.r || 12) * G.enemySpriteW(cls)) * z * (0.2 + 0.8 * k);   // look: a guard with a role (content/sites.js)
     q.heading = al.angle || 0;
    q.side = "foe"; q.thrust = w ? 1 : undefined; q.cruise = CRUISE[cls] * (al.speed || 1) * 0.8; q.shield = hp.shield || 0; q.hull = Math.min((hp.hull || 0) / (hp.hullMax || 1), al._engineCrippled ? 0.5 : 1);
    q.fired = al._fireCd || 0; q.shot = al.weapon && al.weapon.weapon ? al.weapon.weapon.type : "laser";
  }
});
const MINER_KIT = ["repair", "utility"];
FLIGHT.from((G, see) => {
  for (const m of G.state.miners) {
    const q = m.state !== "DEAD" && !G.minerDocked(m) && see(m); if (!q) continue;
    q.id = "drone_repair_t0"; q.loadout = MINER_KIT; q.width = 9 * G.state.cam.zoom * 2.6; q.heading = m.angle || 0; q.cruise = 110;
    q.shield = m.hp ? m.hp.shield || 0 : 0; q.hull = m.hp ? (m.hp.hull || 0) / (m.hp.hullMax || 1) : 1;
  }
});
