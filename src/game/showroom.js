// showroom.js — the ship and drone models in the dock menus: one model on a turntable, in place of the old pictures.
//
// The market (ships.js) and the loadout (ui.js) keep their own canvas, backdrop and words. Every frame their panel is open:
//   if (SHOWROOM.tick(canvas, who, id, loadout, near)) paint();
//       who: what is on show (a hull key, a drone object); id: its ShipRig id; loadout: a drone's modules or a ship's slots, null for bare mounts;
//       near: ids the player may page to next, built ahead.   SHOWROOM.repaint() asks for paint() when something else changed.
// and in paint():
//   const { g, W, H } = SHOWROOM.page(canvas);          // cleared, in the units of the canvas as written in build.py
//   if (!SHOWROOM.draw(g, x, y, w, h)) ...old picture...  // false until the model is built, and without WebGL
// and when the panel closes: SHOWROOM.leave(canvas).
//
// A drag that starts sideways turns the model, and tilts it from then on; one that starts up or down scrolls the page
// (touch-action pan-y on the panel bodies decides). A mouse does both at once.
const SHOWROOM = (() => {
  const SPIN = 0.35, PITCH = 0.42, OVER = 0.62, BUILD = 5, AHEAD = 2;                     // turn a second; camera height, and for drones, whose modules sit on top; ms a frame for the model on show, and for the next ones
  const PARTS = ["laser", "cannon", "missile", "repair", "remote", "utility"];
  const calm = typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  const pages = new WeakMap(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let on = null, who = null, id = null, fits = [], rig = null, last = 0, dirty = true, seen = "", drag = null, face = null, hold = 0;
  let heading = 2.5, speed = SPIN, pitch = PITCH;

  const sharp = c => Math.min(2, Math.max(1, Math.ceil(c.clientWidth * (window.devicePixelRatio || 1) / pages.get(c).W * 2) / 2));
  // First sight of a canvas: remember its size as written, turn by drag, and know when it is scrolled away.
  function wire(c) {
    const p = { W: c.width, H: c.height, k: 0, inView: true }; pages.set(c, p);
    c.style.cursor = "grab";
    new IntersectionObserver(l => { p.inView = l[l.length - 1].isIntersecting; dirty = true; }).observe(c);
    c.addEventListener("pointerdown", e => { if (drag || e.button || c !== on) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, free: e.pointerType === "mouse" }; face = null; try { c.setPointerCapture(e.pointerId); } catch (_) {} });
    c.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.free && !(drag.free = Math.abs(dx) > 4)) return;             // a finger that will scroll must not nudge the model first
      drag.x = e.clientX; drag.y = e.clientY; heading -= dx * 0.011; speed = clamp(-dx * 0.4, -2.5, 2.5); pitch = clamp(pitch + dy * 0.006, 0.1, 1.5); dirty = true;
    });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) c.addEventListener(n, e => { if (drag && e.pointerId === drag.id) drag = null; });
  }
  if (typeof addEventListener !== "undefined") addEventListener("resize", () => { const p = on && pages.get(on); if (p) { p.k = 0; dirty = true; } });

  // Heading that brings a module's mount round to the viewer; null for one on the middle line, which shows from all sides.
  const facing = m => Math.abs(m[2]) < 0.1 ? null : Math.atan2(m[0], m[2]) + 0.4;
  // Widest reach of a mesh from the axis it turns on.
  function reach(m) {
    if (m.reach) return m.reach; const p = m.geo.attributes.position.array, mid = (m.lo[0] + m.hi[0]) / 2; let r = 0;
    for (let i = 0; i < p.length; i += 3) r = Math.max(r, Math.hypot(p[i] - mid, p[i + 2])); return m.reach = r;
  }
  function set(w, i, loadout) {
    const other = i !== id; if (other) { const was = rig && rig.def.cls; rig = ShipRig.create(i, { auto: false, persp: 0.17 }); id = i; if (!was !== !rig.def.cls || !who) pitch = rig.def.cls ? OVER : PITCH; }
    const next = (rig.def.mounts || []).map((_, k) => ShipRig.fitting(loadout && loadout[k]));
    if (!other && w === who && next.every((f, k) => f === fits[k])) return;
    if (w === who) { const k = next.findIndex((f, k) => f && f !== fits[k]); face = k < 0 ? null : facing(rig.def.mounts[k]); hold = 1.6; }
    who = w; fits = next; dirty = true;
  }

  return {
    tick(c, w, i, loadout, near = []) {
      if (HEADLESS || typeof ShipRig === "undefined" || !ShipRig.SHIPS[i]) return false;
      if (!pages.has(c)) wire(c); if (on !== c) { on = c; id = who = drag = null; pages.get(c).k = 0; }
      const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000), was = id; last = t; set(w, i, loadout);
      const p = pages.get(c); if (!p.inView || GAME.state.titleOpen) return false;
      const live = ShipRig.available();
      // One piece of a mesh can take a whole frame, so a frame never does two things: page, build, finish, build ahead.
      if (live && was !== id) ShipRig.trim([id, ...near, ...PARTS]);
      else if (live) { const need = [id, ...fits.filter(Boolean)].filter(k => !ShipRig.ready(k, true)); if (need.length) ShipRig.prepareStep(need, BUILD, true); else ShipRig.prepareStep(rig.def.cls ? [...PARTS, ...near] : [...near, ...PARTS.slice(0, 3)], AHEAD, true); }
      const state = [live, CharRig.revived(), id, ...[id, ...fits].map(f => live && f && ShipRig.ready(f, true))].join(); if (state !== seen) { seen = state; dirty = true; }
      const still = calm.matches; if (still && face !== null) { heading = face; face = null; }
      if (still || drag || !live) { const d = dirty; dirty = false; return d; }
      if (face !== null) { heading += wrap(face - heading) * (1 - Math.exp(-dt * 6)); speed = 0; if ((hold -= dt) < 0) face = null; }
      else { speed += (SPIN - speed) * Math.min(1, dt * 1.5); heading += speed * dt; }
      rig.advance(dt); dirty = false; return true;
    },
    repaint() { dirty = true; },
    page(c) {
      const p = pages.get(c), g = c.getContext("2d"); if (!p) { g.clearRect(0, 0, c.width, c.height); return { g, W: c.width, H: c.height }; }
      if (!p.k && c.clientWidth) { p.k = sharp(c); c.width = p.W * p.k; c.height = p.H * p.k; }
      const k = p.k || 1; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, p.W, p.H); return { g, W: p.W, H: p.H };
    },
    // The model with its middle at x, y, as large as fits w by h at every heading.
    draw(g, x, y, w, h) {
      if (!rig || !ShipRig.available()) return false;
      const close = ShipRig.ready(id, true); if (!close && !ShipRig.ready(id)) return false;   // in flight detail for the moment, if that is there
      const m = ShipRig.prepare(id, close), across = 2 * reach(m), tall = m.hi[1] - m.lo[1];
      rig.close = close; rig.fit(fits.map(f => f && ShipRig.ready(f, close) ? f : null)); rig.heading = heading; rig.pitch = pitch; rig.width = 2 * Math.min(w / across, h / (across * Math.sin(pitch) + tall * Math.cos(pitch)));
      return ShipRig.render([rig], g.getTransform().a) && rig.draw(g, x, y);
    },
    leave(c) { if (on !== c) return; on = id = who = rig = drag = face = null; fits = []; ShipRig.trim([]); },
  };
})();

// The player's ship wears its own guns wherever a rig parks it: halls, landing pads. gunsOn: what they are, by name.
const wornBy = id => { const sh = GAME.activeShip(); return sh && sh.hullKey === id ? sh.slots : null; };
const gunsOn = id => (wornBy(id) || []).slice(0, (ShipRig.SHIPS[id].mounts || []).length).map(ShipRig.fitting).join("+");
ShipRig.wears(wornBy);
