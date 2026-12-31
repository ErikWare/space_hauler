/*=== HARNESS:GALAXY_MAP =====================================================*/
// Solar system galaxy map overlay. Shows central star, orbital rings, named
// planets colored by type, fog of war, faction territory shading, station
// markers, warp routes, trade drones, NPC traders, fleet, encounters,
// contracts, and the player's position.
const GALAXY_MAP = {
  worldSize: CONFIG.WORLD_RADIUS * 2,
  bg: "rgba(10,13,20,0.92)",
  routeCol: "#2a3a4a",
  scaleRefU: 20000,
  factionColors: { vex: "rgba(255,80,96,0.06)", krag: "rgba(80,180,255,0.06)", nox: "rgba(180,100,255,0.06)" },
  factionStroke: { vex: "rgba(255,80,96,0.15)", krag: "rgba(80,180,255,0.15)", nox: "rgba(180,100,255,0.15)" },
};

Object.assign(GAME, {
  openGalaxyMap() {
    const s = this.state;
    if (s.galaxyMapOpen || s.docked || s.warpOverlay) return;
    s.galaxyMapOpen = true;
    this.mapZoomReset();   // always open on the full-system view
    s.mapSetWaypointMode = false;   // never open already armed
    s.mapTerritoryPanel = null;     // objectives panel starts closed
    s.mapSector = null;
    s.mapEmpireOpen = false; s.mapEmpireNetId = null; s.mapEmpireOutpostId = null; s.mapSites = null;
    input.ax = input.ay = 0; s.thrusting = false; s.holdT = 0; s.charge = 0;
    sfx("grab");
  },
  closeGalaxyMap() {
    const s = this.state;
    if (!s.galaxyMapOpen) return;
    s.galaxyMapOpen = false; s.mapSetWaypointMode = false; s.mapTerritoryPanel = null;
    s.mapEmpireOpen = false; s.mapEmpireNetId = null; s.mapEmpireOutpostId = null; s.mapSites = null; sfx("drop");
  },
  toggleGalaxyMap() { if (this.state.galaxyMapOpen) this.closeGalaxyMap(); else this.openGalaxyMap(); },

  // 24× lets you push past the whole disc down to a single station neighbourhood.
  GALAXY_ZOOM_MAX: 24,
  _mapGeom() {
    const s = this.state, zoom = s.mapZoom || 1;
    const scale = Math.min(CONFIG.W, CONFIG.H) * 0.42 * zoom;   // disc radius, magnified by the live zoom
    return { cx: CONFIG.W / 2, cy: CONFIG.H / 2 + 10, scale, zoom,
             worldR: CONFIG.WORLD_RADIUS, focusX: s.mapFocusX || 0, focusY: s.mapFocusY || 0 };
  },
  // world → screen, panned so `focus` sits at the map centre and scaled by zoom
  mapPoint(wx, wy) {
    const m = this._mapGeom();
    return { x: m.cx + ((wx - m.focusX) / m.worldR) * m.scale,
             y: m.cy + ((wy - m.focusY) / m.worldR) * m.scale };
  },
  // screen → world (inverse of mapPoint) — powers zoom-to-cursor + drag-pan
  mapWorldAt(sx, sy) {
    const m = this._mapGeom();
    return { x: m.focusX + ((sx - m.cx) / m.scale) * m.worldR,
             y: m.focusY + ((sy - m.cy) / m.scale) * m.worldR };
  },
  mapZoomReset() { const s = this.state; s.mapZoom = 1; s.mapFocusX = 0; s.mapFocusY = 0; },
  _mapClampFocus() {
    const s = this.state, lim = CONFIG.WORLD_RADIUS * 1.05;   // keep the disc from wandering fully off-screen
    s.mapFocusX = clamp(s.mapFocusX || 0, -lim, lim);
    s.mapFocusY = clamp(s.mapFocusY || 0, -lim, lim);
  },
  // multiply the zoom by `factor`, keeping the world point under (atX,atY) pinned to the cursor
  mapZoomBy(factor, atX, atY) {
    const s = this.state, z0 = s.mapZoom || 1;
    const z1 = clamp(z0 * factor, 1, this.GALAXY_ZOOM_MAX);
    if (Math.abs(z1 - z0) < 1e-4) return;
    const w = (atX != null) ? this.mapWorldAt(atX, atY) : null;
    s.mapZoom = z1;
    if (w) { const w2 = this.mapWorldAt(atX, atY); s.mapFocusX = (s.mapFocusX || 0) + (w.x - w2.x); s.mapFocusY = (s.mapFocusY || 0) + (w.y - w2.y); }
    if (z1 <= 1.0001) { s.mapFocusX = 0; s.mapFocusY = 0; }   // fully out → snap back to the whole-system view
    this._mapClampFocus();
  },
  // shift the view by a screen-pixel delta (finger/drag pan); a no-op at full-system view
  mapPanBy(dsx, dsy) {
    const s = this.state, m = this._mapGeom();
    if ((s.mapZoom || 1) <= 1.0001) return;
    s.mapFocusX = (s.mapFocusX || 0) - (dsx / m.scale) * m.worldR;
    s.mapFocusY = (s.mapFocusY || 0) - (dsy / m.scale) * m.worldR;
    this._mapClampFocus();
  },
  _mapCloseRect() { return { x: CONFIG.W - 42, y: 10, w: 32, h: 32 }; },
  _drawMapCloseButton(g) {
    const cr = this._mapCloseRect();
    g.fillStyle = "rgba(12,22,32,0.96)";
    g.strokeStyle = "#8fd0ff"; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(cr.x, cr.y, cr.w, cr.h, 8); g.fill(); g.stroke();
    g.fillStyle = "#e8edf4"; g.font = "bold 14px monospace"; g.textAlign = "center";
    g.fillText("✕", cr.x + cr.w / 2, cr.y + cr.h / 2 + 5);
    g.textAlign = "left";
  },
  // controls, stacked bottom-right: [+] [−] [⌂ reset] [⌖ set-waypoint]
  _mapZoomRects() {
    const x = CONFIG.W - 40, w = 30, h = 30;
    return { in: { x, y: CONFIG.H - 178, w, h }, out: { x, y: CONFIG.H - 144, w, h },
             reset: { x, y: CONFIG.H - 110, w, h }, waypoint: { x, y: CONFIG.H - 76, w, h } };
  },
  // where the current contract resolves on the map (station / escort dest / live bounty), or null
  _questLocation(c) {
    if (!c || (c.status !== "active" && c.status !== "complete")) return null;
    const s = this.state;
    if (c.type === "bounty") {
      const tgt = (s.aliens || []).find(a => a.id === c.targetId && a.state !== "DEAD");
      if (tgt) return { x: tgt.x, y: tgt.y };
    }
    const sid = c.type === "escort" && c.targetStationId != null ? c.targetStationId : c.stationId;
    const st = ForgeWorld.getStations().find(x => x.id === sid);
    return st ? { x: st.pos.x, y: st.pos.y } : null;
  },
  // place the nav waypoint at a screen tap, snapping to a nearby quest/station/planet
  _setNavWaypointAt(sx, sy) {
    const s = this.state;
    let best = this.mapWorldAt(sx, sy), bestD = 18;   // px snap radius
    const consider = (wx, wy) => { const p = this.mapPoint(wx, wy); const d = Math.hypot(sx - p.x, sy - p.y); if (d < bestD) { bestD = d; best = { x: wx, y: wy }; } };
    const q = this._questLocation((s.contracts || [])[0]); if (q) consider(q.x, q.y);
    for (const st of ForgeWorld.getStations()) if (st.discovered) consider(st.pos.x, st.pos.y);
    for (const sid of (s.markedStations || [])) { const st = ForgeWorld.getStations().find(t => t.id === sid); if (st) consider(st.pos.x, st.pos.y); }
    for (const pl of (s.planets || [])) if (this.isTileExplored(pl.x, pl.y)) consider(pl.x, pl.y);
    s.navWaypoint = { x: best.x, y: best.y };
    s.mapSetWaypointMode = false;
    this.saveGame(); sfx("grab");
    const info = this.waypointSpaceInfo(best.x, best.y);
    toast("◎ waypoint · SEC " + info.sec + " · " + info.space, info.secCol || "#7fdfff");
  },
  // Live chart of a world point: SEC, who holds it, named territory, nearest hub.
  waypointSpaceInfo(x, y) {
    const dl = (typeof getDangerLevel === "function") ? getDangerLevel(x, y) : 1;
    const fac = (typeof claimFactionAt === "function") ? claimFactionAt(x, y) : "pirate";
    const pr = (typeof politicalRegionAt === "function") ? politicalRegionAt(x, y) : null;
    const hit = (typeof nearestStationHit === "function") ? nearestStationHit(x, y) : { station: null, dist: Infinity };
    const names = { vex: "VEX", krag: "KRAG", nox: "NOX", player: "YOURS", pirate: "LAWLESS" };
    let space = "PIRATE VOID";
    if (fac === "player") space = "YOUR SPACE";
    else if (fac && fac !== "pirate") space = (names[fac] || fac.toUpperCase()) + " SPACE";
    const known = this.isTileExplored && this.isTileExplored(x, y);
    const stKnown = hit.station && (hit.station.discovered || known);
    return {
      sec: clamp(Math.round(dl) || 1, 1, 9),
      secCol: (typeof dangerColor === "function") ? dangerColor(dl) : "#7fdfff",
      space, fac,
      region: pr ? pr.name : (fac === "pirate" ? "Unclaimed void" : "Open space"),
      holder: names[fac] || "—",
      nearest: (stKnown && hit.station && hit.station.name) ? hit.station.name : (known ? "—" : "uncharted"),
      dist: isFinite(hit.dist) ? hit.dist : 0,
      known: !!known,
    };
  },
  galaxyMapClick(x, y) {
    const s = this.state, hit = (r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    if (hit(this._mapCloseRect())) { this.closeGalaxyMap(); return true; }
    const z = this._mapZoomRects(), cx = CONFIG.W / 2, cy = CONFIG.H / 2 + 10;
    if (hit(z.in)) { this.mapZoomBy(1.5, cx, cy); sfx("grab"); return true; }
    if (hit(z.out)) { this.mapZoomBy(1 / 1.5, cx, cy); sfx("drop"); return true; }
    if (hit(z.reset)) { this.mapZoomReset(); sfx("drop"); return true; }
    if (hit(z.waypoint)) {
      if (s.mapSetWaypointMode) {
        // armed, then the button tapped again (no map tap) → remove the waypoint / disarm
        s.mapSetWaypointMode = false; sfx("drop");
        if (s.navWaypoint) { s.navWaypoint = null; this.saveGame(); toast("◎ waypoint removed", "#7fdfff"); }
        else toast("waypoint mode off", "#7fdfff");
      } else {
        s.mapSetWaypointMode = true; sfx("grab");
        toast(s.navWaypoint ? "⌖ tap map to move · ⌖ again to remove" : "⌖ tap the map to set a waypoint", "#7fdfff");
      }
      return true;
    }
    if (s.mapSetWaypointMode) { this._setNavWaypointAt(x, y); return true; }   // armed → drop it here
    if (this.sectorMapClick(x, y)) return true;            // main bases and their card (game/sector_map.js)
    if (this.galaxyMapSitesClick(x, y)) return true;       // the log of heavy body sites (game/site_log.js)
    if (this.galaxyMapEmpireClick(x, y)) return true;      // player outpost networks (not station lanes)
    if (this.galaxyMapTerritoryClick(x, y)) return true;   // Phase 6: wedge tap → objectives panel
    return true;
  },

  drawGalaxyMap(g) {
    if (HEADLESS) return;
    const s = this.state, stations = ForgeWorld.getStations();
    const m = this._mapGeom();
    const o = this.mapPoint(0, 0);   // screen position of the world origin — the sun + all orbits pan/zoom around it
    g.fillStyle = GALAXY_MAP.bg; g.fillRect(0, 0, CONFIG.W, CONFIG.H);

    // header (close is redrawn last so zoomed wash never greys it out)
    g.fillStyle = "#8fd0ff"; g.font = "bold 13px monospace"; g.textAlign = "center";
    g.fillText("── SOLAR SYSTEM ──", CONFIG.W / 2, 28);

    // region layer: faint sector grid + player-claimed regions burning bright —
    // the territory game read at a glance (regions ARE the game map)
    const grid = s.regionGrid;
    if (grid) {
      const cell = (grid.size / m.worldR) * m.scale, half = cell / 2;
      for (const region of s.regions) {
        const p = this.mapPoint(region.cx, region.cy);
        if (region.owner === "player") {
          g.fillStyle = "rgba(87,209,201,0.4)";
          g.fillRect(p.x - half, p.y - half, cell, cell);
          g.strokeStyle = "#57d1c9"; g.lineWidth = 0.8;
          g.strokeRect(p.x - half, p.y - half, cell, cell);
        } else if (region.visited) {
          g.strokeStyle = "rgba(120,140,170,0.10)"; g.lineWidth = 0.5;
          g.strokeRect(p.x - half, p.y - half, cell, cell);
        }
      }
    }

    // orbital rings
    g.strokeStyle = "rgba(80,100,130,0.15)"; g.lineWidth = 0.5;
    for (const pdef of CONFIG.solarPlanets) {
      const rr = (pdef.orbit / m.worldR) * m.scale;
      g.beginPath(); g.arc(o.x, o.y, rr, 0, TAU); g.stroke();
    }

    // asteroid belt
    const beltInR = (CONFIG.asteroidBelt.innerR / m.worldR) * m.scale;
    const beltOutR = (CONFIG.asteroidBelt.outerR / m.worldR) * m.scale;
    g.fillStyle = "rgba(120,110,90,0.08)";
    g.beginPath(); g.arc(o.x, o.y, beltOutR, 0, TAU);
    g.arc(o.x, o.y, beltInR, 0, TAU, true); g.fill();

    // central star
    const starR = Math.max(4, (CONFIG.STAR_RADIUS / m.worldR) * m.scale);
    const starGrd = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, starR * 2.5);
    starGrd.addColorStop(0, "rgba(255,230,160,0.8)");
    starGrd.addColorStop(0.4, "rgba(255,180,60,0.3)");
    starGrd.addColorStop(1, "rgba(255,140,40,0)");
    g.fillStyle = starGrd; g.beginPath(); g.arc(o.x, o.y, starR * 2.5, 0, TAU); g.fill();
    g.fillStyle = "#ffd860"; g.beginPath(); g.arc(o.x, o.y, starR, 0, TAU); g.fill();

    // warp-route lines
    g.strokeStyle = GALAXY_MAP.routeCol; g.lineWidth = 1;
    if (g.setLineDash) g.setLineDash([6, 4]);
    for (let i = 0; i < stations.length; i++) for (let j = i + 1; j < stations.length; j++) {
      const A = stations[i], B = stations[j];
      if (!A.warpActive || !B.warpActive || !A.discovered || !B.discovered) continue;
      const pa = this.mapPoint(A.pos.x, A.pos.y), pb = this.mapPoint(B.pos.x, B.pos.y);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
    }
    if (g.setLineDash) g.setLineDash([]);

    // fog of war: inked star-chart overlay, one blit from a cached bake (world/fog.js)
    this.drawMapFog(g, m);

    // Empire wash ON TOP of fog so the whole disc shows who owns what.
    this.drawMapPoliticalRegions(g, m);

    // planets
    g.font = "8px monospace";
    for (const p of s.planets) {
      const explored = this.isTileExplored(p.x, p.y);
      const pp = this.mapPoint(p.x, p.y);
      const def = CONFIG.planetDefs[p.type];
      const pr = Math.max(3, (p.r / m.worldR) * m.scale * 1.5);
      if (explored) {
        g.fillStyle = hexA(def.mid, 0.25);
        g.beginPath(); g.arc(pp.x, pp.y, pr + 4, 0, TAU); g.fill();
        g.fillStyle = def.mid;
        g.beginPath(); g.arc(pp.x, pp.y, pr, 0, TAU); g.fill();
        g.textAlign = "center";
        g.fillStyle = "#c7d2e0";
        g.fillText(p.name, pp.x, pp.y + pr + 12);
      } else {
        g.fillStyle = "#2a3040";
        g.beginPath(); g.arc(pp.x, pp.y, pr, 0, TAU); g.fill();
      }
    }

    // outpost trade lanes: dashed teal between owned outposts running freighter
    // loops; a raided lane pulses red (same alarm language as attacked outposts).
    // Inspecting an empire network brightens that web and dims the others.
    const focusIds = this._empireFocusIds();
    const inspecting = !!focusIds;
    for (const pr of this.tradeRoutePairs()) {
      const pa = this.mapPoint(pr.a.x, pr.a.y), pb = this.mapPoint(pr.b.x, pr.b.y);
      const focused = !inspecting || (focusIds.has(pr.a.id) && focusIds.has(pr.b.id));
      if (pr.raided) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
        g.strokeStyle = "#ff5060"; g.globalAlpha = (focused ? 0.4 : 0.16) + pulse * (focused ? 0.55 : 0.2); g.lineWidth = focused && inspecting ? 2.2 : 1.6;
      } else if (inspecting && focused) {
        g.strokeStyle = "#57e6ff"; g.globalAlpha = 0.85; g.lineWidth = 2.1;
      } else {
        g.strokeStyle = "#22cccc"; g.globalAlpha = inspecting ? 0.18 : 0.5; g.lineWidth = 1;
      }
      if (g.setLineDash) g.setLineDash(inspecting && focused && !pr.raided ? [7, 4] : [5, 5]);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
    }
    if (g.setLineDash) g.setLineDash([]);
    g.globalAlpha = 1;
    if (this.drawConvoyLanesMap) this.drawConvoyLanesMap(g);
    if (s.tradeRaid) {   // ambush point: pulsing red ring on the overlay
      const p = this.mapPoint(s.tradeRaid.x, s.tradeRaid.y);
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
      g.strokeStyle = "#ff5060"; g.globalAlpha = 0.5 + pulse * 0.5; g.lineWidth = 1.4;
      g.beginPath(); g.arc(p.x, p.y, 5 + pulse * 3, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }

    this.drawSectorRings(g);
    // outposts: faction diamonds, player-held stand out, attacked ones pulse
    const selPost = s.mapEmpireOutpostId;
    for (const o of (s.outposts || [])) {
      if (!o.discovered && o.owner !== "player") continue;
      const p = this.mapPoint(o.x, o.y), col = this.outpostFactionCol(o);
      const inFocus = !!(focusIds && focusIds.has(o.id));
      let r = o.owner === "player" ? 4 : 2.8;
      if (inFocus) r += 1.6;
      if (o.sector && o.sector.main === o) r += 1.4;   // a main base
      if (o.id === selPost) r += 1.4;
      if (o.underAttack) r *= 1 + 0.35 * Math.sin(s.t * 6);
      if (inFocus) {
        g.strokeStyle = "rgba(87,230,255,0.55)"; g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, r + 4, 0, TAU); g.stroke();
      }
      g.fillStyle = o.underAttack ? "#ff5060" : col;
      g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y);
      g.closePath(); g.fill();
      if (o.owner === "player") { g.strokeStyle = o.id === selPost ? "#57e6ff" : "#e8fdf9"; g.lineWidth = o.id === selPost ? 1.4 : 0.8; g.stroke(); }
    }

    // region sites: typed glyphs — ⬡ asteroid cluster, ✕ shipwreck, ✦ alien derelict
    g.font = "bold 9px monospace"; g.textAlign = "center";
    const named = [];
    for (const t of (s.sites || [])) {
      if (!t.discovered && !t.marked) continue;
      const p = this.mapPoint(t.x, t.y), def = SITE_DEFS[t.type];
      g.fillStyle = t.discovered ? def.mapCol : "#d6ff7a";
      g.fillText(t.discovered ? def.glyph : "?", p.x, p.y + 3);   // ?: another site has pointed to it
      if (t.discovered && this.siteIsFortress(t)) {   // its name, where there is room for it: zoomed in there is more
        g.font = "bold 8px monospace"; const w = g.measureText(t.name).width / 2 + 3, y = [p.y + 13, p.y - 8].find(y => named.every(q => Math.abs(q.x - p.x) > q.w + w || Math.abs(q.y - y) > 9));
        if (y != null) { named.push({ x: p.x, y, w }); g.fillStyle = this.siteStands(t) ? "#ff9a3c" : "#8aa0b0"; g.fillText(t.name, p.x, y); } g.font = "bold 9px monospace";
      }
      if (!t.discovered) { g.strokeStyle = "#d6ff7a"; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, 7, 0, TAU); g.stroke(); }
    }

    // survey contacts: whatever the sweeps picked up but you haven't flown to.
    // Deliberately vague and dim — a heading to chase, not an answer.
    if (s.scannedRegions && s.scannedRegions.size) {
      const seen = new Set();
      for (const rid of s.scannedRegions) {
        const reg = this.regionGet(rid); if (!reg) continue;
        for (const c of this.regionContacts(reg)) {
          const key = (c.x | 0) + "," + (c.y | 0); if (seen.has(key)) continue; seen.add(key);
          const p = this.mapPoint(c.x, c.y);
          if (p.x < -8 || p.x > CONFIG.W + 8 || p.y < -8 || p.y > CONFIG.H + 8) continue;
          g.globalAlpha = 0.5;
          g.fillStyle = c.cls === "hostile" ? "#ff8a8a" : c.cls === "signal" ? "#7fdfff" : "#9fb4c8";
          g.fillText(c.cls === "hostile" ? "△" : c.cls === "signal" ? "⌁" : "◌", p.x, p.y + 3);
          g.globalAlpha = 1;
        }
      }
    }
    g.textAlign = "left";

    // station nodes — faction tint so the three constellations read at a glance
    for (const st of stations) {
      if (!st.discovered) continue;
      const p = this.mapPoint(st.pos.x, st.pos.y);
      const home = st.id === s.homeStationId;
      const facCol = (st.faction && POLITICS.factionCol[st.faction]) || "#57d1c9";
      const col = home ? "#ffd24a" : facCol;
      g.fillStyle = hexA(col, 0.22);
      g.beginPath(); g.arc(p.x, p.y, 8, 0, TAU); g.fill();
      g.strokeStyle = col; g.lineWidth = home ? 1.6 : 1;
      g.beginPath(); g.arc(p.x, p.y, 8, 0, TAU); g.stroke();
      g.fillStyle = col;
      g.beginPath(); g.arc(p.x, p.y, 2, 0, TAU); g.fill();
      if (m.zoom > 1.65) {
        g.font = "bold 7px monospace"; g.textAlign = "center";
        g.fillText(st.name, p.x, p.y - 11);
        g.textAlign = "left";
      }
    }

    // player waypoints: uncharted stations flagged on the warp screen (fly here to unlock warp)
    const pulseW = 0.5 + 0.5 * Math.sin(s.t * 4);
    for (const sid of (s.markedStations || [])) {
      const st = stations.find(x => x.id === sid);
      if (!st || st.discovered) continue;   // once discovered it draws as a normal node
      const p = this.mapPoint(st.pos.x, st.pos.y);
      g.strokeStyle = "#ffd24a"; g.lineWidth = 1.5;
      g.beginPath(); g.arc(p.x, p.y, 7 + pulseW * 4, 0, TAU); g.stroke();
      g.fillStyle = "#ffd24a";
      g.beginPath(); g.moveTo(p.x, p.y - 5); g.lineTo(p.x + 5, p.y); g.lineTo(p.x, p.y + 5); g.lineTo(p.x - 5, p.y); g.closePath(); g.fill();
      g.fillStyle = "#ffe9a8"; g.font = "bold 8px monospace"; g.textAlign = "center";
      g.fillText("⌖ WAYPOINT", p.x, p.y - 12);
      g.textAlign = "left";
    }

    // trade drones
    g.fillStyle = "#57e6ff";
    for (const d of s.drones || []) {
      if (d.destroyed || d.arrived) continue;
      const dp = this.dronePos(d), p = this.mapPoint(dp.x, dp.y);
      g.beginPath(); g.arc(p.x, p.y, 2, 0, TAU); g.fill();
    }
    // NPC traders
    g.fillStyle = "#e8edf4";
    const mapZ = s.mapZoom || 1;
    for (const t of s.npcTraders || []) {
      if (t.dead || t.kind === "escort") continue;
      if (mapZ < 1.2 && (t.id & 3)) continue;
      const p = this.mapPoint(t.x, t.y);
      g.fillRect(p.x, p.y, 1.5, 1.5);
    }
    // empire traffic: freighters on outpost lanes + reinforcement hops (selected net)
    if (this.drawEmpireTrafficMap) this.drawEmpireTrafficMap(g);

    // fleet drones (hangar drones are docked — no map presence)
    for (const f of s.playerFleet || []) {
      if (f.role === "hangar") continue;
      const fx = f && typeof f.x === "number" ? f.x : s.x;
      const fy = f && typeof f.y === "number" ? f.y : s.y;
      const p = this.mapPoint(fx, fy);
      g.fillStyle = "#2c8b82";
      g.beginPath(); g.moveTo(p.x, p.y - 3); g.lineTo(p.x + 2.5, p.y + 2); g.lineTo(p.x - 2.5, p.y + 2);
      g.closePath(); g.fill();
    }

    // encounters
    for (const e of s.encounters || []) {
      if (e.resolved) continue;
      const p = this.mapPoint(e.x, e.y), r = 4;
      g.lineWidth = 1.5;
      if (e.type === "pirate_ambush") { g.fillStyle = "#ff5060"; g.beginPath(); g.arc(p.x, p.y, r - 1, 0, TAU); g.fill(); }
      else if (e.type === "faction_battle") { g.strokeStyle = "#b06cff"; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke(); }
      else if (e.type === "derelict") { g.strokeStyle = "#ffd24a"; g.beginPath();
        g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y);
        g.closePath(); g.stroke(); }
      else if (e.type === "distress_signal") { g.strokeStyle = "#ff9a3c"; g.beginPath();
        g.moveTo(p.x, p.y - r); g.lineTo(p.x + r * 0.87, p.y + r * 0.5); g.lineTo(p.x - r * 0.87, p.y + r * 0.5);
        g.closePath(); g.stroke(); }
    }

    // active quest marker — a labelled, pulsing beacon at wherever the current contract resolves
    const c = (s.contracts || [])[0];
    const qloc = this._questLocation(c);
    if (c && qloc) {
      const p = this.mapPoint(qloc.x, qloc.y), done = c.status === "complete";
      const col = done ? "#7bd88f" : "#ffd24a", pulseQ = 0.5 + 0.5 * Math.sin(s.t * 4);
      g.strokeStyle = col; g.lineWidth = 1.5;
      g.beginPath(); g.arc(p.x, p.y, 9 + pulseQ * 5, 0, TAU); g.stroke();
      g.fillStyle = col; g.font = "bold 12px monospace"; g.textAlign = "center";
      g.fillText("✦", p.x, p.y - 11);
      let title = c.title || "QUEST"; if (title.length > 22) title = title.slice(0, 21) + "…";
      g.font = "bold 8px monospace";
      g.fillText((done ? "✔ " : "◆ ") + title, p.x, p.y + 20);
      g.textAlign = "left";
    }

    // user nav waypoint (set via the ⌖ button) — the in-flight HUD arrow points here
    if (s.navWaypoint) {
      const wp = this.mapPoint(s.navWaypoint.x, s.navWaypoint.y), pw = 0.5 + 0.5 * Math.sin(s.t * 4);
      g.strokeStyle = "#7fdfff"; g.lineWidth = 1.5;
      g.beginPath(); g.arc(wp.x, wp.y, 8 + pw * 4, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(wp.x - 9, wp.y); g.lineTo(wp.x + 9, wp.y); g.moveTo(wp.x, wp.y - 9); g.lineTo(wp.x, wp.y + 9); g.stroke();
      g.fillStyle = "#bfefff"; g.font = "bold 8px monospace"; g.textAlign = "center";
      g.fillText("◎ WAYPOINT", wp.x, wp.y - 13);
      g.textAlign = "left";
      this.drawWaypointSpaceCard(g, wp, this.waypointSpaceInfo(s.navWaypoint.x, s.navWaypoint.y));
    }

    // player
    const pp = this.mapPoint(s.x, s.y), pulse = 0.5 + 0.5 * Math.sin(s.t * 4);
    g.fillStyle = "#ffffff";
    g.beginPath(); g.arc(pp.x, pp.y, 4, 0, TAU); g.fill();
    g.strokeStyle = `rgba(255,255,255,${(0.75 - pulse * 0.55).toFixed(3)})`; g.lineWidth = 1.5;
    g.beginPath(); g.arc(pp.x, pp.y, 5 + pulse * 5, 0, TAU); g.stroke();

    // scale bar
    const segW = (GALAXY_MAP.scaleRefU / m.worldR) * m.scale, sy0 = CONFIG.H - 26;
    g.strokeStyle = "#9aa7b8"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(14, sy0); g.lineTo(14 + segW, sy0); g.stroke();
    g.beginPath(); g.moveTo(14, sy0 - 3); g.lineTo(14, sy0 + 3); g.stroke();
    g.beginPath(); g.moveTo(14 + segW, sy0 - 3); g.lineTo(14 + segW, sy0 + 3); g.stroke();
    g.fillStyle = "#9aa7b8"; g.font = "9px monospace"; g.textAlign = "left";
    g.fillText(GALAXY_MAP.scaleRefU + "u", 14, sy0 - 7);

    // empire progress — win condition: control all 10 political regions
    g.fillStyle = "#57d1c9"; g.font = "bold 9px monospace"; g.textAlign = "left";
    g.fillText("YOUR EMPIRE: " + (s.empireRegions || 0) + " / 10 REGIONS", 12, 38);

    // faction legend (political layer)
    this.drawMapPoliticalLegend(g);

    // active-quest tracker — always visible so you know what you're chasing
    if (c) {
      const done = c.status === "complete";
      let qt = c.title || "QUEST"; if (qt.length > 26) qt = qt.slice(0, 25) + "…";
      g.fillStyle = done ? "#7bd88f" : "#ffd24a"; g.font = "bold 9px monospace"; g.textAlign = "center";
      g.fillText((done ? "✔ QUEST DONE: " : "◆ TRACKING: ") + qt, CONFIG.W / 2, CONFIG.H - 58);
    }

    // trade network progress — charting a station now also unlocks its warp
    const discovered = stations.filter(st => st.discovered).length;
    const marked = (s.markedStations || []).filter(id => { const st = stations.find(x => x.id === id); return st && !st.discovered; }).length;
    g.fillStyle = "#5a6a82"; g.font = "9px monospace"; g.textAlign = "center";
    g.fillText(`Stations charted: ${discovered}/${stations.length}` + (marked ? `   ·   ${marked} waypoint${marked > 1 ? "s" : ""}` : ""), CONFIG.W / 2, CONFIG.H - 42);
    g.fillText((m.zoom > 1.0001 ? "drag to pan · " : "") + "pinch / scroll to zoom · ⌖ sets a waypoint", CONFIG.W / 2, CONFIG.H - 10);
    g.textAlign = "left";

    // arming banner while the ⌖ set-waypoint mode is active
    if (s.mapSetWaypointMode) {
      const t = s.navWaypoint ? "⌖ TAP MAP TO MOVE · ⌖ AGAIN TO REMOVE" : "⌖ TAP THE MAP TO SET A WAYPOINT", tx = CONFIG.W / 2, ty = 46;
      g.font = "bold 10px monospace"; g.textAlign = "center";
      const bw = g.measureText(t).width + 22;
      g.fillStyle = "rgba(10,22,30,0.92)"; g.strokeStyle = "#7fdfff"; g.lineWidth = 1;
      g.beginPath(); g.roundRect(tx - bw / 2, ty - 13, bw, 21, 7); g.fill(); g.stroke();
      g.fillStyle = "#bfefff"; g.fillText(t, tx, ty + 2);
      g.textAlign = "left";
    }

    // zoom controls (drawn last so they sit above the map)
    this._drawMapZoomControls(g);

    // Phase 6: territory objectives panel — topmost (game/objectives.js)
    this.drawTerritoryPanelOverlay(g);
    if (this.drawEmpirePanelOverlay) this.drawEmpirePanelOverlay(g);
    this.drawSiteLog(g);
    this.drawSectorCard(g);
    this._drawMapCloseButton(g);
  },

  drawWaypointSpaceCard(g, wp, info) {
    if (!info) return;
    const w = 168, h = 78;
    let x = wp.x + 14, y = wp.y + 12;
    if (x + w > CONFIG.W - 48) x = wp.x - w - 14;
    if (y + h > CONFIG.H - 72) y = wp.y - h - 16;
    if (x < 10) x = 10;
    if (y < 56) y = 56;
    g.fillStyle = "rgba(8,14,22,0.92)";
    g.strokeStyle = info.secCol || "#7fdfff"; g.lineWidth = 1;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, 8); else g.rect(x, y, w, h);
    g.fill(); g.stroke();
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    g.fillStyle = info.secCol || "#7fdfff"; g.font = "bold 11px monospace";
    g.fillText("SEC " + info.sec, x + 10, y + 16);
    g.fillStyle = "#c7d2e0"; g.font = "bold 9px monospace";
    g.fillText(info.space, x + 64, y + 16);
    g.fillStyle = "#9aa7b8"; g.font = "8px monospace";
    g.fillText(info.region, x + 10, y + 34);
    g.fillText("held: " + info.holder, x + 10, y + 48);
    const range = info.dist >= 1000 ? (info.dist / 1000).toFixed(1) + "k" : Math.round(info.dist) + "u";
    g.fillText("hub: " + info.nearest + " · " + range, x + 10, y + 62);
  },

  // bottom-right cluster: [+] [−] [⌂] [⌖] with a live "N.N×" readout above
  _drawMapZoomControls(g) {
    const s = this.state, z = this._mapZoomRects(), zoom = s.mapZoom || 1;
    // on = usable/lit, hot = actively armed (bright cyan)
    const btn = (r, glyph, on, hot) => {
      g.fillStyle = hot ? "rgba(28,52,64,0.95)" : "rgba(20,29,43,0.9)";
      g.strokeStyle = hot ? "#7fdfff" : (on ? "#57d1c9" : "#2b3648"); g.lineWidth = hot ? 1.5 : 1;
      g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 7); g.fill(); g.stroke();
      g.fillStyle = hot ? "#bfefff" : (on ? "#e8edf4" : "#4a5568"); g.font = "bold 16px monospace"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(glyph, r.x + r.w / 2, r.y + r.h / 2 + 1);
      g.textBaseline = "alphabetic";
    };
    btn(z.in, "+", zoom < this.GALAXY_ZOOM_MAX - 1e-3);
    btn(z.out, "−", zoom > 1.0001);
    btn(z.reset, "⌂", zoom > 1.0001);
    btn(z.waypoint, "⌖", !!s.navWaypoint, !!s.mapSetWaypointMode);   // lit once a waypoint exists, hot while arming
    g.fillStyle = "#8fd0ff"; g.font = "bold 9px monospace"; g.textAlign = "center";
    g.fillText(zoom.toFixed(1) + "×", z.in.x + z.in.w / 2, z.in.y - 6);
    g.textAlign = "left";
  },

  // minimal in-flight guide toward the nav waypoint: a light edge arrow + faint
  // guide line when it's off-screen, a small crosshair ring when it's on-screen
  drawWaypointHUD(g) {
    if (HEADLESS) return;
    const s = this.state; if (!s.navWaypoint) return;
    const W = CONFIG.W, H = CONFIG.H, inset = 22;
    const pt = this.SF(s.navWaypoint.x, s.navWaypoint.y);
    const dist = Math.hypot(s.x - s.navWaypoint.x, s.y - s.navWaypoint.y);
    const label = "◎ " + (dist >= 1000 ? (dist / 1000).toFixed(1) + "k" : Math.round(dist) + "u");
    const on = pt.x >= 0 && pt.x <= W && pt.y >= 0 && pt.y <= H;
    g.save();
    g.strokeStyle = "#7fdfff"; g.fillStyle = "#7fdfff";
    if (on) {
      const pw = 0.5 + 0.5 * Math.sin(s.t * 5);
      g.globalAlpha = 0.85; g.lineWidth = 1.5;
      g.beginPath(); g.arc(pt.x, pt.y, 9 + pw * 3, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(pt.x - 7, pt.y); g.lineTo(pt.x + 7, pt.y); g.moveTo(pt.x, pt.y - 7); g.lineTo(pt.x, pt.y + 7); g.stroke();
      g.globalAlpha = 0.7; g.font = "bold 9px monospace"; g.textAlign = "center";
      g.fillText(label, pt.x, pt.y - 14); g.textAlign = "left";
    } else {
      const cx = W / 2, cy = H / 2, a = Math.atan2(pt.y - cy, pt.x - cx);
      // where the line to it leaves the picture between the instruments above and below
      const k = Math.min(W / 390, H / 700), top = Math.min(258 * k, H * 0.32), low = H - Math.min(232 * k, H * 0.32), c = Math.cos(a), n = Math.sin(a);
      const far = Math.min(c ? (cx - inset) / Math.abs(c) : 1e9, n ? (n < 0 ? cy - top : low - cy) / Math.abs(n) : 1e9), ex = cx + c * far, ey = cy + n * far;
      g.globalAlpha = 0.30; g.lineWidth = 1.5;   // faint guide line from just ahead of the ship toward the edge
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46); g.lineTo(ex - Math.cos(a) * 13, ey - Math.sin(a) * 13); g.stroke();
      g.globalAlpha = 0.9;
      g.save(); g.translate(ex, ey); g.rotate(a);
      g.beginPath(); g.moveTo(10, 0); g.lineTo(-7, -6); g.lineTo(-7, 6); g.closePath(); g.fill();
      g.restore();
      g.globalAlpha = 0.78; g.font = "bold 9px monospace"; g.textAlign = "center";
      g.fillText(label, clamp(ex, 30, W - 30), ey - 12);
      g.textAlign = "left";
    }
    g.restore();
  },

  // ---- faction politics overlay (game/regions.js + game/politics.js) ----------
  // Visible chart of a named territory: its hub is discovered, or you've flown the cell.
  _mapTerritoryKnown(r) {
    if (!r) return false;
    const stations = ForgeWorld.getStations();
    const st = stations.find(x => x.id === r.seedStationIdx);
    if (st && st.discovered) return true;
    if (r.seedX != null && this.isTileExplored(r.seedX, r.seedY)) return true;
    return false;
  },
  _mapFactionCentroid(faction) {
    let sx = 0, sy = 0, n = 0;
    for (const r of REGIONS) {
      if (r.faction !== faction || r.seedX == null) continue;
      sx += r.seedX; sy += r.seedY; n++;
    }
    return n ? { x: sx / n, y: sy / n } : null;
  },
  // Live empire wash: every claimed cell, fog or not. Player wells carve cyan.
  drawMapPoliticalRegions(g, m) {
    if (typeof REGIONS === "undefined") return;
    const s = this.state;
    const half = ((CONFIG.sectorSize || 4000) / 2 / m.worldR) * m.scale;
    const cells = s.regions || [];
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const fac = cell.faction;
      if (!fac || fac === "pirate") continue;
      const p = this.mapPoint(cell.cx, cell.cy);
      if (p.x < -12 || p.x > CONFIG.W + 12 || p.y < -12 || p.y > CONFIG.H + 12) continue;
      const col = POLITICS.factionCol[fac] || "#9aa7b8";
      const fall = cell.claimFalloff != null ? cell.claimFalloff : 0.5;
      const known = this.isTileExplored(cell.cx, cell.cy);
      let alpha = (known ? 0.10 : 0.07) + (fac === "player" ? 0.28 : 0.16) * fall * fall;
      const rdef = cell.politicalId ? getRegion(cell.politicalId) : null;
      if (rdef && s.t - rdef.lastContestT < POLITICS.contestPulseT) {
        const blink = 0.5 + 0.5 * Math.sin(s.t * 5);
        alpha = 0.12 + blink * 0.16;
      }
      if (cell.politicalId && cell.politicalId === s.mapTerritoryPanel) alpha = Math.max(alpha, 0.34);
      g.fillStyle = hexA(col, Math.min(0.42, alpha));
      g.fillRect(p.x - half, p.y - half, half * 2 + 0.4, half * 2 + 0.4);
    }
    g.textAlign = "center";
    if (m.zoom <= 1.65) {
      g.font = "bold 11px monospace";
      for (const fac of ["vex", "krag", "nox"]) {
        const c = this._mapFactionCentroid(fac);
        if (!c) continue;
        const lp = this.mapPoint(c.x, c.y);
        g.fillStyle = hexA(POLITICS.factionCol[fac], 0.92);
        g.fillText(fac.toUpperCase(), lp.x, lp.y);
      }
    } else {
      g.font = "bold 7px monospace";
      for (const r of REGIONS) {
        if (!this._mapTerritoryKnown(r)) continue;
        const lx = r.seedX != null ? r.seedX : 0, ly = r.seedY != null ? r.seedY : 0;
        const lp = this.mapPoint(lx, ly);
        g.fillStyle = hexA(POLITICS.factionCol[r.controller] || "#c7d2e0", 0.95);
        g.fillText(r.name.toUpperCase(), lp.x, lp.y + 14);
      }
    }
    g.textAlign = "left";
  },
  // corner legend: faction swatches + live outpost holdings
  drawMapPoliticalLegend(g) {
    if (typeof POLITICS === "undefined") return;
    const lay = this._mapLegendLayout();
    g.font = "8px monospace"; g.textAlign = "left"; g.textBaseline = "middle";
    for (const row of lay.rows) {
      const icon = (typeof ART !== "undefined" && ART.get) ? ART.get("icon_" + row.key) : null;
      if (icon) g.drawImage(icon, 12, row.y - 7, 14, 14);
      else { g.fillStyle = POLITICS.factionCol[row.key] || "#c7d2e0"; g.fillRect(12, row.y - 3, 7, 7); }
      g.fillStyle = row.key === "player" ? "#57e6ff" : "#c7d2e0";
      g.fillText(row.label, 30, row.y);
    }
    g.fillStyle = POLITICS.factionCol.pirate || "#6a7380";
    g.fillRect(12, lay.pirateY - 3, 7, 7);
    g.fillStyle = "#9aa7b8";
    g.fillText(lay.pirateLabel, 30, lay.pirateY);
    for (const [b, open, shut, name] of [[lay.empireBtn, !!this.state.mapEmpireOpen, "EMPIRE ▸  inspect nets", "EMPIRE ▾"], [lay.sitesBtn, !!this.state.mapSites, "SITES ▸  " + this.state.sites.filter(t => t.discovered).length + " found", "SITES ▾"]]) {
      if (!b) continue;
      g.fillStyle = open ? "rgba(20,50,56,0.92)" : "rgba(12,22,30,0.88)";
      g.strokeStyle = open ? "#57e6ff" : "#2a6a72"; g.lineWidth = 1;
      g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 6); g.fill(); g.stroke();
      g.fillStyle = "#57e6ff"; g.font = "bold 8px monospace";
      g.fillText(open ? name : shut, b.x + 8, b.y + b.h / 2);
    }
    g.textBaseline = "alphabetic";
  },

  _mapLegendLayout() {
    const s = this.state, counts = { vex: 0, krag: 0, nox: 0, player: 0, pirate: 0 };
    for (const o of s.outposts || []) if (counts[o.owner] != null) counts[o.owner]++;
    const voids = (s.regions || []).filter(c => c.faction === "pirate").length;
    let y = 54;
    const rows = [];
    for (const [key, name] of [["vex", "VEX"], ["krag", "KRAG"], ["nox", "NOX"], ["player", "YOURS"]]) {
      if (key === "player" && !counts.player) continue;
      rows.push({
        key, y, h: 16,
        x: 12, w: 160,
        label: name + " · " + counts[key] + " outposts",
      });
      y += 16;
    }
    const pirateY = y;
    y += 16;
    const yours = rows.find(r => r.key === "player") || null;
    const empireBtn = counts.player
      ? { x: 12, y: y + 2, w: 168, h: 20 }
      : null;
    if (empireBtn) y += 26;
    return {
      rows, yours, pirateY,
      pirateLabel: "PIRATE VOID · " + (counts.pirate || 0) + " dens · " + voids + " cells",
      empireBtn, sitesBtn: { x: 12, y: y + 2, w: 140, h: 24 }, counts,
    };
  },

  // ---- empire inspector (player outpost nets + reinforce queues) -------------
  // Station-to-station NPC / convoy lanes are a different system and stay out of this.
  _empireFocusIds() {
    const s = this.state;
    if (!s || !s.mapEmpireOpen || s.mapEmpireNetId == null) return null;
    const root = this.outpostById(s.mapEmpireNetId);
    if (!root) return null;
    const mem = this.outpostNetworkMembers ? this.outpostNetworkMembers(root, "player") : [root];
    const ids = new Set();
    for (const o of mem) ids.add(o.id);
    return ids;
  },
  empireNetworkSummary(root) {
    if (!root) return null;
    const mem = this.outpostNetworkMembers ? this.outpostNetworkMembers(root, "player") : [root];
    const st = this.networkReinforceState ? this.networkReinforceState(root, "player") : null;
    const max = (typeof CONFIG !== "undefined" && CONFIG.outpostStationedMax) || 3;
    let stationed = 0, trading = 0, defending = 0;
    for (const o of mem) {
      for (const d of (o.stationedDrones || [])) {
        stationed++;
        if (d.state === "trade" || (d.route && d.state !== "stationed")) trading++;
        if (d.state === "defend" || d.state === "return") defending++;
      }
    }
    let lanes = 0, raided = false;
    if (this.tradeRoutePairs) {
      const ids = new Set(mem.map(o => o.id));
      for (const p of this.tradeRoutePairs()) {
        if (ids.has(p.a.id) && ids.has(p.b.id)) { lanes++; if (p.raided) raided = true; }
      }
    }
    const label = this.regionLabel
      ? this.regionLabel(this.regionGet(root.regionId))
      : String(root.id);
    return {
      root, mem, st, label, n: mem.length,
      berths: stationed, berthMax: mem.length * max,
      queue: st ? st.queue.length : 0,
      queueMax: (typeof RF_NET !== "undefined" && RF_NET.queueMax) || 18,
      transit: st ? st.transit.length : 0,
      trading, defending, lanes, raided,
      attack: mem.some(o => o.underAttack),
    };
  },
  empireInspectorModel() {
    const s = this.state;
    if (!s) return null;
    const roots = this.allPlayerNetworkRoots ? this.allPlayerNetworkRoots() : [];
    const nets = roots.map(r => this.empireNetworkSummary(r)).filter(Boolean);
    nets.sort((a, b) => b.n - a.n || String(a.label).localeCompare(String(b.label)));
    let selected = nets.find(n => n.root.id === s.mapEmpireNetId) || null;
    if (!selected && nets.length) selected = nets[0];
    const posts = [];
    if (selected) {
      const max = (typeof CONFIG !== "undefined" && CONFIG.outpostStationedMax) || 3;
      for (const o of selected.mem) {
        const ds = o.stationedDrones || [];
        posts.push({
          o, id: o.id,
          name: this.regionLabel ? this.regionLabel(this.regionGet(o.regionId)) : String(o.id),
          n: ds.length, max,
          trade: ds.filter(d => d.state === "trade").length,
          defend: ds.filter(d => d.state === "defend" || d.state === "return").length,
          attack: !!o.underAttack,
          selected: o.id === s.mapEmpireOutpostId,
        });
      }
      posts.sort((a, b) => (b.selected ? 1 : 0) - (a.selected ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
    }
    const queue = [], transit = [];
    if (selected && selected.st) {
      for (const d of selected.st.queue)
        queue.push({ id: d.id, tier: d.tier, name: "T" + d.tier + " waiting" });
      for (const t of selected.st.transit) {
        const dest = this.outpostById(t.destId);
        const destName = dest && this.regionLabel
          ? this.regionLabel(this.regionGet(dest.regionId)) : String(t.destId);
        const hop = (t.hop || 0) + 1, hops = (t.path && t.path.length) || 1;
        transit.push({
          id: t.drone && t.drone.id, tier: t.drone && t.drone.tier,
          name: "T" + ((t.drone && t.drone.tier) || 0) + " → " + destName + "  " + hop + "/" + hops,
        });
      }
    }
    const totals = {
      posts: (s.outposts || []).filter(o => o.owner === "player").length,
      nets: nets.length,
      earnings: s.tradeRouteEarnings || 0,
      berths: nets.reduce((a, n) => a + n.berths, 0),
      berthMax: nets.reduce((a, n) => a + n.berthMax, 0),
      queue: nets.reduce((a, n) => a + n.queue, 0),
      transit: nets.reduce((a, n) => a + n.transit, 0),
    };
    return { totals, nets, selected, posts, queue, transit };
  },
  _empirePanelRect() {
    const w = Math.min(220, Math.max(168, CONFIG.W * 0.46));
    const h = Math.min(348, CONFIG.H - 196);
    return { x: CONFIG.W - 12 - w, y: 48, w, h };
  },
  _empireOpen(root, outpost) {
    const s = this.state;
    s.mapEmpireOpen = true;
    s.mapTerritoryPanel = null; s.mapSites = null;
    if (root) s.mapEmpireNetId = root.id != null ? root.id : root;
    if (outpost) s.mapEmpireOutpostId = outpost.id != null ? outpost.id : outpost;
    else if (root && s.mapEmpireOutpostId == null) s.mapEmpireOutpostId = root.id;
  },
  _empireSelectOutpost(o) {
    if (!o || o.owner !== "player") return false;
    const root = this.outpostNetworkRoot ? this.outpostNetworkRoot(o, "player") : o;
    this._empireOpen(root, o);
    sfx("grab");
    return true;
  },
  _mapPickPlayerOutpost(sx, sy) {
    const s = this.state;
    let best = null, bd = 14;
    const focus = this._empireFocusIds();
    for (const o of (s.outposts || [])) {
      if (o.owner !== "player") continue;
      if (!o.discovered && !s.mapEmpireOpen) continue;
      const p = this.mapPoint(o.x, o.y);
      const d = Math.hypot(sx - p.x, sy - p.y);
      const pad = (focus && focus.has(o.id)) ? 16 : 12;
      if (d < pad && d < bd) { bd = d; best = o; }
    }
    return best;
  },
  galaxyMapEmpireClick(x, y) {
    const s = this.state, hit = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const lay = this._mapLegendLayout();
    if (hit(lay.empireBtn) || hit(lay.yours && { x: lay.yours.x, y: lay.yours.y - 8, w: lay.yours.w, h: lay.yours.h })) {
      if (s.mapEmpireOpen) {
        s.mapEmpireOpen = false; s.mapEmpireNetId = null; s.mapEmpireOutpostId = null; sfx("drop");
      } else {
        const roots = this.allPlayerNetworkRoots ? this.allPlayerNetworkRoots() : [];
        this._empireOpen(roots[0] || null, null);
        sfx("grab");
      }
      return true;
    }
    if (s.mapEmpireOpen) {
      const r = this._empirePanelRect();
      if (hit({ x: r.x + r.w - 32, y: r.y + 4, w: 28, h: 24 })) {
        s.mapEmpireOpen = false; s.mapEmpireNetId = null; s.mapEmpireOutpostId = null; sfx("drop");
        return true;
      }
      if (hit(r)) {
        const m = this.empireInspectorModel();
        if (!m) return true;
        let y0 = r.y + 58;
        for (const n of m.nets) {
          const row = { x: r.x + 8, y: y0 - 10, w: r.w - 16, h: 28 };
          if (hit(row)) {
            s.mapEmpireNetId = n.root.id;
            s.mapEmpireOutpostId = n.root.id;
            sfx("grab");
            return true;
          }
          y0 += 30;
        }
        y0 += 10;
        for (const p of m.posts.slice(0, 8)) {
          const row = { x: r.x + 8, y: y0 - 10, w: r.w - 16, h: 22 };
          if (hit(row)) { this._empireSelectOutpost(p.o); return true; }
          y0 += 22;
        }
        return true;
      }
    }
    const o = this._mapPickPlayerOutpost(x, y);
    if (o) return this._empireSelectOutpost(o);
    return false;
  },
  drawEmpirePanelOverlay(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (!s.mapEmpireOpen) return;
    const m = this.empireInspectorModel();
    if (!m) return;
    const r = this._empirePanelRect();
    g.fillStyle = "rgba(8,16,22,0.94)"; g.strokeStyle = "#2a6a72"; g.lineWidth = 1.2;
    g.beginPath();
    if (g.roundRect) g.roundRect(r.x, r.y, r.w, r.h, 10); else g.rect(r.x, r.y, r.w, r.h);
    g.fill(); g.stroke();
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    let y = r.y + 18;
    g.fillStyle = "#57e6ff"; g.font = "bold 10px monospace";
    g.fillText("OUTPOST EMPIRE", r.x + 12, y);
    g.fillStyle = "#9aa7b8"; g.font = "bold 12px monospace";
    g.fillText("✕", r.x + r.w - 24, y);
    y += 14;
    g.fillStyle = "#9aa7b8"; g.font = "8px monospace";
    g.fillText(m.totals.posts + " posts · " + m.totals.nets + " net" + (m.totals.nets === 1 ? "" : "s")
      + " · " + m.totals.earnings + "cr lanes", r.x + 12, y);
    y += 11;
    g.fillText("berths " + m.totals.berths + "/" + m.totals.berthMax
      + " · Q " + m.totals.queue + " · fly " + m.totals.transit, r.x + 12, y);
    y += 16;
    g.fillStyle = "#22cccc"; g.font = "bold 8px monospace";
    g.fillText("NETWORKS  (tap to highlight)", r.x + 12, y); y += 12;
    g.font = "8px monospace";
    for (const n of m.nets) {
      const on = m.selected && n.root.id === m.selected.root.id;
      g.fillStyle = on ? "rgba(34,80,88,0.9)" : "rgba(16,24,32,0.5)";
      g.fillRect(r.x + 8, y - 10, r.w - 16, 26);
      g.fillStyle = n.attack || n.raided ? "#ff9a3c" : (on ? "#57e6ff" : "#c7d2e0");
      let title = n.label; if (title.length > 18) title = title.slice(0, 17) + "…";
      g.fillText((on ? "▸ " : "  ") + title + " · " + n.n + " post" + (n.n === 1 ? "" : "s"), r.x + 12, y);
      g.fillStyle = "#8aa0b0";
      g.fillText("lanes " + n.lanes + " · " + n.berths + "/" + n.berthMax
        + " · Q " + n.queue + " → " + n.transit, r.x + 12, y + 10);
      y += 30;
    }
    if (m.selected) {
      y += 4;
      g.fillStyle = "#22cccc"; g.font = "bold 8px monospace";
      g.fillText("POSTS  ·  Q " + m.selected.queue + "/" + m.selected.queueMax, r.x + 12, y); y += 12;
      g.font = "8px monospace";
      for (const p of m.posts.slice(0, 8)) {
        g.fillStyle = p.selected ? "#57e6ff" : (p.attack ? "#ff9a3c" : "#c7d2e0");
        let nm = p.name; if (nm.length > 16) nm = nm.slice(0, 15) + "…";
        const flag = p.attack ? " ⚠" : (p.trade ? " ⇄" : "");
        g.fillText((p.selected ? "◆ " : "· ") + nm + "  " + p.n + "/" + p.max + flag, r.x + 12, y);
        y += 12;
      }
      if (m.queue.length) {
        y += 4;
        g.fillStyle = "#ffd27a"; g.font = "bold 8px monospace";
        g.fillText("REINFORCE QUEUE", r.x + 12, y); y += 11;
        g.fillStyle = "#c7d2e0"; g.font = "8px monospace";
        for (const q of m.queue.slice(0, 4)) { g.fillText("· " + q.name, r.x + 12, y); y += 11; }
        if (m.queue.length > 4) { g.fillStyle = "#5a6a82"; g.fillText("+" + (m.queue.length - 4) + " more", r.x + 12, y); y += 11; }
      }
      if (m.transit.length) {
        y += 2;
        g.fillStyle = "#57e6ff"; g.font = "bold 8px monospace";
        g.fillText("IN TRANSIT", r.x + 12, y); y += 11;
        g.fillStyle = "#c7d2e0"; g.font = "8px monospace";
        for (const t of m.transit.slice(0, 4)) { g.fillText("· " + t.name, r.x + 12, y); y += 11; }
      }
      if (!m.queue.length && !m.transit.length) {
        y += 4;
        g.fillStyle = "#5a6a82"; g.font = "8px monospace";
        g.fillText("No reinforce queue. Dock a held", r.x + 12, y); y += 11;
        g.fillText("outpost to send drones down the net.", r.x + 12, y);
      }
    }
  },
  drawEmpireTrafficMap(g) {
    if (HEADLESS) return;
    const s = this.state;
    const focus = this._empireFocusIds();
    const drawD = (x, y, col, r) => {
      const p = this.mapPoint(x, y);
      g.fillStyle = col;
      g.beginPath(); g.arc(p.x, p.y, r || 2.2, 0, TAU); g.fill();
    };
    for (const o of (s.outposts || [])) {
      if (o.owner !== "player") continue;
      if (focus && !focus.has(o.id)) continue;
      for (const d of (o.stationedDrones || [])) {
        if (d.state !== "trade" && !(d.route && d.state !== "stationed")) continue;
        if (typeof d.x !== "number") continue;
        drawD(d.x, d.y, d.route && d.route.leg === "recall" ? "#ff9a3c" : "#22cccc", 2.4);
      }
    }
    if (!this.allPlayerNetworkRoots) return;
    for (const root of this.allPlayerNetworkRoots()) {
      if (focus && !focus.has(root.id)) continue;
      const st = this.networkReinforceState && this.networkReinforceState(root, "player");
      if (!st) continue;
      for (const t of st.transit) {
        const d = t.drone; if (!d || typeof d.x !== "number") continue;
        drawD(d.x, d.y, "#57e6ff", 2.6);
      }
    }
  },

  galaxyMapSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      this.init();
      const s = this.state, stations = ForgeWorld.getStations();
      check(stations.length === STATION_TABLE.length, "expected " + STATION_TABLE.length + " stations");
      const byFac = { vex: [], krag: [], nox: [] };
      for (const st of stations) {
        check(!!st.faction && !!byFac[st.faction], "station " + st.name + " missing cluster faction");
        if (st.faction && byFac[st.faction]) byFac[st.faction].push(st);
      }
      check(byFac.vex.length === 3 && byFac.krag.length === 4 && byFac.nox.length === 3,
        "constellation counts " + byFac.vex.length + "/" + byFac.krag.length + "/" + byFac.nox.length);

      const meanPair = (arr) => {
        if (arr.length < 2) return 0;
        let ssum = 0, n = 0;
        for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
          ssum += Math.hypot(arr[i].pos.x - arr[j].pos.x, arr[i].pos.y - arr[j].pos.y); n++;
        }
        return ssum / n;
      };
      const intra = (meanPair(byFac.vex) + meanPair(byFac.krag) + meanPair(byFac.nox)) / 3;
      let cross = 0, cn = 0;
      for (const a of ["vex", "krag", "nox"]) for (const b of ["vex", "krag", "nox"]) {
        if (a >= b) continue;
        for (const A of byFac[a]) for (const B of byFac[b]) {
          cross += Math.hypot(A.pos.x - B.pos.x, A.pos.y - B.pos.y); cn++;
        }
      }
      cross /= Math.max(1, cn);
      check(intra < cross * 0.85, "faction hubs should cluster (intra " + intra.toFixed(0) + " vs cross " + cross.toFixed(0) + ")");

      this._exploreTilesAround(-12000, -8000);
      check(this.isTileExplored(-12000, -8000), "fog keys must work in negative space");

      const pirateN = (s.regions || []).filter(c => c.faction === "pirate").length;
      check(pirateN > 80, "map needs pirate voids, got " + pirateN);
      for (const r of REGIONS) {
        check(r.sectorIds && r.sectorIds.length > 8, r.id + " blob too thin: " + (r.sectorIds && r.sectorIds.length));
        check(r.neighbors && r.neighbors.length > 0, r.id + " isolated");
      }

      this.openGalaxyMap();
      check(!!s.galaxyMapOpen && (s.mapZoom || 1) === 1, "map opens at full-system zoom");
      const kragC = this._mapFactionCentroid("krag");
      check(!!kragC, "known Krag constellation centroid");
      const home = ForgeWorld.getStations()[0].pos;
      const hi = this.waypointSpaceInfo(home.x, home.y);
      check(hi.sec <= 2, "home waypoint SEC should be soft, got " + hi.sec);
      check(hi.space.indexOf("SPACE") >= 0 || hi.fac === "krag" || hi.fac === "player", "home waypoint space label");
      this.closeGalaxyMap();

      // Uncharted tap must not open a far territory panel.
      this.mapZoomReset();
      const far = REGIONS.find(r => r.faction === "vex");
      const fcell = far && this.regionGet((far.sectorIds || [])[0]);
      if (fcell && !this.isTileExplored(fcell.cx, fcell.cy) && !this._mapTerritoryKnown(far)) {
        const p = this.mapPoint(fcell.cx, fcell.cy);
        s.mapTerritoryPanel = null;
        this.galaxyMapTerritoryClick(p.x, p.y);
        check(s.mapTerritoryPanel == null, "uncharted tap must not reveal a territory panel");
      }

      // Empire inspector: player outpost nets + reinforce queues (not station lanes).
      const seed = (s.outposts || []).find(o => (o.neighborIds || []).length);
      check(!!seed, "need an outpost with neighbors for empire net");
      seed.owner = "player"; seed.discovered = true;
      const nb = this.outpostById(seed.neighborIds[0]);
      if (nb) { nb.owner = "player"; nb.discovered = true; }
      seed.stationedDrones = seed.stationedDrones || [];
      seed.stationedDrones.push({
        id: 9001, tier: 0, state: "stationed", role: "stationed",
        hp: 80, maxHp: 80, shield: 40, maxShield: 40, x: seed.x, y: seed.y,
      });
      const roots = this.allPlayerNetworkRoots();
      check(roots.length >= 1, "player network root after capture");
      const sum = this.empireNetworkSummary(roots[0]);
      check(sum && sum.n >= 1 && sum.berths >= 1, "empire summary counts posts/berths");
      const st = this.networkReinforceState(roots[0], "player");
      st.queue.push({ id: 9002, tier: 1, role: "reinforce", state: "queued" });
      st.transit.push({
        drone: { id: 9003, tier: 0, x: seed.x, y: seed.y },
        path: [seed.id, nb ? nb.id : seed.id], hop: 0,
        destId: nb ? nb.id : seed.id, originId: seed.id,
      });
      this.openGalaxyMap();
      const lay = this._mapLegendLayout();
      check(!!lay.empireBtn && lay.counts.player >= 1, "EMPIRE button shows when the player holds posts");
      check(this.galaxyMapEmpireClick(lay.empireBtn.x + 4, lay.empireBtn.y + 4), "EMPIRE button click");
      check(!!s.mapEmpireOpen && s.mapEmpireNetId != null, "empire panel opens on YOURS/EMPIRE");
      const model = this.empireInspectorModel();
      check(model && model.nets.length >= 1 && model.queue.length >= 1 && model.transit.length >= 1,
        "inspector lists nets + queue + transit");
      check(model.totals.posts >= 1, "empire totals count player posts");
      const focus = this._empireFocusIds();
      check(focus && focus.has(seed.id), "selected net highlights member outposts");
      const pairs = this.tradeRoutePairs();
      if (nb && seed.stationedDrones.length) {
        check(pairs.some(p => (p.a.id === seed.id && p.b.id === nb.id) || (p.a.id === nb.id && p.b.id === seed.id)),
          "outpost trade lane exists on the selected net");
      }
      const op = this.mapPoint(seed.x, seed.y);
      s.mapEmpireOpen = false; s.mapEmpireNetId = null;
      check(this.galaxyMapEmpireClick(op.x, op.y), "tap player outpost opens empire");
      check(s.mapEmpireOpen && s.mapEmpireOutpostId === seed.id, "outpost tap selects that post");
      this.closeGalaxyMap();
      check(!s.mapEmpireOpen, "close map clears empire inspector");
    } catch (e) {
      fails.push("FAIL: galaxyMapSelfTest threw: " + (e && e.message));
    }
    this.init();
    return fails;
  },
});
