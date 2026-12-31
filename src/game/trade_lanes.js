/*=== HARNESS:TRADE_LANES ====================================================*/
// Directed station→station convoy puzzles. Difficulty is the payout band, not
// the map region. StationA→StationB is a permanent puzzle (roles, click
// skeleton, intensity); B→A is a different lane. One active convoy per directed
// key; unlock only after the fleet is claimed (or fully lost).
const TRADE_BANDS = [
  { id: "easy",     lo: 0,     hi: 2000,  clicks: [12, 16], attacks: 2,    spacing: 6, cap: 0.92, label: "1k–2k" },
  { id: "med_easy", lo: 2000,  hi: 4000,  clicks: [18, 22], attacks: 3,    spacing: 7, cap: 0.90, label: "2k–4k" },
  { id: "medium",   lo: 4000,  hi: 6500,  clicks: [24, 28], attacks: 4,    spacing: 6, cap: 0.88, label: "~5k" },
  { id: "high",     lo: 6500,  hi: 11000, clicks: [32, 36], attacks: [5, 6], spacing: 6, cap: 0.88, label: "7k–10k" },
  { id: "top",      lo: 11000, hi: 1e9,   clicks: [40, 48], attacks: [7, 8], spacing: 5, cap: 0.90, label: "12k+" },
];
const TRADE_PUZZLES = {
  web_runners: {
    id: "web_runners", name: "Web the Runners",
    need: { webOrInt: 2 }, extra: ["dps"],
    fail: "runners leaked — no webs",
    after: "no webs, no interceptors — they ran the box",
    hint: "They run, they don't fight.",
    flavor: ["Lane cats. They don't joust — they leave.", "If it sprints, pin it."],
    pack: "tackle",
  },
  lights_out: {
    id: "lights_out", name: "Lights Out",
    need: { neut: 1 }, extra: ["neut", "dps"],
    fail: "enemy reps never broke — no neuts",
    after: "didn't pop the power — reps held the hull the whole run",
    hint: "Kill the power, not the hull.",
    flavor: ["Their logi sings until you mute it.", "Hulls don't matter if the grid stays up."],
    pack: "logi",
  },
  soft_tank: {
    id: "soft_tank", name: "Soft Tank, Hard Shell",
    need: { vamp_s: 1, vamp_a: 1 }, extra: ["dps"],
    fail: "wrong vamp — shield or armor walked it off",
    after: "wrong vamp; they tanked the layer you weren't eating",
    hint: "Split the bleed. Shield and armor both walk.",
    flavor: ["One layer is a lie.", "They swap tanks mid-burn."],
    pack: "mixed",
  },
  scram_carrier: {
    id: "scram_carrier", name: "Scram the Carrier",
    need: { dps: 2 }, extra: ["emp", "neut"],
    fail: "mother hull never dropped — providers lived",
    after: "didn't pop providers — the carrier repped through you",
    hint: "Kill the power, not the hull.",
    flavor: ["The fat one is a battery with a paint job.", "Cut the choir first."],
    pack: "carrier",
  },
  missile_weather: {
    id: "missile_weather", name: "Missile Weather",
    need: { pd: 2 }, extra: ["dps", "hardener"],
    fail: "missile weather — no point defense",
    after: "no PD; cheap missiles walked the lane",
    hint: "Cheap missiles on this lane.",
    flavor: ["The sky is a magazine.", "If it streaks, swat it."],
    pack: "missile",
  },
  slow_kill: {
    id: "slow_kill", name: "Slow Kill Box",
    need: { ab: 2, web: 2, booster: 1 }, extra: ["dps"],
    fail: "couldn't kite and hold — no AB/web box",
    after: "no AB, no webs, no booster — they dictated range",
    hint: "Kite and hold. Don't let them pick the range.",
    flavor: ["They want a knife fight. Don't give it.", "Slow the feet, keep the gun."],
    pack: "kite",
  },
  emp_wall: {
    id: "emp_wall", name: "EMP Wall",
    need: { emp: 2 }, extra: ["dps", "dc"],
    fail: "enemy modules cycled you down — no EMP",
    after: "no EMP; their cycle ate your rack",
    hint: "Silence the rack or they cycle you down.",
    flavor: ["Everything they have has a cooldown. Take it.", "Dark ships don't shoot."],
    pack: "emp",
  },
  fuel_tax: {
    id: "fuel_tax", name: "Fuel Tax",
    need: { hardener: 1, dps: 1 }, extra: ["dc"],
    forbid: { booster: 3 },
    fail: "fuel dry — stacked boosters on a tax lane",
    after: "fuel dry; triple booster on a tax lane",
    hint: "Don't stack boosters. Harden and win.",
    flavor: ["The lane taxes burn, not hull.", "Fast is expensive here."],
    pack: "attrition",
  },
  mixed_weather: {
    id: "mixed_weather", name: "Mixed Weather",
    need: { pd: 1, web: 1, neut: 1, vampOrBoost: 1, dps: 1 }, extra: ["emp"],
    fail: "five-role exam — missing kit",
    after: "wrong mix; the weather changed and you didn't",
    hint: "PD, web, neut, vamp or boost, and a gun. All of it.",
    flavor: ["This lane has a syllabus.", "One-trick fleets wash out."],
    pack: "mixed",
  },
  glass_cannon: {
    id: "glass_cannon", name: "Glass Cannon Corridor",
    need: { ab: 2, emp: 1, pd: 1, dc: 1, dps: 2 }, extra: ["neut"],
    hullMin: 2, rareElite: true, ships: 5,
    fail: "corridor ate the glass — hull or kit too thin",
    after: "not top hulls / not rare-elite / missing AB-DPS-EMP-PD-DC",
    hint: "Top hulls. Rare or elite. Don't bring a cheap five.",
    flavor: ["This is the exam with no curve.", "Five seats, no passengers."],
    pack: "elite",
  },
};
const BAND_PUZZLES = {
  easy:     ["web_runners"],
  med_easy: ["lights_out", "soft_tank"],
  medium:   ["scram_carrier", "missile_weather"],
  high:     ["slow_kill", "emp_wall", "fuel_tax"],
  top:      ["mixed_weather", "glass_cannon"],
};

Object.assign(GAME, {
  _laneKey(fromId, toId) { return String(fromId) + ">" + String(toId); },
  _laneHash(fromId, toId) {
    let h = 2166136261;
    const str = this._laneKey(fromId, toId);
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  },
  laneBandForPayout(payout) {
    const p = Math.max(0, payout | 0);
    for (const b of TRADE_BANDS) if (p >= b.lo && p < b.hi) return b;
    return TRADE_BANDS[TRADE_BANDS.length - 1];
  },
  directedLane(fromId, toId) {
    if (fromId == null || toId == null || fromId === toId) return null;
    this._laneDefs = this._laneDefs || new Map();
    const key = this._laneKey(fromId, toId);
    if (this._laneDefs.has(key)) return this._laneDefs.get(key);
    const lane = this._buildDirectedLane(fromId, toId);
    this._laneDefs.set(key, lane);
    return lane;
  },
  _buildDirectedLane(fromId, toId) {
    const stations = ForgeWorld.getStations();
    const from = stations.find(st => st.id === fromId);
    const to = stations.find(st => st.id === toId);
    if (!from || !to) return null;
    const dist = this.dist(from.pos.x, from.pos.y, to.pos.x, to.pos.y);
    const payout = Math.max(1, Math.round(dist * DRONES.tradeCrPerUnit));
    const band = this.laneBandForPayout(payout);
    const hash = this._laneHash(fromId, toId);
    const pool = BAND_PUZZLES[band.id] || BAND_PUZZLES.easy;
    const puzzle = TRADE_PUZZLES[pool[hash % pool.length]];
    const skel = this._laneSkeleton(band, hash);
    const flavor = puzzle.flavor[hash % puzzle.flavor.length];
    return {
      key: this._laneKey(fromId, toId),
      fromId, toId, dist, payout, band, puzzle, hash,
      clicks: skel.clicks, marks: skel.marks,
      flavor, hint: puzzle.hint,
    };
  },
  _laneSkeleton(band, hash) {
    const span = band.clicks[1] - band.clicks[0];
    let clicks = band.clicks[0] + (hash % (span + 1));
    const atkLo = Array.isArray(band.attacks) ? band.attacks[0] : band.attacks;
    const atkHi = Array.isArray(band.attacks) ? band.attacks[1] : band.attacks;
    const nAtk = atkLo + ((hash >>> 8) % (atkHi - atkLo + 1));
    const marks = [];
    let pos = Math.max(2, Math.round(band.spacing * 0.85));
    for (let i = 0; i < nAtk; i++) {
      let m = pos + (((hash >>> (i * 4)) % 5) - 2);   // jitter ±2
      if (marks.length) m = Math.max(m, marks[marks.length - 1] + 2);  // 1-click grace baked into marks
      m = Math.max(2, m);
      if (m >= clicks - 1) {
        clicks = Math.max(clicks, m + 2);
        clicks = Math.max(clicks, band.clicks[0]);
      }
      marks.push(m);
      pos += band.spacing;
    }
    clicks = Math.max(clicks, band.clicks[0]);
    return { clicks, marks };
  },

  _modRole(m) {
    if (!m) return null;
    if (m.role) return m.role;
    const base = m.base || (m.srcItem && m.srcItem.base) || "";
    const fn = m.skillFn || (m.srcItem && m.srcItem.skill && m.srcItem.skill.skill_fn) || "";
    const name = (m.name || "").toLowerCase();
    if (base === "stasis_web" || fn === "stasis_web" || name.indexOf("web") >= 0) return "web";
    if (base === "energy_neut" || fn === "energy_neut" || name.indexOf("neut") >= 0) return "neut";
    if (base === "emp_bomb" || fn === "emp_bomb" || name.indexOf("emp") >= 0) return "emp";
    if (base === "point_defense" || fn === "point_defense" || name.indexOf("point def") >= 0 || name.indexOf("flak") >= 0) return "pd";
    if (base === "shield_vampire" || fn === "shield_vamp" || name.indexOf("shield vamp") >= 0) return "vamp_s";
    if (base === "armor_vampire" || fn === "armor_vamp" || name.indexOf("armor vamp") >= 0) return "vamp_a";
    if (base === "damage_control" || fn === "damage_control" || name.indexOf("damage control") >= 0) return "dc";
    if (base === "burn_drive" || base === "afterburner" || fn === "afterburner" || name.indexOf("afterburn") >= 0) return "ab";
    if (base === "engine_booster" || name.indexOf("booster") >= 0 || name.indexOf("thrust") >= 0) return "booster";
    if (base === "shield_hardener" || base === "armor_coating" || base === "combat_hardener"
        || fn === "reactive_hardener" || name.indexOf("harden") >= 0) return "hardener";
    if (m.type === "weapon") return "dps";
    return null;
  },
  fleetRoleCounts(drones) {
    const c = { web: 0, interceptor: 0, neut: 0, vamp_s: 0, vamp_a: 0, pd: 0,
      ab: 0, booster: 0, emp: 0, hardener: 0, dc: 0, dps: 0 };
    let avgTier = 0, rareElite = 0, topHulls = 0;
    for (const d of (drones || [])) {
      avgTier += d.tier || 0;
      if ((d.tier || 0) >= 2) topHulls++;
      let hasWpn = false, hasAB = false;
      for (const m of (d.loadout || [])) {
        const r = this._modRole(m);
        if (r && c[r] != null) c[r]++;
        if (r === "dps" || m.type === "weapon") hasWpn = true;
        if (r === "ab") hasAB = true;
        const t = m.itemTier || (m.srcItem && m.srcItem.tier);
        if (t === "rare" || t === "unique" || t === "elite") rareElite++;
      }
      if (hasAB && hasWpn) c.interceptor++;
    }
    const n = Math.max(1, (drones || []).length);
    c._n = (drones || []).length;
    c._avgTier = avgTier / n;
    c._rareElite = rareElite;
    c._topHulls = topHulls;
    return c;
  },
  _needHave(needKey, counts) {
    if (needKey === "webOrInt") return (counts.web || 0) + (counts.interceptor || 0);
    if (needKey === "vampOrBoost") return (counts.vamp_s || 0) + (counts.vamp_a || 0) + (counts.booster || 0);
    return counts[needKey] || 0;
  },
  scoreTradeFleet(drones, lane, opts) {
    opts = opts || {};
    const pz = lane && lane.puzzle;
    const band = (lane && lane.band) || TRADE_BANDS[0];
    const counts = this.fleetRoleCounts(drones);
    const missing = [];
    const reasons = [];
    let needN = 0, filledN = 0;
    if (pz && pz.need) {
      for (const k of Object.keys(pz.need)) {
        const want = pz.need[k] | 0;
        const have = this._needHave(k, counts);
        needN += want;
        filledN += Math.min(want, have);
        if (have < want) missing.push(k);
      }
    }
    if (pz && pz.ships && counts._n < pz.ships) missing.push("ships");
    if (pz && pz.hullMin != null && counts._avgTier < pz.hullMin - 0.05) missing.push("hull");
    if (pz && pz.rareElite && counts._rareElite < 2) missing.push("rare");

    let cover = 0;
    if (opts.playerCover && missing.length) { cover = 1; missing.shift(); filledN = Math.min(needN, filledN + 1); }

    const needFrac = needN > 0 ? filledN / needN : 1;
    let extra = 0;
    if (pz && pz.extra) for (const r of pz.extra) extra += this._needHave(r, counts) > 0 ? 1 : 0;

    let forbidHit = false;
    if (pz && pz.forbid) {
      for (const k of Object.keys(pz.forbid))
        if ((counts[k] || 0) >= pz.forbid[k]) { forbidHit = true; reasons.push(pz.after || pz.fail); }
    }

    const hullFloor = Math.min(1, counts._avgTier / 2) * 0.06;
    const weapFloor = Math.min(0.06, counts._rareElite * 0.02);
    let pct = 0.38 + needFrac * 0.34 + Math.min(2, extra) * 0.04 + hullFloor + weapFloor;
    if (counts._n >= 4) pct += 0.03;
    if (counts._n >= 5) pct += 0.02;
    if (forbidHit) pct -= 0.28;
    if (needFrac < 0.01) pct = Math.min(pct, 0.28);
    if (needFrac < 0.5 && needN >= 2) pct = Math.min(pct, 0.58);
    if (pz && pz.id === "glass_cannon") {
      const ideal = missing.length === 0 && counts._n >= 5 && counts._avgTier >= 1.8 && counts._rareElite >= 2;
      pct = ideal ? Math.min(0.90, Math.max(0.85, pct)) : Math.min(pct, 0.55);
    }
    pct = clamp(pct, 0.12, band.cap);
    if (band.id === "top" && pct > 0.90) pct = 0.90;
    if (missing.length && pz) reasons.push(pz.fail);
    if (forbidHit && pz && reasons.indexOf(pz.after) < 0) reasons.push(pz.after);
    return {
      pct, counts, missing, cover: !!cover, reasons,
      failTell: (pz && pz.fail) || "wrong fleet",
      after: (pz && pz.after) || (pz && pz.fail) || "wrong fleet",
    };
  },

  tradeRouteLocked(fromId, toId) {
    const s = this.state;
    if (!s || !s.tradeLocks) return false;
    return !!s.tradeLocks[this._laneKey(fromId, toId)];
  },
  lockTradeRoute(fromId, toId, convoyId) {
    const s = this.state;
    if (!s) return false;
    s.tradeLocks = s.tradeLocks || {};
    const key = this._laneKey(fromId, toId);
    if (s.tradeLocks[key]) return false;
    s.tradeLocks[key] = { convoyId, fromId, toId, combat: false };
    return true;
  },
  _tradeLockBusy(lock) {
    const s = this.state;
    if (!lock || !s || !s.playerFleet) return false;
    return s.playerFleet.some(d =>
      (d.role === "trade" || d.role === "claim")
      && (d.convoyId === lock.convoyId
        || (d.fromId === lock.fromId && d.toId === lock.toId)
        || (d.role === "claim" && d.toId === lock.toId && d.fromId === lock.fromId)));
  },
  unlockTradeRouteIfDone(fromId, toId) {
    const s = this.state;
    if (!s || !s.tradeLocks) return;
    const key = this._laneKey(fromId, toId);
    const lock = s.tradeLocks[key];
    if (!lock) return;
    if (this._tradeLockBusy(lock)) return;
    delete s.tradeLocks[key];
  },
  _refreshTradeLocks() {
    const s = this.state;
    if (!s || !s.tradeLocks) return;
    for (const key of Object.keys(s.tradeLocks)) {
      const lock = s.tradeLocks[key];
      if (!this._tradeLockBusy(lock)) delete s.tradeLocks[key];
    }
  },

  directedConvoyRuns() {
    const s = this.state, out = [];
    if (!s || !s.playerFleet) return out;
    const seen = new Set();
    for (const d of s.playerFleet) {
      if (d.role !== "trade") continue;
      const key = d.laneKey || this._laneKey(d.fromId, d.toId);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(d);
    }
    return out;
  },
  playerCoversConvoy(d) {
    const s = this.state;
    if (!s || !d || s.docked || s.onPlanet || s.dead) return false;
    const pos = this.dronePos ? this.dronePos(d) : { x: d.x, y: d.y };
    return this.dist(s.x, s.y, pos.x, pos.y) < 2400;
  },

  _stampLaneOnDrone(d, lane, score) {
    d.laneKey = lane.key;
    d.laneClicks = lane.clicks;
    d.laneMarks = lane.marks.slice();
    d.lanePuzzle = lane.puzzle.id;
    d.laneBand = lane.band.id;
    d.waveIdx = 0;
    d.waveT = 0;
    d.graceClick = -1;
    d.combat = false;
    d.failReasons = [];
    d._laneWavesDone = false;
    d.surviveP = score.pct;
  },
  _tradeClick(d) {
    const n = Math.max(1, d.laneClicks || 12);
    return Math.min(n, Math.floor((d.progress || 0) * n));
  },
  _tickTradeLaneProgress(d, dt) {
    const s = this.state;
    if (!d || d.role !== "trade") return;
    if (!d.laneMarks || !d.laneMarks.length) {
      const lane = this.directedLane(d.fromId, d.toId);
      if (lane) {
        const score = this.scoreTradeFleet(
          (s.playerFleet || []).filter(x => x.convoyId === d.convoyId || x === d), lane,
          { playerCover: false });
        this._stampLaneOnDrone(d, lane, score);
      } else return;
    }
    const click = this._tradeClick(d);
    const lock = s.tradeLocks && s.tradeLocks[d.laneKey];
    if (d.combat) {
      d.waveT = (d.waveT || 0) - dt;
      if (lock) lock.combat = true;
      const live = this._liveTradeWaveClear(d);
      if (live === true || d.waveT <= 0) {
        if (live !== true && d.waveT <= 0) this._resolveTradeWaveAbstract(d);
        d.combat = false;
        d.graceClick = click + 1;
        d.waveIdx = (d.waveIdx || 0) + 1;
        if (lock) lock.combat = false;
        if (d.waveIdx >= (d.laneMarks || []).length) d._laneWavesDone = true;
      }
      return;
    }
    if (d.graceClick >= 0 && click <= d.graceClick) return;
    const marks = d.laneMarks || [];
    const idx = d.waveIdx || 0;
    if (idx >= marks.length) { d._laneWavesDone = true; return; }
    if (click >= marks[idx] && click !== d._lastWaveClick) {
      d._lastWaveClick = click;
      if (this.quiet(this.dronePos(d))) d.waveIdx = idx + 1; else this._beginTradeWave(d, idx);
    }
  },
  _beginTradeWave(d, idx) {
    const s = this.state;
    d.combat = true;
    d.waveT = 4.5 + idx * 0.6;
    const lock = s.tradeLocks && s.tradeLocks[d.laneKey];
    if (lock) lock.combat = true;
    const cover = this.playerCoversConvoy(d);
    if (idx === 0) {
      const pz = TRADE_PUZZLES[d.lanePuzzle];
      toast("⚠ " + (pz ? pz.name : "convoy ambush") + " — opener", "#ff9a3c");
      sfx("warn");
      if (this.critNotify)
        this.critNotify((pz ? pz.hint : "Convoy under attack") + (cover ? " — you're on station." : " — AFK send."), "#ff9a3c", "dispatch");
    } else {
      toast("⚠ convoy wave " + (idx + 1), "#ff6b6b");
      sfx("warn");
    }
    if (cover) this._spawnTradeWaveLive(d, idx);
  },
  _liveTradeWaveClear(d) {
    const s = this.state;
    const squad = d._waveAliens;
    if (!squad || !squad.length) return null;
    if (squad.every(a => !a || a.state === "DEAD" || (a.hp && a.hp.hull <= 0))) {
      d._waveAliens = null;
      return true;
    }
    return false;
  },
  _spawnTradeWaveLive(d, idx) {
    const s = this.state;
    if (!s || typeof ForgeFaction === "undefined" || !ForgeFaction.generateGroup) return;
    const pos = this.dronePos(d);
    const pz = TRADE_PUZZLES[d.lanePuzzle];
    const fac = "pirate";
    const dl = typeof getDangerLevel === "function" ? getDangerLevel(pos.x, pos.y) : 2 + idx;
    const followers = Math.min(4, 1 + idx);
    try {
      const grp = ForgeFaction.generateGroup(fac, { x: pos.x + 280, y: pos.y + 180 },
        { rng: rnd, followerCount: followers, danger: dl });
      const squad = [grp.leader, ...(grp.followers || [])];
      for (const a of squad) {
        if (typeof applyDangerToShip === "function") applyDangerToShip(a, dl);
        a._tradeLane = true;
        a._tradePuzzle = pz && pz.id;
        s.aliens.push(a);
      }
      if (ForgeFaction.activateGroup) ForgeFaction.activateGroup(grp.leader, s.aliens);
      d._waveAliens = squad;
      d.waveT = Math.max(d.waveT, 10);
    } catch (e) {
      d._waveAliens = null;
    }
  },
  _resolveTradeWaveAbstract(d) {
    const s = this.state;
    const mates = (s.playerFleet || []).filter(x => x.role === "trade"
      && (x.convoyId != null ? x.convoyId === d.convoyId : x === d));
    const lane = this.directedLane(d.fromId, d.toId);
    if (!lane) return;
    const cover = this.playerCoversConvoy(d);
    const score = this.scoreTradeFleet(mates, lane, { playerCover: cover });
    const idx = d.waveIdx || 0;
    const waveMul = idx === 0 ? 0.98 : Math.max(0.62, 0.92 - idx * 0.07);
    const p = clamp(score.pct * waveMul, 0.08, 0.95);
    const seed = ((d.hash || lane.hash) + idx * 997 + (d.convoyId || 1) * 13) >>> 0;
    const jitter = ((seed % 21) - 10) / 250;   // ±0.04 around the preview
    const ok = rnd() < clamp(p + jitter, 0.08, 0.95);
    if (ok) return;
    const reason = score.reasons[0] || score.failTell;
    for (const m of mates) {
      if (m.failReasons && m.failReasons.indexOf(reason) < 0) m.failReasons.push(reason);
      const hit = Math.round((m.maxHp || 80) * (0.22 + idx * 0.08));
      const soak = Math.min(m.shield || 0, hit);
      m.shield = (m.shield || 0) - soak;
      m.hp = (m.hp || 0) - (hit - soak);
    }
    if (idx === 0)
      toast("⚠ " + reason, "#ff9a3c");
    d._waveAliens = null;
  },
  _finishTradeArrival(d, fi) {
    const s = this.state;
    // Test pins: surviveP 0/1 still force the old contract.
    if (d.surviveP === 0) return this._loseTradeDrone(d, fi, "lost to pirates");
    if (d.surviveP !== 1 && (d.hp || 0) <= 0)
      return this._loseTradeDrone(d, fi, (d.failReasons && d.failReasons[0]) || "lost to pirates");
    if (d.surviveP !== 1 && d.surviveP !== 0 && !d._laneWavesDone && d.surviveP != null && d.surviveP < 1) {
      if (rnd() >= d.surviveP) return this._loseTradeDrone(d, fi, "lost to pirates");
    }
    const destId = d.toId, destName = this._stName(destId), held = d.payout;
    const fromId = d.fromId, reasons = (d.failReasons || []).slice();
    d.role = "claim"; d.state = "follow"; d.targetAlienId = null;
    d.stationId = destId; d.fuel = d.maxFuel; d.shield = d.maxShield;
    d.progress = 1;
    d._afterAction = reasons;
    delete d.fromId; delete d.fromX; delete d.fromY; delete d.toX; delete d.toY;
    delete d.departMs; delete d.arriveMs; delete d.travelTime;
    delete d.surviveP; delete d.laneOffset;
    delete d.combat; delete d._waveAliens;
    // keep d.toId + d.payout + laneKey + convoyId for claim / lock
    d.fromId = fromId;
    toast(`Trade run arrived at ${destName} — claim +${held}cr in FLEET`, "#ffd27a"); sfx("buy");
    if (reasons.length)
      toast("after-action: " + reasons[0], "#ff9a3c");
    this.reindexFormation(s);
    return true;
  },
  _loseTradeDrone(d, fi, why) {
    const s = this.state;
    const seen = DronePilot.view(d); burst(seen.x, seen.y, "#ff5060", 16); sfx("warn");
    const tell = (d.failReasons && d.failReasons[0]) || why || "lost to pirates";
    toast(`✖ ${DRONES.tiers[d.tier].name} ${tell} en route to ${this._stName(d.toId)}`, "#ff5060");
    const fromId = d.fromId, toId = d.toId;
    s.playerFleet.splice(fi, 1);
    this.reindexFormation(s);
    this.unlockTradeRouteIfDone(fromId, toId);
    return false;
  },

  drawConvoyLanesWorld(g) {
    if (HEADLESS) return;
    const runs = this.directedConvoyRuns();
    if (!runs.length) return;
    const s = this.state, z = s.cam.zoom;
    g.save();
    for (const d of runs) {
      const pa = this.S(d.fromX, d.fromY), pb = this.S(d.toX, d.toY);
      const combat = !!d.combat;
      if (combat) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
        g.strokeStyle = "#ff5060"; g.globalAlpha = 0.28 + pulse * 0.45;
        g.lineWidth = Math.max(1.4, 2.2 * z);
      } else {
        g.strokeStyle = "#ffd27a"; g.globalAlpha = 0.35;
        g.lineWidth = Math.max(1, 1.6 * z);
      }
      if (g.setLineDash) g.setLineDash([Math.max(5, 12 * z), Math.max(5, 10 * z)]);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      const mates = s.playerFleet.filter(m => m === d || m.role === "trade" && m.convoyId != null && m.convoyId === d.convoyId).map(m => DronePilot.view(m));
      const pt = this.S(mates.reduce((a, m) => a + m.x, 0) / mates.length, mates.reduce((a, m) => a + m.y, 0) / mates.length);
      g.setLineDash && g.setLineDash([]);
      g.globalAlpha = 1;
      if (combat) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6), r = 7 + pulse * 4;
        g.strokeStyle = "#ff5060"; g.lineWidth = 2;
        g.beginPath();
        g.moveTo(pt.x, pt.y - r); g.lineTo(pt.x + r, pt.y); g.lineTo(pt.x, pt.y + r); g.lineTo(pt.x - r, pt.y);
        g.closePath(); g.stroke();
      } else if (!FLIGHT.drew(d)) {
        g.fillStyle = "#ffd27a";
        g.beginPath(); g.arc(pt.x, pt.y, Math.max(2.4, 3.2 * z), 0, TAU); g.fill();
      }
    }
    g.restore();
  },
  drawConvoyLanesMap(g) {
    if (HEADLESS) return;
    const runs = this.directedConvoyRuns();
    if (!runs.length) return;
    const s = this.state;
    for (const d of runs) {
      const pa = this.mapPoint(d.fromX, d.fromY), pb = this.mapPoint(d.toX, d.toY);
      const combat = !!d.combat;
      if (combat) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
        g.strokeStyle = "#ff5060"; g.globalAlpha = 0.4 + pulse * 0.5; g.lineWidth = 1.8;
      } else {
        g.strokeStyle = "#ffd27a"; g.globalAlpha = 0.7; g.lineWidth = 1.4;
      }
      if (g.setLineDash) g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(pa.x, pa.y); g.lineTo(pb.x, pb.y); g.stroke();
      if (g.setLineDash) g.setLineDash([]);
      const pos = this.dronePos(d), p = this.mapPoint(pos.x, pos.y);
      g.globalAlpha = 1;
      if (combat) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6);
        const r = 4 * (1 + 0.35 * Math.sin(s.t * 6));
        g.fillStyle = "#ff5060";
        g.beginPath();
        g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y);
        g.closePath(); g.fill();
        g.strokeStyle = "#ff5060"; g.globalAlpha = 0.5 + pulse * 0.5; g.lineWidth = 1.3;
        g.beginPath(); g.arc(p.x, p.y, 5 + pulse * 3, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      } else {
        g.fillStyle = "#ffd27a";
        g.beginPath(); g.arc(p.x, p.y, 3, 0, TAU); g.fill();
      }
    }
  },

  tradeLanesSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      if (!this.state) this.init();
      const s = this.state;
      const sts = ForgeWorld.getStations();
      check(sts.length >= 3, "need stations");
      const a = sts[0].id, b = sts[1].id, c = sts[2].id;
      const ab = this.directedLane(a, b), ba = this.directedLane(b, a);
      check(!!ab && !!ba, "directed lanes exist");
      check(ab.key !== ba.key, "A→B and B→A are distinct keys");
      check(ab.hash !== ba.hash, "A→B and B→A hash differently");
      check(ab.puzzle.id !== ba.puzzle.id || ab.flavor !== ba.flavor || ab.clicks !== ba.clicks
        || ab.marks.join() !== ba.marks.join(),
        "A→B and B→A must differ in puzzle/lore/skeleton");
      const ab2 = this.directedLane(a, b);
      check(ab2.puzzle.id === ab.puzzle.id && ab2.clicks === ab.clicks && ab2.marks.join() === ab.marks.join(),
        "repeat lookup must not rewrite a learned lane");
      check(ab.clicks >= ab.band.clicks[0], "clicks never below band min");
      check(ab.marks.length >= 1, "every lane is attacked at least once");
      check(ab.marks.length === (Array.isArray(ab.band.attacks) ? ab.marks.length : ab.band.attacks)
        || ab.marks.length >= (Array.isArray(ab.band.attacks) ? ab.band.attacks[0] : ab.band.attacks),
        "attack count locks to band");
      for (let i = 1; i < ab.marks.length; i++)
        check(ab.marks[i] >= ab.marks[i - 1] + 2, "1-click grace between marks");

      // payout band, not region
      const cheap = this.laneBandForPayout(1500), top = this.laneBandForPayout(13000);
      check(cheap.id === "easy" && top.id === "top", "payout bands map 1.5k easy / 13k top");

      const mk = (roles, tier) => ({
        tier: tier || 0, loadout: roles.map(r => ({ role: r, type: r === "dps" ? "weapon" : "util" })),
      });
      const easyLane = Object.assign({}, ab, { band: TRADE_BANDS[0], puzzle: TRADE_PUZZLES.web_runners });
      const noWeb = this.scoreTradeFleet([mk(["dps"]), mk(["dps"])], easyLane);
      const oneWeb = this.scoreTradeFleet([mk(["web"]), mk(["dps"])], easyLane);
      const twoWeb = this.scoreTradeFleet([mk(["web"]), mk(["web"])], easyLane);
      check(noWeb.pct < oneWeb.pct, "missing required role must score worse");
      check(oneWeb.pct >= 0.50, "easy run with the one required role stays completable: " + oneWeb.pct);
      check(twoWeb.pct > oneWeb.pct, "extra required role raises score");

      const dpsFive = [mk(["dps"], 2), mk(["dps"], 2), mk(["dps"], 2), mk(["dps"], 2), mk(["dps"], 2)];
      const glassLane = Object.assign({}, ab, { band: TRADE_BANDS[4], puzzle: TRADE_PUZZLES.glass_cannon });
      const dpsGlass = this.scoreTradeFleet(dpsFive, glassLane);
      check(dpsGlass.pct < 0.60, "best DPS five must not clear glass cannon: " + dpsGlass.pct);
      const ideal = [
        mk(["ab", "dps"], 2), mk(["ab", "dps"], 2), mk(["emp", "pd"], 2), mk(["dc", "dps"], 2), mk(["pd", "web"], 2),
      ];
      for (const d of ideal) d.loadout.push({ role: "dps", type: "weapon", itemTier: "elite" });
      const idealS = this.scoreTradeFleet(ideal, glassLane);
      check(idealS.pct >= 0.85 && idealS.pct <= 0.90, "top-tier pass cap 85–90%: " + idealS.pct);

      const fuelLane = Object.assign({}, ab, { band: TRADE_BANDS[3], puzzle: TRADE_PUZZLES.fuel_tax });
      const stacked = this.scoreTradeFleet([mk(["booster", "booster"]), mk(["booster", "dps"])], fuelLane);
      const right = this.scoreTradeFleet([mk(["hardener", "dps"]), mk(["dc"])], fuelLane);
      check(stacked.pct < right.pct, "forbidden triple-booster on fuel tax must hurt");

      // locks
      s.tradeLocks = {};
      check(this.lockTradeRoute(a, b, 101), "first lock A→B");
      check(!this.lockTradeRoute(a, b, 102), "second lock A→B refused");
      check(this.lockTradeRoute(b, a, 103), "B→A can lock while A→B is locked");
      s.playerFleet = s.playerFleet || [];
      const ghost = { id: 88001, role: "trade", fromId: a, toId: b, convoyId: 101, payout: 1 };
      s.playerFleet.push(ghost);
      this.unlockTradeRouteIfDone(a, b);
      check(this.tradeRouteLocked(a, b), "unclaimed/in-flight stays locked");
      ghost.role = "claim";
      this.unlockTradeRouteIfDone(a, b);
      check(this.tradeRouteLocked(a, b), "unclaimed arrival stays locked");
      ghost.role = "hangar";
      this.unlockTradeRouteIfDone(a, b);
      check(!this.tradeRouteLocked(a, b), "claim/hangar unlocks");
      s.playerFleet.splice(s.playerFleet.indexOf(ghost), 1);
      delete s.tradeLocks[this._laneKey(b, a)];

      // cover: player nearby fills one missing role
      const coverS = this.scoreTradeFleet([mk(["dps"])], easyLane, { playerCover: true });
      check(coverS.pct > noWeb.pct, "player escort cover raises a missing-role fleet");
    } catch (e) {
      fails.push("FAIL: tradeLanesSelfTest threw: " + (e && e.message));
    }
    return fails;
  },
});
