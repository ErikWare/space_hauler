/*=== HARNESS:SECTOR_MAP =====================================================*/
// Sectors on the galaxy map: a thin ring round the places of each one the player knows, and a card at a tap on its main base. Rules: game/sectors.js.
//   s.mapSector           // the sector whose card is open, or null
//   sectorCard(sec)       // what the card says, and where: { r, close, course, name, kind, who, main, outer: [{ taken, name, text, bad }], note: [] }
Object.assign(GAME, {
  sectorKnown(sec) { return sec.places.some(o => o.discovered || o.owner === "player"); },   // who has seen one place knows them all
  // The rounded hull round its places, once: corners { x, y, a0, a1 }, the angles between which each is rounded.
  _sectorRing(sec) {
    if (sec.ring) return sec.ring; const at = sec.places.slice().sort((a, b) => a.x - b.x || a.y - b.y), turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const half = list => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const hull = half(at).concat(half(at.reverse())), n = hull.length, out = (a, b) => Math.atan2(a.x - b.x, b.y - a.y);   // the way out of the edge from a to b
    return sec.ring = hull.map((p, i) => ({ x: p.x, y: p.y, a0: out(hull[(i + n - 1) % n], p), a1: out(p, hull[(i + 1) % n]) }));
  },
  drawSectorRings(g) {   // under the outposts; one path for each colour
    const s = this.state, m = this._mapGeom(), k = m.scale / m.worldR, pad = 7 + m.zoom * 0.5, far = CONFIG.sector.reach * k + pad, X = x => m.cx + (x - m.focusX) * k, Y = y => m.cy + (y - m.focusY) * k, paths = {};
    const ring = (to, sec) => { const c = this._sectorRing(sec); to.moveTo(X(c[0].x) + pad * Math.cos(c[0].a0), Y(c[0].y) + pad * Math.sin(c[0].a0)); for (const p of c) to.arc(X(p.x), Y(p.y), pad, p.a0, p.a1); to.closePath(); };
    for (const sec of s.sectors) {
      const x = X(sec.main.x), y = Y(sec.main.y); if (x < -far || x > CONFIG.W + far || y < -far || y > CONFIG.H + far || !this.sectorKnown(sec)) continue;
      const foe = sec.places.find(o => o.owner !== "player"), col = foe ? this.outpostFactionCol(foe) : FACTION_COL.player, to = paths[col] = paths[col] || new Path2D(); ring(to, sec);
      for (const o of sec.places) if (!o.discovered && o.owner !== "player") to.rect(X(o.x) - 1.5, Y(o.y) - 1.5, 3, 3);   // not seen yet
      if (sec === s.mapSector) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); ring(g, sec); g.stroke(); }
    }
    g.lineWidth = 1; g.globalAlpha = 0.55; for (const col in paths) { g.strokeStyle = col; g.stroke(paths[col]); } g.globalAlpha = 1;
  },

  sectorCard(sec) {
    const main = sec.main, own = o => o.owner === "player", label = o => this.regionLabel(this.regionGet(o.regionId)), W = CONFIG.W, h = 134 + sec.outer.length * 17, up = this.mapPoint(main.x, main.y).y > CONFIG.H / 2;
    const r = { x: 12, y: up ? 48 : CONFIG.H - 190 - h, w: W - 24, h }, name = o => ({ pirate: "Pirates", player: "Yours" })[o.owner] || o.owner[0].toUpperCase() + o.owner.slice(1);
    const yards = this.yardsOf(sec), state = this.sectorState(sec), full = main.guardRecs.length, left = sec.places.filter(o => !own(o)).length, size = CONFIG.spawn.ships[this.guardDanger(main) - 1];
    return { r, close: { x: r.x + r.w - 36, y: r.y, w: 36, h: 32 }, course: { x: r.x + r.w - 116, y: r.y + r.h - 38, w: 104, h: 28 },
      name: (main.den ? "PIRATE VOID" : getRegion(nearestStationHit(main.x, main.y).station._regionId).name.toUpperCase()) + "  " + label(main), kind: sec.kind.name, who: name(main) + ", danger " + main.dangerLevel,
      main: own(main) ? { taken: true, text: "taken" } : { have: main.guardRecs.filter(q => q.alive).length, full },
      outer: sec.outer.map(o => ({ taken: own(o), name: label(o), bad: !!o.underAttack, text: o.underAttack ? "UNDER ATTACK" : own(o) ? "taken" : own(main) ? "still held" : o.owner === main.owner ? "sends ships" : name(o) + ", no help" })),
      note: state === "cleared" ? ["Cleared. No enemies", "in its space."] : own(main) ? ["Take the last " + left + " to", "clear it."] : yards.length ? ["New ship every " + Math.round(sec.kind.yard / yards.length) + " s, up to " + size + ".", "Take the outer places first."] : ["No new ships.", state === "held" && !sec.kind.yard ? "Strike where you like." : "Take what is left."] };
  },
  _sectorCardOpen() { const s = this.state; return s.mapSector && !s.mapEmpireOpen && !s.mapSites && s.mapTerritoryPanel == null; },
  // Its main base opens the card, tapped again it does what it did before; a tap beside the card closes it.
  sectorMapClick(x, y) {
    const s = this.state, hit = b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h, open = this._sectorCardOpen();
    if (open) {
      const c = this.sectorCard(s.mapSector), o = s.mapSector.main;
      if (hit(c.course)) { s.navWaypoint = { x: o.x, y: o.y }; s.mapSector = null; this.saveGame(); sfx("grab"); toast("◎ course set for " + this.regionLabel(this.regionGet(o.regionId)), "#7fdfff"); return true; }
      if (hit(c.close)) { s.mapSector = null; sfx("drop"); return true; } if (hit(c.r)) return true;
    } else if (s.mapSites || s.mapEmpireOpen || s.mapTerritoryPanel != null) return false;
    let best = null, least = 18; for (const sec of s.sectors) if (this.sectorKnown(sec)) { const p = this.mapPoint(sec.main.x, sec.main.y), d = Math.hypot(p.x - x, p.y - y); if (d < least) { least = d; best = sec; } }
    if (open && s.mapSector === best) { s.mapSector = null; return false; }
    if (!best && !open) return false; s.mapSector = best; sfx(best ? "grab" : "drop"); return true;
  },
  drawSectorCard(g) {
    if (!this._sectorCardOpen()) return;
    const c = this.sectorCard(this.state.mapSector), r = c.r, x = r.x + 12, right = r.x + r.w - 12, col = x + 78, box = (y, taken) => { g.strokeStyle = taken ? "#7bd88f" : "#5a6a82"; g.lineWidth = 1; g.strokeRect(col + 0.5, y - 8.5, 9, 9); if (taken) { g.beginPath(); g.moveTo(col + 2, y - 4); g.lineTo(col + 4.5, y - 1.5); g.lineTo(col + 8, y - 7); g.stroke(); } };
    g.fillStyle = "rgba(8,16,22,0.97)"; g.strokeStyle = "#2a6a72"; g.lineWidth = 1.2; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 10); g.fill(); g.stroke();
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.font = "bold 12px monospace"; g.fillStyle = "#e8edf4"; g.fillText(c.name, x, r.y + 21); g.textAlign = "right"; g.fillStyle = "#ffd24a"; g.fillText(c.kind, right - 20, r.y + 21); g.fillStyle = "#9aa7b8"; g.fillText("✕", right, r.y + 21);
    g.textAlign = "left"; g.font = "11px monospace"; g.fillText(c.who, x, r.y + 37);
    let y = r.y + 62; g.fillText("main base", x, y);
    if (c.main.taken) { box(y, true); g.fillStyle = "#7bd88f"; g.fillText(c.main.text, col + 16, y); }
    else { const w = 134, n = c.main.full, step = w / n; for (let i = 0; i < n; i++) { g.fillStyle = i < c.main.have ? "#ff9a3c" : "#26303f"; g.fillRect(col + i * step, y - 8, step - 1.5, 9); } g.fillStyle = "#c7d2e0"; g.textAlign = "right"; g.fillText(c.main.have + " of " + n + " ships", right, y); g.textAlign = "left"; }
    y += 20; g.fillStyle = "#9aa7b8"; g.fillText("outer", x, y);
    for (const o of c.outer) { box(y, o.taken); g.fillStyle = "#c7d2e0"; g.fillText(o.name, col + 16, y); g.fillStyle = o.bad ? "#ff5060" : o.taken ? "#7bd88f" : "#ff9a3c"; g.fillText(o.text, col + 76, y); y += 17; }
    g.fillStyle = "#c3ccd8"; c.note.forEach((t, i) => g.fillText(t, x, r.y + r.h - 27 + i * 15));
    const b = c.course; g.fillStyle = "rgba(28,52,64,0.95)"; g.strokeStyle = "#57d1c9"; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 7); g.fill(); g.stroke(); g.fillStyle = "#bfefff"; g.font = "bold 11px monospace"; g.textAlign = "center"; g.fillText("SET COURSE", b.x + b.w / 2, b.y + 18); g.textAlign = "left";
  },

  sectorMapSelfTest() {
    const fails = [], check = (c, m) => { if (!c) fails.push("FAIL: " + m); }, real = this.state;
    try {
      this.init(); const s = this.state, sec = s.sectors.find(q => q.kind.name === "STRONGHOLD" && q.outer.length === 4 && this.yardsOf(q).length === 4), o = sec.main, tap = b => this.galaxyMapClick(b.x + b.w / 2, b.y + b.h / 2);
      for (const q of s.sectors) { const ring = this._sectorRing(q); check(ring.length >= 2 && ring.every(p => q.places.some(o => o.x === p.x && o.y === p.y)), q.id + ": its ring"); const c = this.sectorCard(q); check(c.name && !/undefined|NaN/.test(JSON.stringify(c)) && c.r.y >= 40 && c.r.y + c.r.h < CONFIG.H - 40, q.id + ": its card"); }
      s.docked = false; this.openGalaxyMap(); s.mapZoom = 6; s.mapFocusX = o.x; s.mapFocusY = o.y - 3000; const at = this.mapPoint(o.x, o.y), press = () => this.galaxyMapClick(at.x + 4, at.y - 4);
      check(!this.sectorKnown(sec), "nobody has seen it"); press(); check(!s.mapSector, "what nobody has seen has no card"); s.mapTerritoryPanel = null;
      sec.outer[0].discovered = true; press(); check(s.mapSector === sec, "a tap on the main base opens its card"); let c = this.sectorCard(sec);
      check(c.main.have === o.guardRecs.length && c.outer.length === 4 && c.outer.every(q => q.text === "sends ships" && !q.taken) && c.note[0].includes("New ship every 11 s"), "the card tells what holds it: " + JSON.stringify(c.note));
      sec.outer[1].owner = "player"; o.guardRecs[0].alive = false; c = this.sectorCard(sec); check(c.outer[1].taken && c.main.have === c.main.full - 1 && c.note[0].includes("every 15 s"), "and what is gone");
      s.navWaypoint = null; tap(c.course); check(s.navWaypoint && s.navWaypoint.x === o.x && s.navWaypoint.y === o.y && !s.mapSector, "SET COURSE leads to the main base");
      press(); tap(this.sectorCard(sec).close); check(!s.mapSector, "the card closes"); press(); this.galaxyMapClick(200, s.mapSector ? 60 + (this.sectorCard(sec).r.y > 300 ? 0 : 500) : 60); check(!s.mapSector && s.mapTerritoryPanel == null, "a tap beside it closes it, no more");
      press(); this.closeGalaxyMap(); this.openGalaxyMap(); check(!s.mapSector, "it does not stay open over the map's closing"); this.closeGalaxyMap();
      for (const q of sec.places) q.owner = "player"; c = this.sectorCard(sec); check(c.main.taken && c.outer.every(q => q.taken) && c.note[0].startsWith("Cleared"), "cleared it says so"); this.init();
    } catch (e) { fails.push("FAIL: sectorMapSelfTest threw: " + (e && e.stack || e).slice(0, 400)); }
    finally { this.state = real; }
    return fails;
  },
});
