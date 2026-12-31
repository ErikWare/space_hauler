/*=== HARNESS:STATION_MERC ===================================================*/
// Per-station mercenary campaign: 10 ranks × 10 stations = 100 finite jobs.
// Each station has a unique fixer. Ranks unlock in order at that station.
// Difficulty scales with (station territory danger + rank). Late ranks demand
// carrier escort caps and pay elite loot — the tank-boat + drone fantasy.
//
// Complements the global MERC_QUEST_POOL (50 free-roam jobs). Board mix:
//   1 next station-rank job (if available)
//   up to 2 global merc offers
//
// Spec id form: st{stationId}_r{rank}  e.g. st0_r7

// by station id
const STATION_FIXERS = STATION_TABLE.map(row => RESIDENT_TABLE.find(r => r.role === "fixer" && r.station === row.id));

// Rank ladder: action escalates; late ranks require carrier decks + pay loot.
// minEscortCap gates accept (escortCap from hull.escortSlots).
// boostMin/Max inflate quest-layer defenders on approach.
// minEscort matches rebalanced hull wing sizes:
//   R5–6 ≥2 (Atlas+ / Warbarge / Saber / Veil+)
//   R7–8 ≥3 (Warbarge / Saber / Veil+)
//   R9   ≥4 (Aegis / Dread / Executor / Umbra+)
//   R10  ≥6 (Eclipse only — crown)
const STATION_RANK_LADDER = [
  { rank: 1,  action: "scan",     fallback: "collect",  boost: [1, 1], minEscort: 0, loot: null,
    tag: "SWEEP",   ask: "Fly the approach, hold a clean scan, and report back." },
  { rank: 2,  action: "collect",  fallback: "scan",     boost: [1, 1], minEscort: 0, loot: null,
    tag: "CACHE",   ask: "A package went adrift in our wedge. Recover it before freelancers do." },
  { rank: 3,  action: "salvage",  fallback: "collect",  boost: [1, 2], minEscort: 0, loot: null,
    tag: "SALVAGE", ask: "There's recoverable cargo on a wreck under our watch. Pull it home." },
  { rank: 4,  action: "escort",   fallback: "scan",     boost: [1, 2], minEscort: 1, loot: null,
    tag: "COVER",   ask: "Hold cover on a working site until the run finishes. Expect company." },
  { rank: 5,  action: "blackbox", fallback: "salvage",  boost: [2, 2], minEscort: 2, loot: "rare",
    tag: "RECORDER", ask: "Pull the flight recorder. Clear scavengers first. Do not open it. [wing ≥ 2]" },
  { rank: 6,  action: "rescue",   fallback: "scan",     boost: [2, 3], minEscort: 2, loot: "rare",
    tag: "EXTRACT", ask: "Live beacon. Clear hostiles, hold for extract. [wing ≥ 2]" },
  { rank: 7,  action: "bounty",   fallback: "assault",  boost: [2, 3], minEscort: 3, loot: "unique",
    tag: "HUNT",    ask: "Garrison commander bounty. Bring a real wing. [wing ≥ 3]" },
  { rank: 8,  action: "assault",  fallback: "sabotage", boost: [3, 4], minEscort: 3, loot: "unique",
    tag: "BREACH",  ask: "Hard target. Clear defenders, hold the platform. [wing ≥ 3]" },
  { rank: 9,  action: "assault",  fallback: "bounty",   boost: [4, 5], minEscort: 4, loot: "elite",
    tag: "SIEGE",   ask: "Fortified siege. Aegis / Dread / Executor / Umbra class. [wing ≥ 4]" },
  { rank: 10, action: "assault",  fallback: "assault",  boost: [5, 6], minEscort: 6, loot: "elite",
    tag: "CROWN",   ask: "Station crown. Only a full six-drone deck clears this. [wing ≥ 6 · Eclipse]" },
];

// Build the 100-spec pool once at load.
const STATION_MERC_POOL = [];
(function buildStationMercPool() {
  for (const { id: sid } of STATION_TABLE) {
    const fixer = STATION_FIXERS[sid];
    if (!fixer) continue;
    for (const step of STATION_RANK_LADDER) {
      const id = "st" + sid + "_r" + step.rank;
      STATION_MERC_POOL.push({
        id, stationId: sid, rank: step.rank,
        action: step.action, fallback: step.fallback,
        minEscortCap: step.minEscort,
        boostMin: step.boost[0], boostMax: step.boost[1],
        lootTier: step.loot,
        tag: step.tag, ask: step.ask,
        siteType: step.rank <= 3 ? "debris_field"
          : step.rank <= 5 ? "shipwreck"
          : step.rank <= 6 ? "shipwreck"
          : "outpost",
        title: "STATION " + sid + " · R" + step.rank + ": " + step.tag,
        // title refined at offer time with live station name
      });
    }
  }
})();

// Register VN brief scenes for station mercs.
(function registerStationMercVN() {
  if (!VN_SCENES.merc_accept) {
    VN_SCENES.merc_accept = {
      id: "merc_accept", background: "bg_wreckers_anchorage", character: null,
      dialogue: [{ speaker: null, text: "You shake on it. The job is yours." }],
      choices: null, next: null, autoAdvance: null,
    };
  }
  if (!VN_SCENES.merc_decline) {
    VN_SCENES.merc_decline = {
      id: "merc_decline", background: "bg_wreckers_anchorage", character: null,
      dialogue: [{ speaker: null, text: "You step away from the board." }],
      choices: null, next: null, autoAdvance: null,
    };
  }
  if (!VN_SCENES.merc_complete) {
    VN_SCENES.merc_complete = {
      id: "merc_complete", background: "onboard_dock_crowd", character: null,
      dialogue: [{ speaker: null, text: "Contract closed. Credits land. The board forgets you until the next job." }],
      choices: null, next: null, autoAdvance: 3500,
    };
  }
  for (const sp of STATION_MERC_POOL) {
    const f = STATION_FIXERS[sp.stationId];
    VN_SCENES["merc_brief_" + sp.id] = {
      id: "merc_brief_" + sp.id,
      background: "onboard_dock_crowd",
      character: { portrait: f.key, expression: "neutral", position: "left" },
      dialogue: [
        { speaker: f.name, text: f.blurb },
        { speaker: f.name, text: sp.ask },
      ],
      choices: [
        { label: "I'll take the job.", next: "merc_accept", flag: "merc_took_" + sp.id },
        { label: "Not yet.", next: "merc_decline" },
      ],
      next: null, autoAdvance: null,
    };
  }
})();

Object.assign(GAME, {
  // Danger 1–9 at a station berth (distance-to-station SEC; docks are soft).
  _stationDanger(st) {
    if (!st || !st.pos) return 1;
    return (typeof getDangerLevel === "function")
      ? getDangerLevel(st.pos.x, st.pos.y) : 1;
  },

  // Highest completed rank at a station (0 if none).
  _stationMercRankDone(stationId) {
    const s = this.state;
    const done = s.mercCompleted || [];
    let max = 0;
    for (let r = 1; r <= 10; r++) {
      if (done.includes("st" + stationId + "_r" + r)) max = r;
      else break; // sequential unlock
    }
    return max;
  },

  _stationMercSpec(stationId, rank) {
    return STATION_MERC_POOL.find(sp => sp.stationId === stationId && sp.rank === rank) || null;
  },

  // Next rank offer for this station (rank done+1), or null if campaign complete.
  _stationMercNextSpec(st) {
    if (!st) return null;
    const sid = st.id | 0;
    if (!STATION_FIXERS[sid]) return null;
    const next = this._stationMercRankDone(sid) + 1;
    if (next > 10) return null;
    return this._stationMercSpec(sid, next);
  },

  // The middle of the board's pay for the danger of the target, up to twice that at rank 10.
  _stationMercPay(danger, rank) { return Math.round(this._middlePay(danger) * (1 + (rank - 1) / 9) / 5) * 5; },
  // Build a board offer from a station-merc spec.
  _stationMercMakeOffer(spec, st) {
    if (!spec || !st) return null;
    let q = null;
    for (const action of [spec.action, spec.fallback]) {
      if (!action) continue;
      q = this._storyMakeSynthQuest(action, st);
      if (q) break;
    }
    if (!q) return null;
    delete q._storyWhere;

    const danger = this._questDanger(q);
    const f = STATION_FIXERS[spec.stationId];
    const stName = (st.name || ("Station " + spec.stationId)).toUpperCase();

    q.kind = "merc";
    q.status = "offer";
    q.mercSpecId = spec.id;
    q.mercNpc = f.key;
    q.mercStationId = spec.stationId;
    q.mercRank = spec.rank;
    q.mercBriefSceneId = "merc_brief_" + spec.id;
    q.mercLootTier = spec.lootTier;
    q.minEscortCap = spec.minEscortCap || 0;
    q.boostMin = spec.boostMin;
    q.boostMax = spec.boostMax;
    q.title = stName + " · R" + spec.rank + ": " + spec.tag;
    q.description = spec.ask +
      (spec.minEscortCap
        ? ` [requires escort wing ≥ ${spec.minEscortCap}]`
        : "");
    q.reward = this._stationMercPay(danger, spec.rank); q.difficulty = this._dangerStars(danger);

    // Refresh brief dialogue with live danger flavour
    const sc = VN_SCENES["merc_brief_" + spec.id];
    if (sc && f) {
      const hard = spec.rank >= 8
        ? " Security here runs hot. Bring a real deck — drones win the fight; you hold the line."
        : spec.rank >= 5
          ? " This wedge bites. Fly ready."
          : "";
      sc.background = this._mercSplashFor(spec.siteType || "outpost");
      sc.character = { portrait: f.key, expression: "neutral", position: "left" };
      sc.dialogue = [
        { speaker: f.name, text: f.blurb + " This is rank " + spec.rank + " of ten for this berth." },
        { speaker: f.name, text: spec.ask + hard },
      ];
    }
    return q;
  },

  // Map site type → mission splash plate for merc VN.
  _mercSplashFor(siteType) {
    const m = {
      shipwreck: "onboard_debris",
      debris_field: "onboard_debris",
      outpost: "onboard_outpost",
      heavy_body: "onboard_ore_rich",
      asteroid_cluster: "onboard_ore_ring",
    };
    return m[siteType] || "onboard_dock_crowd";
  },

  // The module a job from rank 5 on pays on top.
  _mercGrantLoot(q) {
    const s = this.state, item = this.rollFind(1, { tier: q.mercLootTier, ilvl: this._questDanger(q) });
    s.inventory.push(item); toast("loot secured: " + item.name, "#ffd24a");
  },

  // Progress: stations fully cleared (all 10 ranks).
  stationMercCrowns() {
    const done = this.state.mercCompleted || [];
    return STATION_TABLE.filter(row => done.includes("st" + row.id + "_r10")).length;
  },


  stationMercSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      check(STATION_MERC_POOL.length === STATION_TABLE.length * 10, "pool size " + STATION_MERC_POOL.length);
      const ids = new Set(STATION_MERC_POOL.map(sp => sp.id));
      check(ids.size === STATION_MERC_POOL.length, "unique pool ids");
      for (const { id: sid } of STATION_TABLE)
        for (let r = 1; r <= 10; r++)
          check(ids.has("st" + sid + "_r" + r), "missing st" + sid + "_r" + r);
      check(STATION_TABLE.every(row => !!STATION_FIXERS[row.id]), "every station has its own fixer");
      check(RESIDENT_TABLE.filter(r => r.role === "fixer").length === STATION_TABLE.length, "one fixer per station");
      for (const r of RESIDENT_TABLE) if (r.look) check(!!CharRig.LOOKS[r.look], r.key + ": no look " + r.look);

      this.init();
      const s = this.state;
      this._vnSave().seen.onb_done = true;
      s.mercCompleted = [];
      const sts = ForgeWorld.getStations();

      this.generateStationQuests(sts[0], s);
      let stOffers = (s.stationQuests[sts[0].id] || []).filter(q => q.kind === "merc" && q.mercStationId != null);
      check(stOffers.length === 1, "one station offer got " + stOffers.length);
      check(stOffers[0] && stOffers[0].mercRank === 1, "first rank is 1");

      s.mercCompleted.push(stOffers[0].mercSpecId);
      this.generateStationQuests(sts[0], s);
      stOffers = (s.stationQuests[sts[0].id] || []).filter(q => q.kind === "merc" && q.mercStationId != null);
      check(stOffers[0] && stOffers[0].mercRank === 2, "rank 2 after complete r1");

      // Escort refuse R7
      s.mercCompleted = [];
      for (let r = 1; r < 7; r++) s.mercCompleted.push("st" + sts[0].id + "_r" + r);
      check(this.escortCap() === 1, "starter wing 1");
      this.generateStationQuests(sts[0], s);
      const r7 = (s.stationQuests[sts[0].id] || []).find(q => q.kind === "merc" && q.mercRank === 7);
      check(!!r7, "r7 offered");
      if (r7) check(!this.acceptQuest(r7), "r7 refused on wing 1");

      // Free Warbarge for wing 3
      const hull = CONFIG.hulls.krag_warbarge;
      const nSlots = this.hullEquipSlots ? this.hullEquipSlots(hull) : 4;
      s.ships.push({ id: 99, hullKey: "krag_warbarge", name: hull.name, slots: new Array(nSlots).fill(null) });
      s.activeShipId = 99;
      ForgeEquipment.initEquipment(nSlots);
      this.recomputeDerived();
      if (this.enforceEscortCap) this.enforceEscortCap(s);
      check(this.escortCap() >= 3, "warbarge wing " + this.escortCap());
      this.generateStationQuests(sts[0], s);
      const r7b = (s.stationQuests[sts[0].id] || []).find(q => q.kind === "merc" && q.mercRank === 7);
      if (r7b) {
        check(this.acceptQuest(r7b), "r7 accept wing 3");
        this.setActiveQuest(r7b.id);
        const anchors = this._questBoostAnchors(r7b);
        if (anchors.length) {
          s.x = anchors[0].x + 80; s.y = anchors[0].y;
          this.updateQuests(1 / 60);
          const recs = r7b.boosts[anchors[0].regionId];
          check(!!recs && recs.length >= (r7b.boostMin || 1), "merc boost on approach");
          check(r7b._beats && r7b._beats.approached, "approach beat fired");
        }
        this.abandonQuest(r7b);
      }

      s.mercCompleted = [];
      for (const { id: sid } of STATION_TABLE) s.mercCompleted.push("st" + sid + "_r10");
      check(this.stationMercCrowns() === STATION_TABLE.length, "a crown for every station");
      // a fixer's job taken before keeps its pay and its module over a load
      { s.mercCompleted = Array.from({ length: 8 }, (_, i) => "st0_r" + (i + 1)); const q = this.generateStationQuests(sts[0], s).find(q => q.mercRank === 9); q.reward = 7215; q.status = "held"; s.quests = [q];
        const kept = JSON.parse(JSON.stringify(this.serializeGame())); this.init(); this.applySaveData(kept); const z = this.state, job = z.quests.find(x => x.mercSpecId === "st0_r9"); check(job && job.reward === 7215 && job.mercLootTier === "elite", "a fixer's job in a save keeps what it promised");
        Object.assign(job, { status: "ready", needClear: false, collected: true, holdT: 1e3 }); z.docked = true; z.dockStationId = job.stationId; const purse = z.credits, hold = z.inventory.length; check(this.turnInQuest(job) && z.credits === purse + 7215 && z.inventory.length === hold + 1 && z.inventory[hold].tier === "elite", "and pays it: " + (z.credits - purse) + ", " + (z.inventory.length - hold) + " modules"); }
      this.init();
    } catch (e) {
      fails.push("FAIL: stationMercSelfTest threw: " + (e && e.message));
    }
    return fails;
  },
});
