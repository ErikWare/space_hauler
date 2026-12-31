/*=== HARNESS:TUTORIAL =======================================================*/
// First-run onboarding — six contextual coach marks (small fixed-position DOM
// tooltips anchored near the UI element they explain), shown one at a time on
// a brand-new game only. Never blocks play: the world keeps running under the
// tip, NEXT walks the sequence, SKIP dismisses the lot. Tip 1 auto-advances
// the moment the ship actually moves. Dismissal sets s.tutorialDone and saves;
// applySaveData treats any loaded save as "seen", so the tips never return.
// Texts take (state, keys): keys is true where a keyboard is in use (namesKeys).
const TUTORIAL_TIPS = [
  { tag: "MOVEMENT", anchor: "thrust",
    text: (s, keys) => (s.tapFly ? "Tap empty space and the ship flies there."
        : "Hold anywhere on the screen to thrust toward that point.")
      + (keys ? " WASD / arrow keys steer too." : "")
      + " The 🚀 button above switches to " + (s.tapFly ? "hold-to-steer" : "tap-to-fly")
      + "; the numbers beside it set your engine power (25% to 100%)." },
  { tag: "TRACTOR BEAM", anchor: "beam",
    text: (s, keys) => "Fly near ore rocks or salvage and tap them" + (keys ? " (or press SPACE)" : "") + " to tractor-tow them. Collected ore refines into bars at space stations — your main income." },
  { tag: "SPACE STATIONS", anchor: "minimap",
    text: () => "Dock at a space station (the large structures) to repair, buy modules, sell cargo, and upgrade your equipment. Stations appear on your minimap." },
  { tag: "COMBAT", anchor: "bars",
    text: (s, keys) => "Enemy ships patrol by faction. Tap a target to lock on — your weapon auto-fires while its skill button is toggled on (tap it" + (keys ? ", or keys 1–6" : "") + "). Your shield regenerates; armor and hull repair at stations." },
  { tag: "OUTPOSTS", anchor: "center",
    text: () => "Hundreds of outposts dot the solar system. Attack and capture them to build your empire. Each region is controlled by whoever owns the most outposts." },
  { tag: "DANGER ZONES", anchor: "sec",
    text: (s, keys) => "The SEC badge shows your current danger level (1–9). Deeper zones have tougher enemies but better loot. Tap the minimap" + (keys ? " (or press M)" : "") + " for the galaxy map: faction territory, and your next move." },
];

Object.assign(GAME, {
  // The opening of a story: the faction's Act 0 chain (game/visual_novel.js). Without
  // one, or on a save that already saw it, the scene_opening hero shot fades over the
  // whole screen for ~3s. Pure DOM + timers — decoupled from the sim, so the world
  // keeps running underneath and the headless selfTest never touches it.
  showOpeningScene() {
    if (HEADLESS || typeof document === "undefined") return;
    if (this._vnStartPrologue()) return;
    const el = document.getElementById("openingScene"); if (!el) return;
    const img = document.getElementById("openingSceneImg");
    if (img && !img.getAttribute("src")) img.src = ART_MANIFEST.scene_opening;
    el.classList.remove("fade"); el.classList.add("show");   // fade in (CSS opacity 0→1)
    setTimeout(() => el.classList.add("fade"), 2400);        // begin fade out
    setTimeout(() => el.classList.remove("show", "fade"), 3100);
  },

  // arm the coach marks on a brand-new game. Call AFTER loadGame — a restored
  // save carries tutorialDone=true, so a returning player never sees them.
  initTutorial(s) {
    s.tutorialActive = !s.tutorialDone;
    s.tutorialStep = 0;
  },

  // May a text name keys? Yes without a touch screen, or once a key has been pressed.
  namesKeys() {
    return !!input.keyed || typeof navigator === "undefined"
      || !(navigator.maxTouchPoints > 0 || "ontouchstart" in globalThis);
  },

  // ---- the planet hint: nothing in the quest ladder sends the player to a world,
  // so one tip does, on the first launch after the first job is turned in. Owed by
  // new games only (seen.planet_hint = "due", set before the run's first save).
  armPlanetHint() { this._vnSave().seen.planet_hint = "due"; },
  // The nearest world to the home dock that can be landed on (Mira for Krag).
  planetHintText() {
    const s = this.state, home = this.homeStationObj(), far = p => Math.hypot(p.x - home.pos.x, p.y - home.pos.y);
    const p = s.planets.filter(q => OVERWORLD.handles(q.name)).sort((a, b) => far(a) - far(b))[0];
    const dirs = ["right", "down and right", "down", "down and left", "left", "up and left", "up", "up and right"];
    const dir = dirs[(Math.round(Math.atan2(p.y - home.pos.y, p.x - home.pos.x) / (TAU / 8)) + 8) % 8];
    const next = far(p) < p.r * 4;
    return p.name + " has a farm to work and a town to visit. "
      + (next ? "Fly " + dir + " from " + home.name : "It is a long flight " + dir + " from " + home.name + ", a grey dot on the ◈ map. Get close")
      + ", then tap LAND ON " + p.name.toUpperCase() + (this.namesKeys() ? " or press L" : "") + ". No rush: your jobs will wait.";
  },

  // per-frame: tip 1 auto-advances once the ship actually moves; every other
  // tip waits for NEXT (reading pace is the player's).
  updateTutorial(s) {
    const seen = this._vnSave().seen;
    if (s.docked || s.onPlanet) s.planetHint = false;
    if (seen.planet_hint === "due") {
      if (s.onPlanet) seen.planet_hint = "told";   // found a world unaided
      else if (seen.onb_haul_rock && !s.docked && !s.dead && !this._vn) {
        seen.planet_hint = "told"; s.planetHint = true;
      }
    }
    if (!s.tutorialActive) return;
    if (s.tutorialStep === 0 && Math.hypot(s.vx, s.vy) > 2) this.advanceTutorial();
  },

  advanceTutorial() {
    const s = this.state;
    if (s.planetHint) { s.planetHint = false; return; }
    if (!s.tutorialActive) return;
    if (s.tutorialStep >= TUTORIAL_TIPS.length - 1) { this._finishTutorial(); return; }
    s.tutorialStep++;
  },
  skipTutorial() { this._finishTutorial(); },
  _finishTutorial() {
    const s = this.state;
    s.tutorialActive = false;
    s.tutorialDone = true;
    this.saveGame();   // dismissal is permanent — survives reloads (no-op headless)
  },

  // ---- DOM (fixed tooltip over the canvas; hidden while any overlay is up) ----
  _tutorialDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._tutEls) return this._tutEls;
    const panel = document.getElementById("tutPanel");
    if (!panel) return null;
    this._tutEls = { panel,
      arrow: document.getElementById("tutArrow"),
      tag: document.getElementById("tutTag"),
      text: document.getElementById("tutText"),
      next: document.getElementById("tutNext"),
      skip: document.getElementById("tutSkip") };
    return this._tutEls;
  },

  // called each draw frame (same idiom as the dock panels): show/hide from
  // game state, re-render only when the step or the viewport changes
  syncTutorialDOM() {
    const els = this._tutorialDOM(); if (!els) return;
    const s = this.state;
    // Every tip is about flying the ship (thrust, tractor beam, docking). On a
    // planet surface they are wrong instructions over a farming HUD — hold them
    // until the player launches back to space.
    const show = !!(s.tutorialActive || s.planetHint) && !s.onPlanet && !s.docked && !s.warpOverlay && !s.galaxyMapOpen && !s.victoryOpen && !s.asking && !s.dead;
    els.panel.classList.toggle("show", show);
    // re-render when the tip, the steering setting, the keyboard or the viewport changes
    const key = show && [s.planetHint, s.tutorialStep, s.tapFly, this.namesKeys(), innerWidth, innerHeight].join();
    if (key === this._tutRendered) return;
    this._tutRendered = key;
    if (show) this.renderTutorialDOM();
  },

  renderTutorialDOM() {
    const els = this._tutorialDOM(); if (!els) return;
    const s = this.state, hint = s.planetHint;
    const tip = hint ? { anchor: "minimap", text: () => this.planetHintText() } : TUTORIAL_TIPS[s.tutorialStep] || TUTORIAL_TIPS[0];
    els.tag.textContent = hint ? "TIP · SOLID GROUND" : "TIP " + (s.tutorialStep + 1) + "/" + TUTORIAL_TIPS.length + " · " + tip.tag;
    els.text.textContent = tip.text(s, this.namesKeys());
    els.skip.style.display = hint ? "none" : "";
    els.next.textContent = hint ? "GOT IT ✓" : s.tutorialStep >= TUTORIAL_TIPS.length - 1 ? "FINISH ✓" : "NEXT ▸";
    // position: logical HUD units → CSS px, the same mapping as boot's fit()
    // (short viewport axis = 390 logical units) and the corner HUD glyph scale
    // k = min(W/390, H/700) used by the minimap / SEC badge / top bars.
    const scale = Math.min(innerWidth, innerHeight) / 390;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const st = els.panel.style;
    st.left = st.right = st.top = st.bottom = "auto"; st.transform = "none";
    const px = (v) => Math.round(v) + "px";
    let arrow = "";
    switch (tip.anchor) {
      case "thrust":   // 🚀 + 25/50/75/100 strip, top left (gameButtons: y 72k, 20 tall)
        st.left = px(10 * scale); st.top = px((72 * k + 30) * scale);
        arrow = "up edge-left"; break;
      case "beam":     // tow targets float in the world — sit low, centered
        st.left = "50%"; st.transform = "translateX(-50%)"; st.bottom = px(64 * scale);
        arrow = "down edge-center"; break;
      case "minimap":  // minimap disc: R=44k at (W−58k, 118k) → just below it
        st.right = px(10 * scale); st.top = px(168 * k * scale);
        arrow = "up edge-right"; break;
      case "bars":     // shield/armor/hull/fuel strip spans the top (58k tall)
        st.left = px(10 * scale); st.top = px(64 * k * scale);
        arrow = "up edge-left"; break;
      case "sec":      // SEC badge + speaker stack under the minimap's right edge
        st.right = px(10 * scale); st.top = px(206 * k * scale);
        arrow = "up edge-right"; break;
      default:         // "center" — no specific UI target
        st.left = "50%"; st.top = "42%"; st.transform = "translate(-50%,-50%)";
    }
    els.arrow.className = arrow;
  },

  wireTutorialDOM() {
    const els = this._tutorialDOM(); if (!els) return;
    els.next.addEventListener("click", () => this.advanceTutorial());
    els.skip.addEventListener("click", () => this.skipTutorial());
  },
});
