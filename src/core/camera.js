/*=== HARNESS:CAMERA =========================================================*/
// Camera: zoom / pan / world↔screen with ~30° pitch (world-y foreshortened, so
// orbits & rings render as ellipses and the field reads as a tilted plane).
Object.assign(GAME, {
  // world → screen
  S(wx, wy) {
    const c = this.state.cam;
    return { x: (wx - c.x) * c.zoom + CONFIG.W / 2,
             y: (wy - c.y) * c.zoom * CONFIG.pitch + CONFIG.H / 2 };
  },
  // screen → world (inverse of S — pitched plane, used by tap-to-fly)
  worldFromScreen(sx, sy) {
    const c = this.state.cam, z = c.zoom || 1, P = CONFIG.pitch || 1;
    return {
      x: (sx - CONFIG.W / 2) / z + c.x,
      y: (sy - CONFIG.H / 2) / (z * P) + c.y,
    };
  },
  // FLAT world → screen (no pitch) — matches the Forge draw fns' projection
  // (world→screen = (w - cam) * zoom + off). Used for aliens / miners / combat
  // so their drawn sprite and their tap hit-box stay aligned.
  SF(wx, wy) {
    const c = this.state.cam;
    return { x: (wx - c.x) * c.zoom + CONFIG.W / 2, y: (wy - c.y) * c.zoom + CONFIG.H / 2 };
  },
  // camera object used by ForgeCombat / ForgeFaction / ForgeNPC draw fns.
  // world→screen there is (w - x)*zoom + off, plus the pitch on y via offY math.
  drawCamera() {
    const c = this.state.cam;
    return { x: c.x, y: c.y, zoom: c.zoom, offX: CONFIG.W / 2, offY: CONFIG.H / 2, pitch: CONFIG.pitch };
  },
  applyZoom(dir) {
    const c = this.state.cam;
    c.tz = clamp(c.tz * (dir > 0 ? CONFIG.zoomStep : 1 / CONFIG.zoomStep), CONFIG.zoomMin, CONFIG.zoomMax);
  },
  tickCamera(dt) {
    const s = this.state, c = s.cam;
    s.camKick = Math.max(0, (s.camKick || 0) - dt * 4.2);
    let tx = s.x, ty = s.y;
    if (s.camKick > 0.02) {
      const hx = Math.cos(s.heading || 0), hy = Math.sin(s.heading || 0);
      const mag = s.camKick * 26;
      tx -= hx * mag; ty -= hy * mag;
    }
    const eye = this.siteEye(); if (eye) tx += eye.x - s.x;   // a fight at a heavy body site: far enough out to see it
    c.x = lerp(c.x, tx, Math.min(1, 6 * dt));
    c.y = lerp(c.y, ty, Math.min(1, 6 * dt));
    c.zoom = lerp(c.zoom, eye ? c.tz * eye.zoom : c.tz, 1 - Math.pow(1 - CONFIG.zoomLerp, dt * 60));
  },
});
