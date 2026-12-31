// The worst-case battle in the real game: game.html?qa_stress=1 loads this file; nothing in the game's menus leads here.
// 40 craft on screen: the player on the largest hull with loads in tow, a wing of six, an outpost with its garrison of six,
// 27 enemies of all four factions. The game's own rules fly and shoot; after each frame this file puts back what would end
// the fight: every craft keeps to its place, lives, fires twice a second, has its shield hit twice a second, and every drone
// runs a repair and a shield beam all the time. Nothing is saved: the game writes only at a berth.
//
//   &art=old      sprites (the WebGL context is taken away, as when a phone loses it)
//   &panel=0      no numbers on screen
//   &level=n      hold the step of detail at n (0: everything); without it the game decides
//   &craft=n      fewer craft, for a look at normal load
// Numbers: STRESS.stats() since the last STRESS.reset().
const STRESS = (() => {
  const q = new URLSearchParams(location.search), OLD = q.get("art") === "old", SHOW = q.get("panel") !== "0", FORCE = q.get("level"), CRAFT = Math.min(40, +(q.get("craft") || 40));
  const HULL = "nox_eclipse", FACTIONS = ["vex", "krag", "nox", "pirate"], CLASSES = ["fighter", "raider", "gunship", "carrier"], BEAT = 0.5, GUNS = ["laser", "cannon", "missile", "laser"];
  const home = new Map(), beat = new Map(); let garrison = [], foes = [], loads = [], outpost = null, t = 0, ready = false, at = { x: 0, y: 0 };
  const jobs = new Map(), job = DroneMend.job; DroneMend.job = d => jobs.get(d) || job(d);   // a garrison never mends others in the game; here it does

  const kit = () => [{ type: "weapon", name: "Drone Laser", dmg: 1, amount: 0, fuelCost: 0, fireRate: 2 }, { type: "repair", name: "Repair", dmg: 0, amount: 10, fuelCost: 0, fireRate: 0.5 }, { type: "remote", name: "Remote", dmg: 0, amount: 10, fuelCost: 0, fireRate: 0.5, range: 420 }];
  const drone = (id, tier, more) => ({ id, tier, cls: "repair", hp: 900, maxHp: 1000, shield: 90, maxShield: 100, fuel: 100, maxFuel: 100, loadout: kit(), wcd: 0, vx: 0, vy: 0, x: at.x, y: at.y, state: "follow", targetAlienId: null, formationIdx: null, offsetX: 0, offsetY: 0, ...more });

  function build() {
    const s = GAME.state; Object.assign(s, { titleOpen: false, docked: false, galaxyMapOpen: false, victoryOpen: false, tutorialActive: false, newRun: false }); GAME._hideTitle();
    outpost = s.outposts.slice().sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))[0]; at.x = outpost.x; at.y = outpost.y + CONFIG.outpostDockR + 60;   // not so near that it takes the loads
    s.ships = [{ ...s.ships[0], hullKey: HULL, slots: GUNS.map(type => ({ weapon: { type } })) }]; s.activeShipId = s.ships[0].id; s.towsCap = 3; s.x = s.cam.x = at.x; s.y = s.cam.y = at.y; s.vx = s.vy = 0; s.quests = []; s.sites = []; s.npcTraders = []; s.mode = "constant";
    Object.assign(outpost, { owner: "player", discovered: true, provoked: false, streamed: true, _ships: [], stationedDrones: [], droneGuards: [] });
    for (let i = 0; i < 6 && 1 + i < CRAFT; i++) s.playerFleet.push(drone(9000 + i, i % 3, { role: "escort" })); GAME.reindexFormation(s);
    for (let i = 0; i < 6 && 7 + i < CRAFT; i++) (i < 3 ? outpost.stationedDrones : outpost.droneGuards).push(drone(9100 + i, i % 3, { role: i < 3 ? "stationed" : "guard", state: "stationed", outpostId: outpost.id, x: outpost.x + (i - 2.5) * 40, y: outpost.y - 40 }));
    garrison = [...outpost.stationedDrones, ...outpost.droneGuards];
    for (let i = 0; i < 27 && 13 + i < CRAFT; i++) { const a = ForgeFaction.generateAlienShip(FACTIONS[i % 4], "normal", { rng: (n => () => (n = n * 16807 % 2147483647) / 2147483647)(i + 7), shipClass: CLASSES[(i >> 2) % 4], danger: 5 }); a.shipClass = CLASSES[(i >> 2) % 4]; a.state = "COMBAT"; a.aggro = true; foes.push(a); }
    s.rocks.filter(r => r && r.active !== false).slice(0, 3).forEach((r, i) => { r.x = at.x - 60 - i * 40; r.y = at.y + 20; r.size = 1; loads.push({ arr: "rocks", i: s.rocks.indexOf(r), dangerLevel: 1 }); });
    s.tows = loads.slice(); places(); for (const a of foes) { const h = home.get(a); a.x = at.x + h.x; a.y = at.y + h.y; }
    if (OLD) { const r = CharRig.renderer(); if (r) r.getContext().getExtension("WEBGL_lose_context").loseContext(); }
    if (FORCE !== null) ShipRig.level(+FORCE); ready = true;
  }
  // Places on the screen, in world units from its middle: enemies on a grid round the edge, the garrison along the top.
  function places() {
    const z = GAME.state.cam.zoom, w = CONFIG.W / z, h = CONFIG.H / z, wide = w > h, cols = wide ? 9 : 5, rows = Math.ceil((foes.length + 9) / cols), free = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = ((c + 0.5) / cols - 0.5) * w * 0.94, y = ((r + 0.5) / rows - 0.5) * h * 0.86; free.push({ x, y, d: Math.hypot(x / w, y / h) }); }
    free.sort((a, b) => b.d - a.d); foes.forEach((a, i) => home.set(a, free[i])); garrison.forEach((d, i) => home.set(d, { x: (i - 2.5) * Math.min(60, w / 8), y: -Math.min(h * 0.2, 150) }));
  }
  function hold(o, r) { const h = home.get(o), x = at.x + h.x, y = at.y + h.y, dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy); if (d > r) { o.x = x + dx / d * r; o.y = y + dy / d * r; } }
  // Twice a second for each craft, all at their own moments, a third of them together: a shot, a hit on the shield.
  function due(o, i) { const k = Math.floor((t + (i % 3) * BEAT / 3) / BEAT); if (beat.get(o) === k) return false; beat.set(o, k); return true; }

  function keep(dt) {
    const s = GAME.state; t += dt; if (home.size && (places.w !== CONFIG.W || places.h !== CONFIG.H || places.z !== s.cam.zoom)) { places.w = CONFIG.W; places.h = CONFIG.H; places.z = s.cam.zoom; places(); }
    if (s.aliens.length !== foes.length || s.aliens[0] !== foes[0]) s.aliens = foes.slice(); s.dead = false; s.loot.length = 0; s.newFinds.length = 0;
    foes.forEach((a, i) => { hold(a, Math.min(34, CONFIG.W / s.cam.zoom / 21)); a.state = "COMBAT"; a._scatterT = a._empT = 0; const h = a.hp; h.hull = h.hullMax * 0.6; h.armor = h.armorMax; if (a.subsystems) for (const b of a.subsystems) { b.dead = false; b.hp.hull = b.hp.hullMax; } if (due(a, i)) { a._fireCd = 0; h.shield = h.shieldMax * 0.5; } else if (a._fireCd <= 0) a._fireCd = 400;   // its own rules had a frame to fire; if they did not, only the guns flash
      if (h.shield !== h.shieldMax * 0.5) h.shield = Math.min(h.shieldMax, h.shield + 60 * dt + h.shieldMax * 0.2 * dt); });
    const wing = s.playerFleet; [...wing, ...garrison].forEach((d, i) => { d.hp = d.maxHp * 0.7; d.fuel = d.maxFuel; d.wcd = Math.min(d.wcd || 0, BEAT); if (due(d, i)) { d.shield = d.maxShield * 0.4; DronePilot.shot(d, d.loadout[0]); } else d.shield = Math.min(d.maxShield * 0.9, d.shield + d.maxShield * 0.6 * dt); });
    garrison.forEach((d, i) => { hold(d, 26); let j = jobs.get(d); if (!j) jobs.set(d, j = { to: null, hull: true, shield: true, rate: 1 }); j.to = garrison[(i + 1) % garrison.length]; });
    wing.forEach((d, i) => { let j = jobs.get(d); if (!j) jobs.set(d, j = { to: null, hull: true, shield: true, rate: 1, ship: false }); j.to = i < 2 ? s : wing[(i + 1) % wing.length]; j.ship = i < 2; const h = Math.hypot(d.x - s.x, d.y - s.y); if (h > 150) { d.x = s.x + (d.x - s.x) * 150 / h; d.y = s.y + (d.y - s.y) * 150 / h; } });
    const h = s.hp; h.hull = h.hullMax * 0.6; h.armor = h.armorMax; h.shield = due(s, 0) ? h.shieldMax * 0.4 : Math.min(h.shieldMax * 0.9, h.shield + h.shieldMax * 0.6 * dt); s.fuel = s.fuelMax; s.fuelOut = false; s.invuln = 0; s._empT = s._webT = 0; s.flash = 0;
    if (foes.length && !ForgeCombat.isLocked()) ForgeCombat.lockOn(foes[0], s);
    if (beat.get("gun") !== Math.floor(t / BEAT)) { beat.set("gun", Math.floor(t / BEAT)); s.weaponCds = GUNS.map(() => 1e6 + t); }   // every gun on the hull has just fired
    // the player circles on the spot, loads swinging behind
    const a = t * 1.2, c = Math.cos(a) * 20, d = Math.sin(a) * 20; s.heading = a + Math.PI / 2; s.vx = -d * 1.2; s.vy = c * 1.2; s.x = at.x + c; s.y = at.y + d; s.thrusting = true; s.flare = 1; if (s.tows.length !== loads.length) s.tows = loads.slice();
    s.outposts.forEach(o => { if (o === outpost) { o.hull = o.hullMax; o.shield = o.shieldMax; o.armor = o.armorMax; } });
  }

  // ── numbers ─────────────────────────────────────────────────────────────
  const N = 1200, log = { logic: new Float32Array(N), draw: new Float32Array(N), cpu: new Float32Array(N), gap: new Float32Array(N), gpu: new Float32Array(N), calls: new Float32Array(N) }; let n = 0, g = 0, alloc = 0, allocN = 0, heap = 0, whole = [];
  const busy = { fired: new Set(), hit: new Set(), beams: new Set() }, reset = () => { for (const k in busy) busy[k].clear(); n = g = alloc = allocN = 0; whole = []; };
  const pick = (a, m, p) => { if (!m) return null; const v = Array.from(a.subarray(0, Math.min(m, N))).sort((x, y) => x - y); return +v[Math.min(v.length - 1, Math.floor(v.length * p))].toFixed(2); };
  // GPU time of the ships' own drawing: a timer query where the browser has one. drain(): the whole frame, by waiting for a pixel.
  let gl = null, ext = null, open = [], wrapped = false, calls = 0;
  function gpuTimer() {
    if (wrapped || OLD || !CharRig.available()) return; wrapped = true; gl = CharRig.renderer().getContext(); const de = gl.drawElements.bind(gl); gl.drawElements = (a, b, c, d) => { calls++; de(a, b, c, d); }; ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"); if (!ext) return;
    const render = ShipRig.render; ShipRig.render = (...a) => { for (const c of a[0]) { if (c.shot || c.fits.some(f => f.age < 1)) busy.fired.add(c); if (c.shield > 0.5) busy.hit.add(c); if (c.beam && c.beamOn > 0.9) busy.beams.add(c); } const x = open.length < 8 && gl.createQuery(); if (x) gl.beginQuery(ext.TIME_ELAPSED_EXT, x); const r = render(...a); if (x) { gl.endQuery(ext.TIME_ELAPSED_EXT); open.push(x); } return r; };
  }
  function poll() { while (open.length && gl.getQueryParameter(open[0], gl.QUERY_RESULT_AVAILABLE)) { const x = open.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { log.gpu[g % N] = gl.getQueryParameter(x, gl.QUERY_RESULT) / 1e6; g++; } gl.deleteQuery(x); } }
  const dot = document.createElement("canvas").getContext("2d", { willReadFrequently: false }), screen = document.getElementById("game");
  function drain() { const a = performance.now(); dot.drawImage(screen, 0, 0, 1, 1, 0, 0, 1, 1); dot.getImageData(0, 0, 1, 1); return performance.now() - a; }

  function stats() {
    const m = CharRig.available() && CharRig.renderer().info, on = [GAME.state, ...GAME.state.playerFleet, ...garrison, ...foes].filter(o => { const v = o.loadout ? DronePilot.view(o) : o, p = GAME.SF(v.x, v.y); return p.x > 0 && p.y > 0 && p.x < CONFIG.W && p.y < CONFIG.H; }).length, r = (k, m2 = n) => ({ median: pick(log[k], m2, 0.5), p95: pick(log[k], m2, 0.95), worst: pick(log[k], m2, 1) });
    return { craft: on, frames: n, art: CharRig.available() ? "models" : "sprites", level: ShipRig.level(), busy: [busy.fired.size, busy.hit.size, busy.beams.size], logic: r("logic"), draw: r("draw"), cpu: r("cpu"), gap: r("gap"), gpu: g ? r("gpu", g) : null, calls: r("calls"), kb: allocN ? +(alloc / allocN / 1024).toFixed(1) : null, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, rig: ShipRig.memory(), geometries: m ? m.memory.geometries : 0, textures: m ? m.memory.textures : 0 };
  }

  let panel = null; const fmt = v => v === null ? "–" : v.toFixed(1);
  function show() {
    if (!panel) { panel = document.createElement("div"); panel.style.cssText = "position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:9999;background:rgba(4,8,16,.82);color:#cfe6ff;font:11px/1.45 ui-monospace,monospace;padding:7px 9px;border:1px solid #2b4664;border-radius:6px;white-space:pre"; panel.onclick = reset; document.body.appendChild(panel); }
    const s = stats(), row = (name, v) => name.padEnd(12) + fmt(v.median).padStart(6) + fmt(v.p95).padStart(7) + fmt(v.worst).padStart(7), gap = pick(log.gap, n, 0.5);
    panel.textContent = [`${s.craft} craft, ${s.art}, ${Math.round(1000 / (gap || 1))} fps, detail step ${s.level}`, "ms a frame  median    p95  worst", row("game logic", s.logic), row("draw calls", s.draw), row("both", s.cpu), s.gpu ? row("GPU, ships", s.gpu) : "GPU, ships    not told by this browser", row("frame gap", s.gap), `WebGL calls ${s.calls.median}` + (s.kb === null ? "" : `   ${s.kb} KB made a frame`), `${s.frames} frames; tap: start again`].join("\n");
  }

  let last = performance.now(), paint = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (!ready) { if (ART.ready && !ready) build(); return; }
    // the game's own frame has just run, or runs next: its numbers are in GAME.took
    const k = GAME.took, i = n % N; log.logic[i] = k.logic; log.draw[i] = k.draw; log.cpu[i] = k.logic + k.draw; log.gap[i] = k.gap; log.calls[i] = calls; calls = 0; n++;
    if (performance.memory) { const h = performance.memory.usedJSHeapSize; if (h > heap && heap) { alloc += h - heap; allocN++; } else if (heap && h === heap) allocN++; heap = h; }
    gpuTimer(); if (ext) poll(); 
    keep(Math.min(0.05, (now - last) / 1000)); last = now; if (SHOW && now - paint > 500) { paint = now; show(); }
  }
  requestAnimationFrame(frame);
  return { stats, reset, drain, foes, get garrison() { return garrison; } };
})();
globalThis.STRESS = STRESS;
