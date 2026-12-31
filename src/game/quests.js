/*=== HARNESS:QUESTS =========================================================*/
// Phase 5 — station region quests. Every station dock refreshes a quest board
// (3-5 offers) BESIDE the mercenary contracts; targets come from the lineage
// layer (game/lineage.js), never from "near me" geometry — a station only ever
// sends the player into R-#### cells of its OWN territory. Two shapes:
//   godo  — go-do-return: survey a site (hold nearby until the scan fills),
//           clear a site's defenders, or recover a drifting cache; then dock
//           back at the issuer for the reward.
//   chain — 3-tier sensor net: place sensors at 3 sites/outposts across the
//           territory, ANY order; tier progress lives on the quest object so a
//           placed sensor survives death (respawn never touches s.quests).
// Provider slots (lounge UX): main + station + side + open (one each).
// Tracks ONE (s.activeQuestId): only the active quest drives s.navWaypoint
// and only the active quest arms the defender boost — +1-2 extra garrison ships
// stream in near its target while the player approaches, recorded as
// guardRec-style {frac,alive} entries on the quest (dead stays dead), and
// despawned the moment the quest is completed, abandoned, or untracked.
const QUESTS = {
  perStationMin: 3, perStationMax: 5,      // offers per dock (board refreshes like contracts)
  chainW: 0.35, chainTiers: 3,             // sensor-net weight + tier count
  chainRewardMult: 1.6,                    // chains pay more (3 stops + the flight home)
  multiW: 0.18,                            // single-site multi-tier "relic dig" weight (alien sites only)
  relicRewardMult: 1.9,                    // relic digs pay most (clear + breach + extract + the flight home)
  // By the danger (1 to 9) of the most dangerous place the job leads to; how far away it is does not count. A starter ship takes jobs up
  // to 3, a second one up to 4 (tools/world_sim/run.js holds what an hour of them brings).
  rewards: { 1: [800, 1200], 2: [1200, 1800], 3: [1850, 2650], 4: [2150, 3050], 5: [2400, 3400], 6: [2800, 4000], 7: [3400, 4800], 8: [4000, 5600], 9: [4700, 6500] },
  scanR: 700, scanHold: 3,                 // survey: hold inside scanR for scanHold seconds
  collectR: 180,                           // cache pickup radius
  sensorR: 450,                            // sensor placement radius around the tier entity
  boostMin: 1, boostMax: 2,                // extra defenders while the quest is ACTIVE
};

// --- Site-archetype-specific godo actions (beyond the base scan/defeat/collect).
// Each site type earns a purposeful role: resource clusters get mining work,
// wrecks get salvage/recovery, alien derelicts get anomaly ops, and the
// territory's fortified outposts get bounty/sabotage/assault jobs. mech is the
// objective evaluator (hold = loiter inside r for dur seconds; collect = grab a
// cached point; bounty = down the garrison commander). need = the objective only
// advances once the target's defenders are cleared. tgt/type route generation to
// a matching lineage ownable. Copy is deliberately faction-neutral (see below).
const QUEST_GODO = {
  extract:  { mech: "collect", tgt: "site",    type: "asteroid_cluster" },
  escort:   { mech: "hold",    tgt: "site",    type: "asteroid_cluster", r: 340, dur: 7 },
  salvage:  { mech: "collect", tgt: "site",    type: "shipwreck" },
  blackbox: { mech: "collect", tgt: "site",    type: "shipwreck", need: true },
  rescue:   { mech: "hold",    tgt: "site",    type: "shipwreck", r: 300, dur: 3, need: true },
  sensor:   { mech: "hold",    tgt: "site",    type: "alien_derelict", r: 420, dur: 4 },
  bounty:   { mech: "bounty",  tgt: "outpost" },
  sabotage: { mech: "hold",    tgt: "outpost", r: 260, dur: 2.5 },
  assault:  { mech: "hold",    tgt: "outpost", r: 320, dur: 4, need: true },
};
// --- Onboarding ("tutor") quests — the Q1-Q10 ladder in storyline/QUEST_DESIGN.md.
// Unlike godo/chain/multi these are NEVER generated onto a station board:
// game/onboarding.js grants them one at a time on a new game. The objective is a
// plain {need, have} counter fed by a tap in whichever system the quest teaches
// (questTutorDeposit below, called from economy.js depositTows), so a tutor quest
// needs no per-frame tick at all — updateQuests' branch chain skips it and the
// shared "objective done → status ready" check at the bottom picks it up.
const QUEST_TUTOR = {
  haul_junk: { need: 10, reward: 150, unit: "junk hauled", title: "SALVAGE PICKUP",
    desc: "Loose debris drifts all through this sector. Tractor it in and tow it back to the dock — ten pieces.",
    count: (h) => h.junk },
  haul_rock: { need: 10, reward: 250, unit: "ore rocks hauled", title: "ORE PICKUP",
    desc: "Ore rocks this time. Same beam, better cargo — tow ten of them back to the dock.",
    count: (h) => h.rocks },
  // Q3-Q6, the graded-ore ladder: same verb four times, escalating tier and pay.
  // These count by ORE TYPE via hauled.types, so they ignore junk floaters for
  // free (see QUEST_DESIGN.md §7.3 — `junk` is both an array and an ore type).
  // The four tiers are exactly DRONES.barTypes, so this ladder also stocks the
  // hold for Q7's refinery lesson.
  haul_copper: { need: 3, reward: 350, unit: "copper hauled", title: "GRADED CARGO: COPPER",
    desc: "Graded ore from here on. Copper is the bottom rung and it is everywhere — tow three copper rocks back to the dock.",
    count: (h) => h.types && h.types.copper },
  haul_silver: { need: 3, reward: 500, unit: "silver hauled", title: "GRADED CARGO: SILVER",
    desc: "Silver sits further out than copper and pays about triple. Three rocks, same beam, longer trip.",
    count: (h) => h.types && h.types.silver },
  haul_gold: { need: 3, reward: 700, unit: "gold hauled", title: "GRADED CARGO: GOLD",
    desc: "Gold rings are rich enough to be worth guarding, and somebody is usually guarding them. Bring three rocks home.",
    count: (h) => h.types && h.types.gold },
  haul_platinum: { need: 3, reward: 900, unit: "platinum hauled", title: "GRADED CARGO: PLATINUM",
    desc: "Platinum is the top of the common ladder and deep enough that the trip out is the dangerous part. Three rocks.",
    count: (h) => h.types && h.types.platinum },
  // Q7-Q10 — the operative half of the ladder, opened by the Act 0 promotion.
  // These are STATE quests, not delivery quests: nothing is towed, so nothing
  // feeds them through questTutorDeposit. Each declares poll(G, s, q) returning
  // how many of its `need` conditions hold RIGHT NOW, and _questTutorPoll
  // mirrors that onto q.have for display/serialization.
  //
  // Polled on demand rather than on a tick because every one of them is
  // satisfied AT A DOCK — setDroneRole refuses to run undocked (fleet.js:59),
  // the refinery is a dock panel (drones.js:534) — and main.js:306 returns from
  // update() before updateQuests whenever s.docked. A tick-fed counter would
  // leave the rung reading IN PROGRESS on the very screen the player finished it
  // on. questObjectiveDone/questProgressText call the poll instead, which is
  // exactly what the dock's turn-in button (renderQuestsPanel) already reads.
  // The refine half is a LATCH (vn.seen.onb_refined, set by refineAllOre in
  // game/drones.js), not a "do you hold bars" level — because
  // building the drone this same rung asks for SPENDS those bars
  // (drones.js:103). A holdings test would un-complete itself the moment the
  // player did the other half of their own quest. Bars-on-hand still satisfies
  // it, so a save that refined before the latch existed is not stranded.
  refine_drone: { need: 2, reward: 1200, unit: "milestones", title: "BARS AND A WINGMAN",
    desc: "Raw ore is ballast with a price tag. Run it through the station refinery into bars, and put one drone on your wing while you are docked.",
    poll: (G, s) => (G._tutorRefined(s) ? 1 : 0) + (G.escorts(s).length >= 1 ? 1 : 0),
    text: (G, s) => `refine ore ${G._tutorRefined(s) ? "✓" : "✗"} · 1 drone on your wing ${G.escorts(s).length >= 1 ? "✓" : "✗"}` },
  // Starter Vulture only fields 1 escort; Q8 teaches ownership vs wing space —
  // build a second drone that waits in the hangar (garrison / trade / next hull).
  wing_two: { need: 2, reward: 400, unit: "drones owned", title: "HANGAR RESERVE",
    desc: "Your tug only flies one wing drone. Build a second for the hangar — garrison work, trade runs, and the next hull's bigger deck.",
    poll: (G, s) => (s.playerFleet || []).length,
    text: (G, s) => `${Math.min(2, (s.playerFleet || []).length)}/2 drones owned (build at DRONES; only one fits the wing of a starter tug)` },
  // Baselined against the LIFETIME capture counter (outposts.js:182) rather than
  // against "do you own one": a player who took an outpost during Q1-Q6 should
  // still be asked to take one now, and capturedOutpostCount only ever rises, so
  // the delta cannot be undone by losing the outpost back to its faction.
  take_outpost: { need: 1, reward: 1500, unit: "outposts taken", title: "TAKE THE OUTPOST",
    desc: "Find an enemy outpost, clear its garrison, and put your flag on the platform. This is not a haul job.",
    base: (G, s) => s.capturedOutpostCount || 0,
    poll: (G, s, q) => (s.capturedOutpostCount || 0) - (q.base || 0),
    text: (G, s, q) => ((s.capturedOutpostCount || 0) - (q.base || 0) >= 1
      ? "outpost taken" : "no outpost taken yet — clear a garrison and hold the platform") },
  garrison_outpost: { need: 1, reward: 500, unit: "outposts garrisoned", title: "MAKE IT WORK FOR YOU",
    desc: "An outpost you cannot hold is a gift to whoever comes next. Station a drone on the platform you took.",
    poll: (G, s) => ((s.outposts || []).some(o => o.owner === "player"
      && o.stationedDrones && o.stationedDrones.length >= 1) ? 1 : 0),
    text: (G, s) => {
      const o = (s.outposts || []).find(x => x.owner === "player");
      if (!o) return "no outpost held";
      const n = (o.stationedDrones || []).length;
      return `${Math.min(1, n)}/1 drone stationed (tap the outpost to assign)`;
    } },
  // Act I home front — split: 5 platforms → station convoy puzzle → more captures
  // → wing crate haul → max the wedge. Invasion still follows the last rung.
  home_push: { need: 1, reward: 800, unit: "home push", title: "FIVE FLAGS",
    desc: "One platform is a start. Take five outposts in your home territory, expanding from what you already hold.",
    poll: (G, s) => (G.campaignHomeHeld && G.campaignHomeHeld(5) ? 1 : 0),
    text: (G, s) => {
      const c = G.campaignDef && G.campaignDef();
      if (!c || !G.campaignRegionProgress) return "home push pending";
      const p = G.campaignRegionProgress(c.homeId);
      const need = Math.min(5, p.total || 0);
      const nxt = G.campaignNextOutpost && G.campaignNextOutpost(c.homeId);
      const hint = nxt && p.held < need ? ("next: " + (nxt.name || nxt.id || "hostile platform")) : (p.held >= need ? "report home" : "capture the next platform");
      return (p.name || "home") + " " + p.held + "/" + need + " · " + hint;
    } },
  home_convoy: { need: 1, reward: 600, unit: "trade run", title: "MAKE IT PAY",
    desc: "Holdings that sit are scenery. Dock home, open FLEET, match the station-lane puzzle, dispatch a trade run, and claim the payout.",
    poll: (G, s) => ((s._tutorConvoyClaimed || (s.playerFleet || []).some(d => d.role === "claim")) ? 1 : 0),
    text: (G, s) => {
      if (s._tutorConvoyClaimed) return "payout claimed — report home";
      if ((s.playerFleet || []).some(d => d.role === "claim")) return "fleet arrived — CLAIM in FLEET";
      if (s._tutorConvoySent || (s.playerFleet || []).some(d => d.role === "trade"))
        return "convoy in flight — wait, then claim";
      return "dock home · FLEET · match the lane puzzle · dispatch";
    } },
  home_hold: { need: 1, reward: 900, unit: "home hold", title: "HOLD THE LINE",
    desc: "The yards still have holes. Take more home platforms — neighbors, not islands — and garrison what you take.",
    poll: (G, s) => (G.campaignHomeHeld && G.campaignHomeHeld(8) ? 1 : 0),
    text: (G, s) => {
      const c = G.campaignDef && G.campaignDef();
      if (!c || !G.campaignRegionProgress) return "home hold pending";
      const p = G.campaignRegionProgress(c.homeId);
      const need = Math.min(8, p.total || 0);
      const nxt = G.campaignNextOutpost && G.campaignNextOutpost(c.homeId);
      const hint = nxt && p.held < need ? ("next: " + (nxt.name || nxt.id || "hostile platform")) : (p.held >= need ? "report home" : "capture the next platform");
      return (p.name || "home") + " " + p.held + "/" + need + " · " + hint;
    } },
  home_crate: { need: 1, reward: 700, unit: "crate", title: "HEAVY BODY",
    desc: "Your wing lead is parked on a sealed crate. Tractor the heavy body home and deposit it at the dock.",
    poll: (G, s, q) => (q && q.collected ? 1 : 0),
    text: (G, s, q) => {
      const n = (G._tutorWingName && G._tutorWingName()) || "WING";
      if (q && q.collected) return "crate aboard — report home";
      const towed = (s.tows || []).some(t => {
        const j = t.arr === "junk" && s.junk[t.i];
        return j && j.tutorCrate;
      });
      if (towed) return "crate on the beam — dock and deposit";
      return "Meet " + n + " on the crate pin · tractor it home";
    } },
  // Act I home front finale: max the spawn wedge (hold + lanes + control).
  home_war: { need: 1, reward: 2500, unit: "home front", title: "HOME FRONT",
    desc: "Your home territory is yours on paper. Take the platforms, garrison them, and light the trade lanes until the wedge is actually yours.",
    poll: (G, s) => (G.campaignHomeMaxed && G.campaignHomeMaxed() ? 1 : 0),
    text: (G, s) => {
      const c = G.campaignDef && G.campaignDef();
      if (!c || !G.campaignRegionProgress) return "home front pending";
      const p = G.campaignRegionProgress(c.homeId);
      const need = Math.min((typeof FACTION_CAMPAIGN !== "undefined" ? FACTION_CAMPAIGN.homeHold : 10), p.total || 0);
      const lanes = (G.campaignLanesInRegion && G.campaignLanesInRegion(c.homeId).length) || 0;
      const laneNeed = (typeof FACTION_CAMPAIGN !== "undefined" ? FACTION_CAMPAIGN.homeLanes : 2);
      const nxt = G.campaignNextOutpost && G.campaignNextOutpost(c.homeId);
      let hint = p.held < need ? "capture the next platform" : (!p.playerControl ? "take more of the wedge" : (lanes < laneNeed ? "garrison neighbors to light lanes" : "report home"));
      if (nxt && p.held < need) hint = "next: " + (nxt.name || nxt.id || "hostile platform");
      return (p.name || "home") + " " + p.held + "/" + need + " · lanes " + lanes + "/" + laneNeed
        + (p.playerControl ? " · control" : " · no majority") + " · " + hint;
    } },
  // Act I invasion: take the stamped enemy-neighbor wedge (Ember Gate for Krag).
  invade_war: { need: 1, reward: 4000, unit: "invasion", title: "TAKE THE GATE",
    desc: "The home yards are yours. Push into the neighboring enemy region — take platforms, garrison a lane, hold majority.",
    poll: (G, s) => (G.campaignTargetSecured && G.campaignTargetSecured() ? 1 : 0),
    text: (G, s) => {
      const c = G.campaignDef && G.campaignDef();
      if (!c || !G.campaignRegionProgress) return "invasion pending";
      const p = G.campaignRegionProgress(c.targetId);
      const need = Math.min((typeof FACTION_CAMPAIGN !== "undefined" ? FACTION_CAMPAIGN.targetHold : 8), p.total || 0);
      const lanes = (G.campaignLanesInRegion && G.campaignLanesInRegion(c.targetId).length) || 0;
      const laneNeed = (typeof FACTION_CAMPAIGN !== "undefined" ? FACTION_CAMPAIGN.targetLanes : 1);
      const nxt = G.campaignNextOutpost && G.campaignNextOutpost(c.targetId);
      let hint = p.held < need ? "capture the next platform" : (!p.playerControl ? "take majority of the wedge" : (lanes < laneNeed ? "garrison a neighbor to light a lane" : "report home"));
      if (nxt && p.held < need) hint = "next: " + (nxt.name || nxt.id || "hostile platform");
      return (p.name || "border") + " " + p.held + "/" + need + " · lanes " + lanes + "/" + laneNeed
        + (p.playerControl ? " · control" : " · no majority") + " · " + hint;
    } },
  // Special A (after Q6 office): multi-waypoint survey with wingman. Scripted
  // no-win ambush after the last mark — complete by docking home OR dying.
  // Does NOT mercenary-wipe; hands to Q7 after a close-call beat.
  special_scout: { need: 1, reward: 400, unit: "survey", title: "WING SURVEY",
    desc: "Meet your wing lead at the start mark outside the dock, then survey each body — approach, SCAN, log.",
    poll: (G, s, q) => (q && q.survived ? 1 : 0),
    text: (G, s, q) => {
      if (!q) return "survey pending";
      if (q.phase === "rendezvous") {
        const n = (G._tutorWingName && G._tutorWingName()) || "WING";
        return "Meet " + n + " at QUEST START (outside dock)";
      }
      if (q.phase === "flee") return "RUN — dock at home berth";
      if (q.phase === "ambush") return "contacts everywhere — break for home";
      if (q.phase === "done") return "report to the dock";
      const n = (q.waypoints && q.waypoints.length) || 3;
      const i = q.wpIndex | 0;
      const wp = q.waypoints && q.waypoints[i];
      const hold = q.scanHold || 3;
      const pct = Math.round(Math.min(1, (q.scanT || 0) / hold) * 100);
      if (q.scanning) return `SCANNING ${wp && wp.label ? wp.label : "mark"} ${pct}%`;
      if (q.nearObj) return "IN RANGE — press SCAN";
      return `mark ${Math.min(i + 1, n)}/${n}` + (wp && wp.kindLabel ? " · " + wp.kindLabel : " · follow wing");
    } },
  // Special B (after Q10): second wing job that ends in the full catastrophe.
  special_end: { need: 1, reward: 0, unit: "mission", title: "RELAY PICKUP",
    desc: "Meet wing at QUEST START outside the dock, then SCAN each relay body.",
    poll: (G, s, q) => (q && q.trapSprung ? 1 : 0),
    text: (G, s, q) => {
      if (!q) return "mission pending";
      if (q.phase === "rendezvous") {
        const n = (G._tutorWingName && G._tutorWingName()) || "WING";
        return "Meet " + n + " at QUEST START";
      }
      if (q.phase === "ambush" || q.phase === "flee") return "contacts lighting scopes — survive if you can";
      if (q.phase === "sprung") return "signal lost";
      const n = (q.waypoints && q.waypoints.length) || 2;
      const i = q.wpIndex | 0;
      const wp = q.waypoints && q.waypoints[i];
      if (q.scanning) return "SCANNING " + Math.round(Math.min(1, (q.scanT || 0) / (q.scanHold || 3)) * 100) + "%";
      if (q.nearObj) return "IN RANGE — press SCAN";
      return `relay mark ${Math.min(i + 1, n)}/${n}` + (wp && wp.kindLabel ? " · " + wp.kindLabel : "");
    } },
};
const QUEST_RMULT = {   // reward multipliers — riskier shapes pay more
  extract: 1.15, escort: 1.2, salvage: 1.15, blackbox: 1.35, rescue: 1.35,
  sensor: 1.1, bounty: 1.3, sabotage: 1.25, assault: 1.4,
};
// Faction-neutral flavour. `where` is prefilled with "the <site label> in R-####"
// or "the fortified outpost in R-####", so no template names a faction.
const QUEST_COPY = {
  extract:  { title: "EXTRACT: ORE HAUL",     desc: w => `Deploy your extractor at ${w} and pull out the ore payload, then haul it home.` },
  escort:   { title: "ESCORT: MINING RIG",    desc: w => `A mining drone is working ${w}. Hold station and cover it until the run is finished, then report back.` },
  salvage:  { title: "SALVAGE RUN",           desc: w => `Intact salvage is drifting through ${w}. Recover it, then bring it home.` },
  blackbox: { title: "BLACK BOX RECOVERY",    desc: w => `The flight recorder is still aboard ${w}. Clear the scavengers, pull the box, and return it.` },
  rescue:   { title: "RESCUE: SURVIVOR",      desc: w => `A survivor is stranded at ${w}. Fight off the hostiles, hold long enough to pull them aboard, then get them home.` },
  sensor:   { title: "DEPLOY: SENSOR ARRAY",  desc: w => `Deploy a sensor array against ${w} — hold position while it aligns, then report the readings.` },
  bounty:   { title: "BOUNTY: COMMANDER",     desc: w => `A bounty is out on the commander garrisoned at ${w}. Eliminate them, then collect at home.` },
  sabotage: { title: "SABOTAGE",              desc: w => `Slip in and plant a charge on ${w} — hold position while it arms, then break off and report.` },
  assault:  { title: "ASSAULT & HOLD",        desc: w => `Break ${w}: destroy every defender, then hold the position until it is secured. Report back when done.` },
};

Object.assign(GAME, {
  initQuests(s) {
    s = s || this.state;
    s.quests = []; s.stationQuests = {}; s.activeQuestId = null; s.nextQuestId = 1;
    s._questWp = null; s._questWpKey = null;   // last quest-set waypoint (session-only)
    s.mercCompleted = [];   // merc spec ids the player has completed (never reoffered)
  },

  // ---- generation (fresh board every dock, targets via lineage only) ------
  generateStationQuests(station, state) {
    const s = state || this.state;
    const terr = politicalRegionAt(station.pos.x, station.pos.y);
    if (!terr) { s.stationQuests[station.id] = []; return []; }
    const own = ownablesOfTerritory(terr.name);
    const siteCells = own.filter(e => e.type === "site");
    const outpostCells = own.filter(e => e.type === "outpost" && e.entity.owner !== "player");
    const anchorCells = own.filter(e => e.type);         // sites + outposts (chain stops)
    const rids = regionsOfTerritory(terr.name);
    const byType = {};                                   // sites grouped by archetype
    for (const e of siteCells) (byType[e.entity.type] = byType[e.entity.type] || []).push(e);
    const n = QUESTS.perStationMin + ((rnd() * (QUESTS.perStationMax - QUESTS.perStationMin + 1)) | 0);
    const list = [];
    for (let i = 0; i < n; i++) {
      const q = { id: s.nextQuestId++, kind: "godo", action: null,
        stationId: station.id, territory: terr.name,
        title: "", description: "", difficulty: 1, reward: 0,
        regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
        scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
        boosts: {}, status: "offer" };
      const alienCells = byType.alien_derelict;
      if (alienCells && alienCells.length && rnd() < QUESTS.multiW) {
        // single-site multi-tier dig at a high-value alien derelict (any order)
        this._genMulti(q, alienCells[(rnd() * alienCells.length) | 0]);
      } else if (anchorCells.length >= QUESTS.chainTiers && rnd() < QUESTS.chainW) {
        // cross-territory sensor net (existing chain shape, unchanged)
        q.kind = "chain"; q.tiers = [];
        const pool = anchorCells.slice();
        for (let k = 0; k < QUESTS.chainTiers; k++) {
          const e = pool.splice((rnd() * pool.length) | 0, 1)[0];
          q.tiers.push({ regionId: e.regionId, type: e.type, refId: e.entity.id, done: false });
        }
        q.title = "SENSOR NET: " + terr.name.toUpperCase();
        q.description = `Place survey sensors at 3 marked locations across ${terr.name} — any order — then report back.`;
      } else {
        this._genGodo(q, { siteCells, byType, outpostCells, rids });
      }
      this._priceQuest(q);
      list.push(q);
    }
    if (rnd() < SITE_QUESTS.share) { const q = { ...list[0], id: s.nextQuestId++, kind: "godo", siteId: null, outpostId: null, tiers: null, nodes: null, holdR: null, holdDur: null, needClear: false, boosts: {} }; if (this.offerSiteQuest(q, station)) { q.difficulty = this._dangerStars(this._questDanger(q)); list.pop(); list.unshift(q); } }   // first: the bay shows one job (game/site_quests.js)
    s.stationQuests[station.id] = list;
    this._mercMaybeOffer(station, s);   // adds the fixers' jobs to the same list (game/merc_quests.js)
    return list;
  },

  // The danger of the most dangerous place a job leads to.
  _questDanger(q) {
    const at = (q.tiers || []).map(t => this._questTierPos(t));
    if (q.kind !== "chain") at.push(q.action === "collect" ? this._questCachePos(q) : this._questActionPos(q));
    return Math.max(...at.map(p => getDangerLevel(p.x, p.y)));
  },
  _dangerStars(danger) { return Math.min(3, 1 + ((danger / 3) | 0)); },
  _middlePay(danger) { const [lo, hi] = QUESTS.rewards[danger]; return (lo + hi) / 2; },   // what fixers and combat contracts go by
  // Pay and stars of a new offer, once its target is known. What was taken keeps the pay written on it.
  _priceQuest(q) {
    const danger = this._questDanger(q), [lo, hi] = QUESTS.rewards[danger];
    const k = q.kind === "chain" ? QUESTS.chainRewardMult : q.kind === "multi" ? QUESTS.relicRewardMult : QUEST_RMULT[q.action] || 1;
    q.difficulty = this._dangerStars(danger); q.reward = Math.round((lo + rnd() * (hi - lo)) * k / 5) * 5;
  },

  // Build a single-objective (go-do-return) quest. The action pool is whatever
  // the issuing territory can actually support, so a hub with no shipwreck never
  // offers a salvage run. scan/defeat/collect keep their original copy exactly;
  // the archetype-specific shapes (QUEST_GODO) are spec-driven and share the
  // eval/text/waypoint helpers below.
  _genGodo(q, ctx) {
    const { siteCells, byType, outpostCells, rids } = ctx;
    const pool = [];
    if (siteCells.length) pool.push("scan", "defeat");          // any site
    pool.push("collect");                                       // region cache — always available
    if (byType.asteroid_cluster) pool.push("extract", "escort");
    if (byType.shipwreck) pool.push("salvage", "blackbox", "rescue");
    if (byType.alien_derelict) pool.push("sensor");            // "investigate the anomaly" is served by scan
    if (outpostCells.length) pool.push("bounty", "sabotage", "assault");
    const action = pool[(rnd() * pool.length) | 0];
    q.action = action;
    // ---- original shapes: keep exact fields + copy ----
    if (action === "collect") {
      q.regionId = rids[(rnd() * rids.length) | 0];
      const lbl = this.regionLabel(this.regionGet(q.regionId));
      q.title = "RECOVER: CACHE " + lbl;
      q.description = `A supply cache went adrift in sector ${lbl}. Fly out, pick it up, and bring it home.`;
      return;
    }
    if (action === "scan" || action === "defeat") {
      const e = siteCells[(rnd() * siteCells.length) | 0];
      q.regionId = e.regionId; q.siteId = e.entity.id;
      const def = SITE_DEFS[e.entity.type], lbl = this.regionLabel(this.regionGet(q.regionId));
      if (action === "scan") {
        q.title = "SURVEY: " + def.label.toUpperCase() + " " + lbl;
        q.description = `Run a close-range scan of the ${def.label} in ${lbl}. Hold position nearby until the sweep completes, then return.`;
      } else {
        q.title = "CLEAR: " + def.label.toUpperCase() + " " + lbl;
        q.description = `Hostiles are dug in at the ${def.label} in ${lbl}. Destroy every defender, then return.`;
      }
      return;
    }
    // ---- archetype-specific shapes (spec-driven) ----
    const spec = QUEST_GODO[action];
    if (spec.tgt === "outpost") {
      const e = outpostCells[(rnd() * outpostCells.length) | 0];
      q.outpostId = e.entity.id; q.regionId = e.regionId;
    } else {
      const sitePool = byType[spec.type] || siteCells;
      const e = sitePool[(rnd() * sitePool.length) | 0];
      q.regionId = e.regionId; q.siteId = e.entity.id;
    }
    if (spec.mech === "hold") { q.holdR = spec.r; q.holdDur = spec.dur; q.holdT = 0; }
    if (spec.mech === "collect") q.collected = false;
    q.needClear = !!spec.need;
    this._questFlavor(q, action, spec);
  },

  // Multi-tier excavation at one alien derelict: clear the outer sentinels,
  // breach the inner seal, extract the relic — ANY order, and each tier's `done`
  // lives on the quest so it survives death (like a chain tier). Node offsets are
  // deterministic per quest+site so a reload lands the reticles in the same spots.
  _genMulti(q, alienCell) {
    const site = alienCell.entity;
    q.kind = "multi"; q.action = "relic";
    q.siteId = site.id; q.regionId = alienCell.regionId;
    const lbl = this.regionLabel(this.regionGet(q.regionId));
    const rng = this._siteRng(this._siteHash(q.id * 733 + (site.regionId || 0) * 17 + 3));
    const a = rng() * TAU, br = (site.r || 120) * 0.85;
    q.nodes = [
      { action: "defeat",  dx: 0, dy: 0, r: 0, dur: 0, done: false, t: 0, label: "outer sentinels cleared" },
      { action: "hold",    dx: Math.cos(a) * br, dy: Math.sin(a) * br, r: 340, dur: 4, done: false, t: 0, label: "inner seal breached" },
      { action: "collect", dx: 0, dy: 0, r: QUESTS.collectR, dur: 0, done: false, t: 0, label: "relic extracted" },
    ];
    q.title = "EXCAVATION: ALIEN DERELICT " + lbl;
    q.description = `A sealed vault waits at the alien derelict in ${lbl}. Clear the outer sentinels, breach the inner seal, and extract the relic — in any order — then return.`;
  },

  _questFlavor(q, action, spec) {
    const lbl = this.regionLabel(this.regionGet(q.regionId));
    let where;
    if (spec.tgt === "outpost") where = `the fortified outpost in ${lbl}`;
    else { const t = this.siteById(q.siteId); where = `the ${SITE_DEFS[t.type].label} in ${lbl}`; }
    const c = QUEST_COPY[action];
    q.title = c.title + " " + lbl;
    q.description = c.desc(where, lbl);
  },

  // ---- onboarding (tutor) quests -----------------------------------------
  // Built on demand by game/onboarding.js, not by generateStationQuests. Shape
  // matches the generated quests field-for-field so every downstream consumer
  // (log DOM, waypoint, save) treats it as an ordinary held quest.
  makeTutorQuest(key, station) {
    const spec = QUEST_TUTOR[key]; if (!spec || !station) return null;
    const s = this.state;
    const terr = politicalRegionAt(station.pos.x, station.pos.y);
    const q = { id: s.nextQuestId++, kind: "tutor", action: key,
      stationId: station.id, territory: terr ? terr.name : "",
      title: spec.title, description: spec.desc, difficulty: 1, reward: spec.reward,
      regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
      scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
      need: spec.need, have: 0,
      // Snapshot for the state rungs that measure a DELTA rather than a level
      // (Q9 off the lifetime capture counter). Serialized, so the snapshot a
      // rung was issued against survives a reload.
      base: spec.base ? spec.base(this, s) | 0 : 0,
      boosts: {}, status: "offer" };
    if ((key === "special_scout" || key === "special_end") && this._prepareSpecialMission)
      this._prepareSpecialMission(q, station, key);
    if (key === "home_crate" && this._prepareHomeCrate) this._prepareHomeCrate(q, station);
    return q;
  },
  // Wing lead name by faction (radio + world label).
  _tutorWingName() {
    const fac = (this.state && this.state.playerFaction) || "krag";
    return ({ krag: "REVA", vex: "CADE", nox: "LIRA" })[fac] || "WING";
  },
  // ART key for the wing hull (Reva ships for Krag; others fall back until art ships).
  _tutorWingSpriteKey() {
    const fac = (this.state && this.state.playerFaction) || "krag";
    return ({ krag: "ship_reva", vex: "ship_reva", nox: "ship_reva" })[fac] || "ship_reva";
  },
  // Survey body archetypes at each mark (sprite + Reva-style chatter keys).
  _tutorMarkKinds() {
    return [
      { kind: "rock", kindLabel: "ORE MASS", r: 95,
        label: "ORE MASS" },
      { kind: "wreck", kindLabel: "DERELICT HULL", r: 110,
        label: "DERELICT" },
      { kind: "artifact", kindLabel: "ALIEN RELIC", r: 85,
        label: "ALIEN RELIC" },
    ];
  },
  // Build 2–3 survey marks near home, spawn solid world bodies + wing lead.
  _prepareSpecialMission(q, station, key) {
    const s = this.state;
    const isEnd = key === "special_end";
    const nMarks = isEnd ? 2 : 3;
    const hold = (typeof QUESTS !== "undefined" ? QUESTS.scanHold : 3) + 1.2;
    const home = this.regionAt(station.pos.x, station.pos.y);
    const secs = (CONFIG && CONFIG.sectorSize) || 4000;
    const kinds = this._tutorMarkKinds();
    const wps = [];
    const cands = [];
    if (home && this.regionByColRow) {
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
        if (dc === 0 && dr === 0) continue;
        const r = this.regionByColRow(home.col + dc, home.row + dr);
        if (r) cands.push(r);
      }
    }
    cands.sort((a, b) => {
      const da = Math.hypot(a.cx - station.pos.x, a.cy - station.pos.y);
      const db = Math.hypot(b.cx - station.pos.x, b.cy - station.pos.y);
      return da - db;
    });
    for (let i = 0; i < nMarks; i++) {
      const mk = kinds[i % kinds.length];
      let x, y;
      if (cands[i]) {
        const r = cands[i];
        x = r.cx + (rnd() - 0.5) * secs * 0.25;
        y = r.cy + (rnd() - 0.5) * secs * 0.25;
      } else {
        const a = (i / nMarks) * Math.PI * 2 + 0.4;
        const d = secs * (0.55 + i * 0.35);
        x = station.pos.x + Math.cos(a) * d;
        y = station.pos.y + Math.sin(a) * d;
      }
      wps.push({
        x, y, done: false,
        label: mk.label,
        kind: mk.kind,
        kindLabel: mk.kindLabel,
        r: mk.r,
        rot: rnd() * Math.PI * 2,
      });
    }
    // Rendezvous pin just outside the dock — wing parks here until player forms up.
    const ra = rnd() * Math.PI * 2;
    const rd = 700 + rnd() * 200;
    q.rendezvous = {
      x: station.pos.x + Math.cos(ra) * rd,
      y: station.pos.y + Math.sin(ra) * rd,
      r: 200,
      label: "QUEST START",
    };
    q.phase = "rendezvous";
    q.waypoints = wps;
    q.wpIndex = 0;
    q.scanT = 0;
    q.scanHold = hold;
    q.scanning = false;
    q.scanArmed = false;   // true after player presses SCAN while in range
    q.nearObj = false;
    q.survived = false;
    q.trapSprung = false;
    q.ambushSpawned = false;
    q.homeX = station.pos.x;
    q.homeY = station.pos.y;
    q.need = 1; q.have = 0;
    if (isEnd) q.reward = 0;
    const wing = this._tutorWingName();
    q.description = isEnd
      ? `Meet ${wing} at QUEST START outside the dock, then SCAN each relay body.`
      : `Meet ${wing} at QUEST START outside the dock. Then survey each body — SCAN to log.`;
    this._spawnTutorWing(q, station); // parks on rendezvous
    this._spawnTutorObjectives(q);
    this.wingChat("rendezvous",
      "I am parked on the QUEST START pin outside the berth. Form up on me and we roll.");
  },
  _spawnTutorObjectives(q) {
    const s = this.state;
    s.tutorObjectives = (q.waypoints || []).map((wp, i) => ({
      id: "tobj_" + q.id + "_" + i,
      questId: q.id,
      wpIndex: i,
      x: wp.x, y: wp.y,
      r: wp.r || 90,
      kind: wp.kind,
      model: { rock: "rock_tall", wreck: "hauler_mid", artifact: "shrine" }[wp.kind],
      rot: wp.rot || 0,
      done: !!wp.done,
      label: wp.label || ("MARK " + (i + 1)),
    }));
  },
  // Skyrim-style wing banter: always on HUD; also mirrors to companion radio when on.
  // kind is freeform for cooldown keys.
  wingChat(kind, text, col) {
    const s = this.state;
    if (!s || !text) return;
    const name = this._tutorWingName();
    const line = String(text);
    const c = col || "#ffd27a";
    s._wingChat = { name, text: line, col: c, age: 0, life: 7.5 };
    // Radio mirror (companion band) — full text; no truncate in drawRadioHUD
    if (this.radioSay) this.radioSay("companion", name + " — " + line.replace(/^[A-Z]+ — /, ""), c);
  },
  wingChatCd(kind, text, col, cd) {
    const s = this.state;
    if (!s) return false;
    s._wingChatCd = s._wingChatCd || {};
    if ((s._wingChatCd[kind] || 0) > 0) return false;
    this.wingChat(kind, text, col);
    s._wingChatCd[kind] = cd != null ? cd : 12;
    return true;
  },
  updateWingChat(dt) {
    const s = this.state;
    if (!s) return;
    if (s._wingChat) {
      s._wingChat.age = (s._wingChat.age || 0) + dt;
      if (s._wingChat.age > (s._wingChat.life || 7)) s._wingChat = null;
    }
    if (s._wingChatCd) {
      for (const k of Object.keys(s._wingChatCd)) {
        s._wingChatCd[k] -= dt;
        if (s._wingChatCd[k] <= 0) delete s._wingChatCd[k];
      }
    }
  },
  drawWingChatHUD(g) {
    if (HEADLESS) return;
    const s = this.state, ch = s && s._wingChat;
    if (!ch || s.docked || s.onPlanet) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    // Above the quest tracker (itself above SURVEY) — under ship, clear of tools.
    const gb = this.gameButtons && this.gameButtons();
    const qbox = (gb && gb.quest) || { x: 10, y: CONFIG.H - 218, w: 168, h: 40 };
    const maxW = Math.min(Math.max(qbox.w + 40, 220), CONFIG.W - 20);
    const x = qbox.x;
    g.font = `${Math.max(8, 9 * k) | 0}px monospace`;
    const words = (ch.name + ": " + ch.text).split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (g.measureText(t).width > maxW - 14 && cur) { lines.push(cur); cur = w; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    const lineH = 12 * k;
    const boxH = 10 * k + lines.length * lineH;
    const y = qbox.y - boxH - 6;
    const fade = Math.max(0.35, 1 - (ch.age || 0) / (ch.life || 7));
    g.globalAlpha = fade;
    g.fillStyle = "rgba(8,12,20,0.9)";
    g.strokeStyle = ch.col || "#ffd27a";
    g.lineWidth = 1.2;
    g.beginPath(); g.roundRect(x, y, maxW, boxH, 6); g.fill(); g.stroke();
    g.fillStyle = ch.col || "#ffd27a";
    g.textAlign = "left"; g.textBaseline = "top";
    for (let i = 0; i < lines.length; i++)
      g.fillText(lines[i], x + 7, y + 5 + i * lineH);
    g.globalAlpha = 1;
    g.textBaseline = "alphabetic";
  },
  drawTutorObjectives(g) {
    if (HEADLESS) return;
    const s = this.state, z = s.cam.zoom;
    const q = this.activeQuest && this.activeQuest();
    // QUEST START rendezvous buoy (before survey marks)
    if (q && (q.action === "special_scout" || q.action === "special_end")
        && q.phase === "rendezvous" && q.rendezvous) {
      const rv = q.rendezvous, p = this.SF(rv.x, rv.y);
      const pw = 0.5 + 0.5 * Math.sin((s.t || 0) * 3.2);
      const R = Math.max(16, 28 * z);
      g.strokeStyle = `rgba(87,230,255,${0.55 + 0.4 * pw})`; g.lineWidth = 2.2;
      g.beginPath(); g.arc(p.x, p.y, R + 6 * pw, 0, TAU); g.stroke();
      g.fillStyle = "rgba(87,230,255,0.2)";
      g.beginPath(); g.arc(p.x, p.y, R * 0.45, 0, TAU); g.fill();
      g.font = `bold ${Math.max(8, 10 * z) | 0}px monospace`;
      g.textAlign = "center"; g.fillStyle = "#57e6ff";
      g.fillText("◆ QUEST START", p.x, p.y - R - 10);
      g.font = `${Math.max(7, 8 * z) | 0}px monospace`;
      g.fillStyle = "#ffd27a";
      g.fillText("Form up on " + ((s.tutorWing && s.tutorWing.name) || "WING"), p.x, p.y + R + 12);
      g.textAlign = "left";
    }
    const list = s.tutorObjectives;
    if (!list || !list.length) return;
    for (const o of list) {
      if (o.done) continue;
      // Hide survey bodies until the wing job is actually rolling
      if (q && q.phase === "rendezvous") continue;
      const p = this.SF(o.x, o.y);
      const W = Math.max(28, (o.r || 90) * 1.15 * z);
      if (!o.pic || !o.pic.draw(g, p.x, p.y)) {   // siteFrame paints it
        g.fillStyle = o.kind === "artifact" ? "#b78aff" : (o.kind === "wreck" ? "#8a8f98" : "#c9784a");
        g.beginPath(); g.ellipse(p.x, p.y, W * 0.45, W * 0.32, o.rot || 0, 0, TAU); g.fill();
      }
      if (q && (q.action === "special_scout" || q.action === "special_end")
          && q.phase === "escort" && (q.wpIndex | 0) === o.wpIndex) {
        const pw = 0.5 + 0.5 * Math.sin((s.t || 0) * 3);
        g.strokeStyle = `rgba(255,210,74,${0.4 + 0.45 * pw})`;
        g.lineWidth = 2;
        g.beginPath(); g.arc(p.x, p.y, W * 0.62 + 4 * pw, 0, TAU); g.stroke();
        g.font = `bold ${Math.max(8, 9 * z) | 0}px monospace`;
        g.textAlign = "center"; g.fillStyle = "#ffd27a";
        g.fillText(o.label || "SCAN", p.x, p.y - W * 0.55 - 8);
        g.textAlign = "left";
      }
    }
  },
  // SCAN button hook — start a sensor lock on the active survey body if in range.
  // Reach is generous (body radius + active scan range) so the button reads as hot.
  tryTutorObjectiveScan() {
    const s = this.state;
    const q = this.activeQuest();
    if (!q || q.kind !== "tutor") return false;
    if (q.action !== "special_scout" && q.action !== "special_end") return false;
    if (q.phase !== "escort" || q.survived || q.trapSprung) return false;
    const wp = q.waypoints && q.waypoints[q.wpIndex];
    if (!wp || wp.done) return false;
    const reach = this._tutorScanReach(wp);
    if (this.dist(s.x, s.y, wp.x, wp.y) > reach) {
      this.wingChatCd("scan_far", "Get closer to the " + (wp.kindLabel || "mark") + " before you hit SCAN.", "#ffb45e", 4);
      return false;
    }
    if (q.scanning || q.scanArmed) {
      this.wingChatCd("scan_busy", "Already sweeping — hold still.", "#ffb45e", 3);
      return true;
    }
    q.scanArmed = true;
    q.scanning = true;
    q.scanT = 0;
    if (typeof sfx === "function") sfx("grab");
    if (typeof toast === "function") toast("⊕ SCAN — locking " + (wp.label || "target") + "…", "#ff8a3c", 1.8);
    this.wingChat("scan_start_" + (wp.kind || "x"), this._tutorScanStartLine(wp));
    // Hostile response: sensors light them up — they warp in and attack mid-sweep.
    // Last scout mark is the run-home beat — no extra wave.
    const last = q.waypoints && (q.wpIndex | 0) >= q.waypoints.length - 1;
    if (!(q.action === "special_scout" && last)) this._spawnMarkSkirmish(q, wp);
    return true;
  },
  _tutorScanReach(wp) {
    const base = (wp && wp.r) || 90;
    const scan = (this.activeScanRange && this.activeScanRange())
      || ((this.state && this.state.derived && this.state.derived.scanRange) || 1250);
    // Body + most of combat scan range — you don't need to kiss the rock
    return base + Math.min(720, scan * 0.55);
  },
  // Small attack wave when a survey mark is scanned — with warp-in FX.
  _spawnMarkSkirmish(q, wp) {
    const s = this.state;
    if (!q || !wp || wp.skirmishSpawned) return;
    wp.skirmishSpawned = true;
    const fac = s.playerFaction === "vex" ? "krag" : (s.playerFaction === "krag" ? "vex" : "krag");
    const idx = q.wpIndex | 0;
    const n = idx === 0 ? 2 : 2 + ((rnd() * 2) | 0); // first mark 2 hulls; later 2–3
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.4;
      const d = 420 + rnd() * 280;
      const x = wp.x + Math.cos(a) * d, y = wp.y + Math.sin(a) * d;
      try {
        // Rare raider lead — not an elite carrier. Starter + wing can actually kill it.
        const ship = ForgeFaction.generateAlienShip(fac, i === 0 ? "rare" : "normal",
          { rng: rnd, x, y, role: "fighter", groupId: "tutor_skirmish_" + q.id + "_" + idx, orbitRadius: 200 });
        ship._tutorSkirmish = true;
        ship._questId = q.id;
        ship._warpIn = { t: 0, dur: 0.85 + rnd() * 0.25 };
        ship.aggro = true;
        ship.state = "IDLE"; // held until warp finishes (updateAliens flips to COMBAT)
        s.aliens.push(ship);
      } catch (e) { /* soft — headless / missing faction kit */ }
    }
    if (typeof toast === "function")
      toast("△ CONTACTS WARPING IN", "#ff8a8a", 2.2);
    if (this.radioSay)
      this.radioSay("traffic", "Traffic — unregistered burn signatures on the mark. Weapons free.", "#ff8a8a");
    this.wingChatCd("skirmish_" + idx,
      "They felt the sweep. I am on your wing — we take them together.", "#ff6b6b", 10);
  },
  _tutorScanStartLine(wp) {
    const k = (wp && wp.kind) || "rock";
    if (k === "artifact")
      return "Sensor window open. That is not Combine steel. Hold the lock — I want a clean read.";
    if (k === "wreck")
      return "Hull fragment on the scope. No beacon, no flag. Sweep it slow.";
    return "Mass signature is solid. Press and hold the window — ore bodies lie.";
  },
  _tutorScanDoneLine(wp) {
    const k = (wp && wp.kind) || "rock";
    // Lore/gossip — Skyrim companion style, keyed to what we just scanned
    if (k === "artifact")
      return "Ohh. This is what Voss wanted. Alien work — scrap to us, but the Ember Creed pays top dollar for the right glyph. He is collecting. File does not say for whom.";
    if (k === "wreck")
      return "Derelict is older than the dock paint. No Combine serial, no Dominion stamp. Either smugglers or something that never filed. Voss will want the flight deck number either way.";
    return "Ore mass logged. Grade is middling — not why we are out here. The survey is cover. Keep your eyes open for the next mark.";
  },
  _tutorApproachLine(wp) {
    const k = (wp && wp.kind) || "rock";
    if (k === "artifact") return "There — purple on the scope. Get in close and hit SCAN.";
    if (k === "wreck") return "Dead hull ahead. Match my vector. When you are on it, SCAN.";
    return "Rock field mark. Belly up to it and press SCAN — do not just fly past.";
  },
  _prepareHomeCrate(q, station) {
    const s = this.state;
    if (!q || !station) return;
    const a = 1.15, d = 1500;
    const x = station.pos.x + Math.cos(a) * d;
    const y = station.pos.y + Math.sin(a) * d;
    q.crateX = x; q.crateY = y; q.collected = false;
    q.homeX = station.pos.x; q.homeY = station.pos.y;
    q.rendezvous = { x, y, r: 240, label: "CRATE" };
    const wing = this._tutorWingName();
    q.description = `Meet ${wing} on the crate pin. Tractor the heavy body home and deposit it.`;
    if (this.makeJunkAt && this._spawnJunk) {
      const j = this.makeJunkAt(x, y, 0, null);
      j.key = "junk_crate"; j.r = 32; j.tutorCrate = true; j.active = true;
      j.vx = 0; j.vy = 0;
      this._spawnJunk(j);
    }
    this._spawnTutorWing(q, station);
    if (this.wingChat)
      this.wingChat("rendezvous", "Heavy crate on my pin. Tractor it. I will hold the lane.");
  },
  _spawnTutorWing(q, station) {
    const s = this.state;
    // Park on the QUEST START pin (rendezvous), not on the dock ring.
    const rv = q.rendezvous;
    let x, y, ang;
    if (rv) {
      x = rv.x; y = rv.y;
      ang = Math.atan2(rv.y - station.pos.y, rv.x - station.pos.x);
    } else {
      const a = rnd() * Math.PI * 2, dist = 700;
      x = station.pos.x + Math.cos(a) * dist;
      y = station.pos.y + Math.sin(a) * dist;
      ang = a;
    }
    s.tutorWing = {
      x, y, vx: 0, vy: 0,
      angle: ang,
      speed: 95,           // slower than a motivated player — followable
      r: 14,
      name: this._tutorWingName(),
      spriteKey: this._tutorWingSpriteKey(),
      questId: q.id,
      col: "#ffd27a",
      alive: true,
      parked: true,        // stays put until rendezvous completes
    };
    if (this.radioSay)
      this.radioSay("local", s.tutorWing.name + " holding at QUEST START — form up outside the berth.", "#ffd27a");
  },
  _clearTutorWing() {
    const s = this.state;
    if (s) { s.tutorWing = null; s.tutorObjectives = null; s._wingChat = null; }
  },
  // Move wing lead toward current waypoint; park during rendezvous.
  _tickTutorWing(q, dt) {
    const s = this.state, w = s.tutorWing;
    if (!w || !w.alive || !q) return;
    // Hold still on QUEST START until the player forms up.
    if (q.phase === "rendezvous" || w.parked) {
      if (q.rendezvous) { w.x = q.rendezvous.x; w.y = q.rendezvous.y; }
      w.vx = w.vy = 0;
      return;
    }
    w._gunCd = Math.max(0, (w._gunCd || 0) - dt);
    w._muzzleT = Math.max(0, (w._muzzleT || 0) - dt);
    if (q.phase === "escort") {
      const foe = this._tutorWingTarget(w, s);
      if (foe) { this._tutorWingEngage(w, foe, dt, s); return; }
    }
    let tx = q.homeX, ty = q.homeY;
    if (q.phase === "escort" && q.waypoints && q.waypoints[q.wpIndex]) {
      const wp = q.waypoints[q.wpIndex];
      tx = wp.x; ty = wp.y;
    } else if (q.phase === "flee" || q.phase === "ambush") {
      tx = q.homeX; ty = q.homeY;
      w.speed = 140;   // book it home
    }
    const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy) || 1;
    if (d > 40) {
      w.vx = (dx / d) * w.speed;
      w.vy = (dy / d) * w.speed;
      w.angle = Math.atan2(dy, dx);
      w.x += w.vx * dt; w.y += w.vy * dt;
    } else { w.vx = w.vy = 0; }
  },
  _tutorWingTarget(w, s) {
    let best = null, bd = 1600;
    for (let i = 0; i < (s.aliens || []).length; i++) {
      const a = s.aliens[i];
      if (!a || a.state === "DEAD" || a._warpIn) continue;
      if (!a._tutorSkirmish && !a.aggro) continue;
      const dd = this.dist(w.x, w.y, a.x, a.y);
      if (dd < bd) { bd = dd; best = a; }
    }
    return best;
  },
  _tutorWingEngage(w, foe, dt, s) {
    const dx = foe.x - w.x, dy = foe.y - w.y, d = Math.hypot(dx, dy) || 1;
    const hold = 240;
    const spd = (w.speed || 95) + 20;
    if (d > hold + 30) {
      w.vx = (dx / d) * spd; w.vy = (dy / d) * spd;
    } else if (d < hold - 40) {
      w.vx = -(dx / d) * spd * 0.6; w.vy = -(dy / d) * spd * 0.6;
    } else { w.vx *= 0.9; w.vy *= 0.9; }
    w.angle = Math.atan2(dy, dx);
    w.x += w.vx * dt; w.y += w.vy * dt;
    w._gunCd = w._gunCd || 0;
    if (d < 520 && w._gunCd <= 0) {
      w._gunCd = 0.42;
      const dmg = 12;
      ForgeCombat.applyDamage(foe, dmg, dmg, dmg);
      burst(foe.x, foe.y, w.col || "#ffd27a", 5);
      w._muzzleT = 0.16;
      if (this.pushCombatFx)
        this.pushCombatFx({ kind: "beam", x: w.x, y: w.y, x1: foe.x, y1: foe.y, color: "#ffd27a", life: 0.16 });
      if (foe.hp && foe.hp.hull <= 0 && this.onAlienKilled) this.onAlienKilled(foe);
    }
  },
  drawTutorWing(g) {
    if (HEADLESS) return;
    const s = this.state, w = s.tutorWing;
    if (!w || !w.alive) return;
    const z = s.cam.zoom, p = this.SF(w.x, w.y);
    const ang = w.angle != null ? w.angle : 0;
    const size = CONFIG.shipR * 4.6 * z;   // slightly smaller than player vulture
    const key = w.spriteKey || this._tutorWingSpriteKey();
    const model = FLIGHT.draw(g, w, p.x, p.y);
    if (!model && !ART.draw(g, key, p.x, p.y, size, ang)) {
      // Procedural fallback (headless / pre-load)
      g.save();
      g.translate(p.x, p.y);
      g.rotate(ang);
      g.fillStyle = w.col || "#c9784a";
      g.beginPath();
      g.moveTo(12 * z, 0); g.lineTo(-10 * z, 7 * z); g.lineTo(-6 * z, 0); g.lineTo(-10 * z, -7 * z);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,210,74,0.85)"; g.lineWidth = 1.2;
      g.stroke();
      g.restore();
    }
    // Soft ally ring + nameplate
    g.strokeStyle = "rgba(255,210,74,0.55)"; g.lineWidth = 1.2;
    g.beginPath(); g.arc(p.x, p.y, Math.max(10, 14 * z), 0, TAU); g.stroke();
    g.font = `bold ${Math.max(8, 9 * z) | 0}px monospace`; g.textAlign = "center";
    g.fillStyle = "#ffd27a";
    g.fillText("◆ " + (w.name || "WING"), p.x, p.y - Math.max(16, 18 * z));
    g.textAlign = "left";
    if ((w._muzzleT || 0) > 0 && !model) {
      const hx = Math.cos(ang) * 14 * z, hy = Math.sin(ang) * 14 * z;
      g.fillStyle = `rgba(255,210,122,${Math.min(1, w._muzzleT * 6)})`;
      g.beginPath(); g.arc(p.x + hx, p.y + hy, 4 * z, 0, TAU); g.fill();
    }
  },
  // Scripted no-win fleet — high tier, many hulls, tagged so we can cull them.
  // Staggered warp-in so the board floods with orange portals, not a teleport.
  _spawnNoWinAmbush(q) {
    const s = this.state;
    if (!q || q.ambushSpawned) return;
    q.ambushSpawned = true;
    q.phase = "ambush";
    const fac = s.playerFaction === "vex" ? "krag" : (s.playerFaction === "krag" ? "vex" : "krag");
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.2;
      const d = 700 + rnd() * 500;
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      try {
        const ship = ForgeFaction.generateAlienShip(fac, i < 2 ? "elite" : "normal",
          { rng: rnd, x, y, groupId: "tutor_ambush_" + q.id, orbitRadius: 280 });
        ship._tutorAmbush = true;
        ship._questId = q.id;
        ship._warpIn = { t: -i * 0.12, dur: 0.95 }; // staggered portals
        ship.aggro = true;
        ship.state = "IDLE";
        s.aliens.push(ship);
      } catch (e) { /* soft — headless / missing faction kit */ }
    }
    const wing = this._tutorWingName();
    if (typeof toast === "function")
      toast("AMBUSH — too many contacts. Break for home!", "#ff6b6b", 3.5);
    if (this.radioSay) {
      this.radioSay("dispatch", wing + " — Scopes full. We are not winning this. HOME. NOW.", "#ff6b6b");
      const who = this._mainContactInfo(s).name;
      this.radioSay("dispatch", who + " — Abort the survey. Bring the hull home.", "#ffd27a");
    }
    s._questWpKey = null;
  },
  _cullTutorAmbush(q) {
    const s = this.state;
    if (!s.aliens) return;
    s.aliens = s.aliens.filter(a => !(a._tutorAmbush && (!q || a._questId === q.id)));
  },
  // special_scout complete without merc wipe → close-call beat → Q7.
  _completeSpecialScout(q, how) {
    const s = this.state;
    if (!q || q.survived) return;
    q.survived = true;
    q.phase = "done";
    q.have = 1;
    this._cullTutorAmbush(q);
    this._clearTutorWing();
    if (s.quests) s.quests = s.quests.filter(x => x.id !== q.id);
    if (s.activeQuestId === q.id) s.activeQuestId = null;
    s._questWp = null; s._questWpKey = null;
    if (typeof toast === "function")
      toast(how === "death" ? "Recovered — report to your contact" : "Berth. Alive. That counts.", "#7bd88f", 3);
    // Advance ladder: grant refine_drone (next after special_scout).
    if (this.onboardQuestTurnedIn) this.onboardQuestTurnedIn(q);
    this.saveGame && this.saveGame();
  },
  // special_end → full catastrophe / merc restart.
  _completeSpecialEnd(q) {
    if (!q || q.trapSprung) return;
    q.trapSprung = true;
    q.phase = "sprung";
    this._cullTutorAmbush(q);
    this._clearTutorWing();
    if (this._onboardSeamTrap) this._onboardSeamTrap(q);
    else if (this._onboardCatastrophe) this._onboardCatastrophe();
  },
  // Death during special missions: scout = survive path; end = catastrophe.
  onTutorSpecialDeath() {
    const s = this.state;
    if (!s.quests) return false;
    for (const q of s.quests) {
      if (q.kind !== "tutor") continue;
      if (q.action === "special_scout" && (q.phase === "ambush" || q.phase === "flee" || q.phase === "escort")) {
        // Dying mid-escort before ambush still counts as the no-win lesson.
        if (q.phase === "escort" && !q.ambushSpawned) this._spawnNoWinAmbush(q);
        this._completeSpecialScout(q, "death");
        return true;
      }
      if (q.action === "special_end") {
        this._completeSpecialEnd(q);
        return true;
      }
    }
    return false;
  },
  // special_scout flee/ambush → dock at home (or the issuing station).
  // MUST be called from openDock: main.js returns early while s.docked, so
  // updateQuests never sees the berth and the quest only advanced on death.
  checkTutorSpecialDock() {
    const s = this.state;
    if (!s || !s.docked || !s.quests) return false;
    const home = this.homeStationObj && this.homeStationObj();
    for (const q of s.quests) {
      if (q.kind !== "tutor" || q.action !== "special_scout" || q.survived) continue;
      if (q.phase !== "flee" && q.phase !== "ambush") continue;
      const atIssuer = s.dockStationId == q.stationId;
      const atHome = !!(home && s.dockStationId == home.id);
      if (!atIssuer && !atHome) continue;
      this._completeSpecialScout(q, "dock");
      return true;
    }
    return false;
  },
  // Total refined bars on hand, across every bar type (drones.js DRONES.barTypes
  // is the authority on which ores refine) — Q7's "you have used the refinery" test.
  _tutorBarsHeld(s) {
    const bars = (s || this.state).refinedBars || {};
    let n = 0;
    for (const k in bars) n += bars[k] | 0;
    return n;
  },
  // "Has this save ever used the refinery?" — the latch set by
  // refineAllOre, or bars simply on hand right now.
  _tutorRefined(s) {
    return !!(this._vnSave().seen.onb_refined) || this._tutorBarsHeld(s) > 0;
  },
  // Refresh a STATE rung's counter from live state. q.have is a display mirror
  // for these (the world is the truth), so this is called from
  // questObjectiveDone/questProgressText rather than from a tick — see the
  // QUEST_TUTOR Q7-Q10 note on why a tick would read stale at a dock.
  _questTutorPoll(q) {
    const spec = QUEST_TUTOR[q.action];
    if (!spec || !spec.poll) return q.have || 0;
    q.have = Math.max(0, Math.min(q.need, spec.poll(this, this.state, q) | 0));
    return q.have;
  },
  // Delivery tap — economy.js depositTows hands over what just left the tow
  // chain as {junk, rocks, types:{<oreType>:n}}. Every held tutor quest whose
  // spec counts some of it advances; nothing else in the log is touched.
  // State rungs (Q7-Q10) carry no `count` and are skipped: they are polled.
  questTutorDeposit(hauled) {
    const s = this.state;
    if (!s.quests || !hauled) return;
    for (const q of s.quests) {
      if (q.kind !== "tutor" || (q.have || 0) >= q.need) continue;
      const spec = QUEST_TUTOR[q.action]; if (!spec || !spec.count) continue;
      const n = spec.count(hauled) | 0;
      if (n <= 0) continue;
      const prev = q.have || 0;
      q.have = Math.min(q.need, prev + n);
      toast(`⊚ ${q.have}/${q.need} ${spec.unit}`, "#57e6ff");
      // Milestone radio from the faction contact (haul stretch engagement)
      const who = this._mainContactInfo(s).name;
      if (prev === 0 && q.have > 0) {
        toast(who + " — First units counted. Keep the beam steady.", "#ffd27a", 2.2);
        if (this.radioSay) this.radioSay("dispatch", who + " — First units counted.", "#ffd27a");
      } else if (prev < (q.need / 2) && q.have >= (q.need / 2) && q.have < q.need) {
        toast(who + " — Halfway. Bring the rest before the ledger cools.", "#ffd27a", 2.2);
        if (this.radioSay) this.radioSay("dispatch", who + " — Halfway on the quota.", "#ffd27a");
      } else if (q.have >= q.need) {
        toast(who + " — Quota met. Dock when you are ready to settle.", "#7bd88f", 2.5);
        if (this.radioSay) this.radioSay("dispatch", who + " — Quota met. Come settle the ledger.", "#7bd88f");
      }
    }
  },

  // ---- lookups ------------------------------------------------------------
  activeQuest() {
    const s = this.state;
    return s.activeQuestId == null ? null : s.quests.find(q => q.id === s.activeQuestId) || null;
  },
  _questStation(q) { return ForgeWorld.getStations().find(x => x.id === q.stationId); },
  _questTierPos(t) {
    const e = t.type === "site" ? this.siteById(t.refId) : this.outpostById(t.refId);
    return e ? { x: e.x, y: e.y } : null;
  },
  _questCachePos(q) {   // deterministic drift point inside the target cell
    const r = this.regionGet(q.regionId);
    if (!r) return null;
    const rng = this._siteRng(this._siteHash(q.regionId * 31 + q.id * 7));
    return { x: r.cx + (rng() - 0.5) * 1400, y: r.cy + (rng() - 0.5) * 1400 };
  },
  _questSiteCachePos(q) {   // deterministic point inside the target SITE's debris field
    const t = this.siteById(q.siteId);
    if (!t) return null;
    const rng = this._siteRng(this._siteHash(q.id * 97 + (t.regionId || 0) * 13 + 5));
    const a = rng() * TAU, R = t.r || 120, d = R * 0.35 + rng() * R * 0.3;
    return this.siteFreePoint(t, t.x + Math.cos(a) * d, t.y + Math.sin(a) * d);
  },
  _questNodePos(q, nd) {   // a multi-tier node, positioned off the site anchor
    const t = this.siteById(q.siteId);
    return t ? this.siteFreePoint(t, t.x + nd.dx, t.y + nd.dy) : null;
  },
  // Where a spec-driven godo objective sits: a site (hold at the anchor, collect
  // at its cache point) or the target outpost. scan/defeat (non-spec) aim at the site.
  _questActionPos(q) {
    const spec = QUEST_GODO[q.action];
    if (spec && spec.tgt === "outpost") { const o = this.outpostById(q.outpostId); return o ? { x: o.x, y: o.y } : null; }
    if (spec && spec.mech === "collect") return this._questSiteCachePos(q);
    const t = this.siteById(q.siteId);
    return t ? { x: t.x, y: t.y } : null;
  },
  _outpostDefendersLeft(o) {
    if (!o || o.owner === "player") return 0;
    return o.streamed ? o._ships.filter(sh => sh.hp.hull > 0 && sh.state !== "DEAD").length
                      : o.guardRecs.filter(r => r.alive).length;
  },
  // Live defenders at THIS quest's target (site garrison or outpost garrison, plus
  // this quest's own boost layer) — drives the needClear gate + defeat objectives.
  _questTargetDefendersLeft(q) {
    const spec = QUEST_GODO[q.action];
    if (spec && spec.tgt === "outpost") {
      let n = this._outpostDefendersLeft(this.outpostById(q.outpostId));
      const recs = q.boosts && q.boosts[q.regionId];
      if (recs) n += (q._bShips && q._bShips[q.regionId])
        ? q._bShips[q.regionId].filter(sh => sh.hp.hull > 0 && sh.state !== "DEAD").length
        : recs.filter(r => r.alive).length;
      return n;
    }
    return this._questDefendersLeft(q);
  },
  _questOutpostLeaderAlive(q) {   // the garrison "commander" = guardRec/ship index 0
    const o = this.outpostById(q.outpostId);
    if (!o || o.owner === "player") return false;
    if (o.streamed) { const lead = o._ships.find(sh => sh._guardIdx === 0); return !!lead && lead.hp.hull > 0 && lead.state !== "DEAD"; }
    return !!(o.guardRecs[0] && o.guardRecs[0].alive);
  },
  _questNodeToast(q, nd) {
    toast("⊚ " + nd.label + " — " + q.nodes.filter(n => n.done).length + "/" + q.nodes.length, "#57e6ff"); sfx("grab");
  },

  // ---- objective state ----------------------------------------------------
  // live defenders at a "clear" target: site garrison (streamed ships when
  // present, else the persistent recs) + this quest's boost layer
  _questDefendersLeft(q) {
    const t = this.siteById(q.siteId);
    let n = 0;
    if (t) n += t.streamed
      ? t._ships.filter(sh => sh.hp.hull > 0 && sh.state !== "DEAD").length
      : t.guardRecs.filter(r => r.alive).length;
    if (t && q.turrets && this.siteStands(t)) n += Math.max(1, t.fight.parts.filter(p => p.turret && !p.dead).length);
    const recs = q.boosts && q.boosts[q.regionId];
    if (recs) n += (q._bShips && q._bShips[q.regionId])
      ? q._bShips[q.regionId].filter(sh => sh.hp.hull > 0 && sh.state !== "DEAD").length
      : recs.filter(r => r.alive).length;
    return n;
  },
  // Dev skip: CONFIG.debugQuestSkip or global DEBUG (G key / #debug hash).
  questSkipEnabled() {
    return !!(CONFIG && CONFIG.debugQuestSkip)
      || (typeof DEBUG !== "undefined" && !!DEBUG);
  },
  // Ready for turn-in UI / gate — real completion OR dev skip.
  questCanTurnIn(q) {
    if (!q) return false;
    if (this.questObjectiveDone(q)) return true;
    return this.questSkipEnabled();
  },
  questObjectiveDone(q) {
    if (q.kind === "hail") return !!q.collected && q.hailPhase === "done" && !q.shotClosed;
    if (q.kind === "tutor") {
      // Special missions complete in flight (dock/death/trap), not via have/need.
      if (q.action === "special_scout") return !!q.survived;
      if (q.action === "special_end") return false;
      const sp = QUEST_TUTOR[q.action];
      if (sp && sp.poll) return this._questTutorPoll(q) >= q.need;
      return (q.have || 0) >= q.need;
    }
    if (q.kind === "chain") return q.tiers.every(t => t.done);
    if (q.kind === "multi") return q.nodes.every(n => n.done);
    if (q.action === "scan") return q.scanT >= QUESTS.scanHold;
    if (q.action === "collect" || SITE_JOBS[q.action]) return !!q.collected;
    if (q.action === "defeat") return this._questDefendersLeft(q) === 0;
    const spec = QUEST_GODO[q.action];
    if (spec) {
      if (spec.mech === "hold") return q.holdT >= q.holdDur;
      if (spec.mech === "collect") return !!q.collected;
      if (spec.mech === "bounty") return !this._questOutpostLeaderAlive(q);
    }
    return false;
  },
  questProgressText(q) {
    if (q.kind === "hail") {
      if (q.shotClosed) return "channel closed — you shot first";
      if (q.hailPhase === "hail_mark") return "hail " + (q.hailName || "the marked hull");
      if (q.hailPhase === "retrieve") return q.collected ? "box aboard" : "recover the lane box";
      return q.collected ? "box aboard — dock to file" : "hail job";
    }
    if (q.kind === "tutor") {
      const sp = QUEST_TUTOR[q.action];
      if (sp && sp.poll) {
        this._questTutorPoll(q);
        if (sp.text) return sp.text(this, this.state, q);
      }
      return `${q.have || 0}/${q.need} ${sp ? sp.unit : "collected"}`;
    }
    if (q.kind === "chain") return `${q.tiers.filter(t => t.done).length}/${q.tiers.length} sensors placed`;
    if (q.kind === "multi") return `${q.nodes.filter(n => n.done).length}/${q.nodes.length} objectives done`;
    if (q.action === "scan") return `scan ${Math.round(Math.min(1, q.scanT / QUESTS.scanHold) * 100)}%`;
    if (q.action === "collect") return q.collected ? "cache aboard" : "cache adrift in " + this.regionLabel(this.regionGet(q.regionId));
    if (q.action === "defeat") return `${this._questDefendersLeft(q)} defenders left`;
    if (SITE_JOBS[q.action]) return SITE_JOBS[q.action].text(this, q);
    const spec = QUEST_GODO[q.action];
    if (spec) {
      if (spec.mech === "bounty") return this._questOutpostLeaderAlive(q) ? "commander at large" : "commander down";
      if (q.needClear) { const left = this._questTargetDefendersLeft(q); if (left > 0) return `${left} defenders left`; }
      if (spec.mech === "hold") return `holding ${Math.round(Math.min(1, q.holdT / q.holdDur) * 100)}%`;
      if (spec.mech === "collect") return q.collected ? "objective aboard" : "objective adrift in " + this.regionLabel(this.regionGet(q.regionId));
    }
    return "";
  },
  // where the nav waypoint should aim: the next objective, or home when ready
  _questObjectivePoint(q) {
    const s = this.state;
    if (this.questObjectiveDone(q)) {
      const st = this._questStation(q);
      return st ? { x: st.pos.x, y: st.pos.y } : null;
    }
    if (q.kind === "hail") {
      if (q.hailPhase === "retrieve" && q.cacheX != null) return { x: q.cacheX, y: q.cacheY };
      const mark = (this.state.hailShips || []).find(h => h.id === q.hailShipId || h.namedId === q.hailNamedId);
      if (mark) return { x: mark.x, y: mark.y };
    }
    // Tutor field rungs: point at real work, not the dock, until ready to turn in
    if (q.kind === "tutor") {
      // Special wing jobs: rendezvous → current mark → home while fleeing
      if (q.action === "special_scout" || q.action === "special_end") {
        if (q.phase === "rendezvous" && q.rendezvous)
          return { x: q.rendezvous.x, y: q.rendezvous.y };
        if (q.phase === "flee" || q.phase === "ambush")
          return { x: q.homeX, y: q.homeY };
        if (q.waypoints && q.waypoints[q.wpIndex])
          return { x: q.waypoints[q.wpIndex].x, y: q.waypoints[q.wpIndex].y };
      }
      if (q.action === "home_crate") {
        if (q.collected) {
          const st = this._questStation(q);
          return st ? { x: st.pos.x, y: st.pos.y } : null;
        }
        if (q.crateX != null) return { x: q.crateX, y: q.crateY };
        if (q.rendezvous) return { x: q.rendezvous.x, y: q.rendezvous.y };
      }
      if (q.action === "home_convoy") {
        const st = this._questStation(q);
        const flying = (s.playerFleet || []).find(d => d.role === "trade");
        if (flying) return { x: flying.x, y: flying.y };
        return st ? { x: st.pos.x, y: st.pos.y } : null;
      }
      if (q.action === "home_war" || q.action === "home_push" || q.action === "home_hold" || q.action === "invade_war") {
        const c = this.campaignDef && this.campaignDef();
        const rid = c && (q.action === "invade_war" ? c.targetId : c.homeId);
        if (rid && this.campaignNextOutpost) {
          const nxt = this.campaignNextOutpost(rid);
          if (nxt) return { x: nxt.x, y: nxt.y };
        }
      }
      // Graded haul: aim the nav pin at the guided ore mark near the home dock
      if (this.tutorOreForAction && this.tutorOreForAction(q.action)) {
        const fid = q.tutorFieldId;
        let f = fid && s.fields ? s.fields.find(x => x.id === fid) : null;
        if (!f && s.fields) f = s.fields.find(x => x.kind === "tutor");
        if (f) return { x: f.x, y: f.y };
      }
      if (q.action === "take_outpost") {
        let best = null, bd = Infinity;
        for (const o of (s.outposts || [])) {
          if (!o || o.owner === "player") continue;
          const d = this.dist(s.x, s.y, o.x, o.y);
          if (d < bd) { bd = d; best = { x: o.x, y: o.y }; }
        }
        if (best) return best;
      }
      if (q.action === "garrison_outpost") {
        for (const o of (s.outposts || [])) {
          if (o.owner === "player" && !(o.stationedDrones && o.stationedDrones.length))
            return { x: o.x, y: o.y };
        }
        const held = (s.outposts || []).find(o => o.owner === "player");
        if (held) return { x: held.x, y: held.y };
      }
      const st = this._questStation(q);
      return st ? { x: st.pos.x, y: st.pos.y } : null;
    }
    if (q.kind === "chain") {   // nearest incomplete tier
      let best = null, bd = Infinity;
      for (const t of q.tiers) {
        if (t.done) continue;
        const p = this._questTierPos(t);
        if (!p) continue;
        const d = this.dist(s.x, s.y, p.x, p.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }
    if (q.kind === "multi") {   // nearest incomplete tier of the dig
      let best = null, bd = Infinity;
      for (const nd of q.nodes) {
        if (nd.done) continue;
        const p = this._questNodePos(q, nd);
        if (!p) continue;
        const d = this.dist(s.x, s.y, p.x, p.y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }
    if (q.action === "collect") return this._questCachePos(q);
    if (SITE_JOBS[q.action]) { const p = SITE_JOBS[q.action].points(this, q)[0]; return { x: p.x, y: p.y }; }
    return this._questActionPos(q);
  },

  // ---- job providers (lounge: talk to people, one job per provider) --------
  // main    = tutor / story (faction contact)
  // station = berth merc ladder (STATION_FIXERS)
  // side    = free-roam merc pool (the roaming fixers)
  // open    = territory godo/chain/multi OR Phase 4 combat contract
  questProvider(q) {
    if (!q) return null;
    if (q.kind === "tutor" || q.kind === "story") return "main";
    if (q.kind === "merc") return (q.mercStationId != null) ? "station" : "side";
    if (q.kind === "godo" || q.kind === "chain" || q.kind === "multi") return "open";
    return "open";
  },
  heldQuestForProvider(provider, s) {
    s = s || this.state;
    return (s.quests || []).find(q => this.questProvider(q) === provider) || null;
  },
  openSlotBusy(s) {
    s = s || this.state;
    if (this.heldQuestForProvider("open", s)) return true;
    if ((s.contracts || []).length) return true;
    return false;
  },
  canAcceptQuestProvider(q, s) {
    s = s || this.state;
    const p = this.questProvider(q);
    if (!p) return { ok: false, reason: "unknown job" };
    if (p === "main") {
      if (this.heldQuestForProvider("main", s))
        return { ok: false, reason: "finish your main job first", provider: p };
      return { ok: true, provider: p };
    }
    if (p === "open") {
      if (this.openSlotBusy(s))
        return { ok: false, reason: "you already have open-bay work — finish or drop it", provider: p };
      return { ok: true, provider: p };
    }
    // station / side
    if (this.heldQuestForProvider(p, s)) {
      const who = p === "station" ? "the station fixer" : "your side contact";
      return { ok: false, reason: "already on a job with " + who + " — finish or drop it", provider: p };
    }
    return { ok: true, provider: p };
  },

  // ---- accept / abandon / turn in (provider slots; track one) ------------------
  // act1: false for the job a prologue hands over: Act 1 is the cutscene for the first
  // quest the PLAYER chooses and must not stack on the prologue that just closed.
  acceptQuest(q, { act1 = true } = {}) {
    const s = this.state;
    if (!this._mercEscortOk(q)) return false;
    if (!q || q.status !== "offer") return false;
    const gate = this.canAcceptQuestProvider(q, s);
    if (!gate.ok) {
      if (typeof toast === "function") toast(gate.reason, "#ff5060");
      if (typeof sfx === "function") sfx("warn");
      return false;
    }
    const board = s.stationQuests[q.stationId];
    if (board) { const i = board.indexOf(q); if (i >= 0) board.splice(i, 1); }
    q.status = "held";
    q.turrets = true;   // clear means the turrets too; jobs taken before 1.1 count the guards only
    s.quests.push(q);
    // MAIN always tracks; others auto-track only if nothing is tracked
    if (gate.provider === "main" || s.activeQuestId == null) this.setActiveQuest(q.id);
    toast("QUEST ACCEPTED: " + q.title, "#57d1c9"); sfx("buy");
    if (act1) this._vnMaybeAct1();
    return true;
  },
  abandonQuest(q) {
    const s = this.state, i = s.quests.indexOf(q);
    if (i < 0) return false;
    this._questDespawnBoost(q); if (SITE_JOBS[q.action]) SITE_JOBS[q.action].end(this, q);
    s.quests.splice(i, 1);
    if (s.activeQuestId === q.id) this.setActiveQuest(null);
    toast("QUEST ABANDONED: " + q.title, "#ff5060"); sfx("warn");
    return true;
  },
  turnInQuest(q) {
    const s = this.state;
    if (!q || !s.quests.includes(q)) return false;
    const skip = this.questSkipEnabled();
    // Special missions: normal play completes in flight; debug skip forces them.
    if (q.kind === "tutor" && q.action === "special_scout") {
      if (!skip && !q.survived) { toast("complete the wing survey in flight"); sfx("warn"); return false; }
      if (skip && !q.survived) {
        if (typeof toast === "function") toast("DEBUG: force scout complete", "#ffd24a", 2);
        this._completeSpecialScout(q, "debug");
        return true;
      }
      // Already survived — fall through to normal turn-in bookkeeping if still held
    }
    if (q.kind === "tutor" && q.action === "special_end") {
      if (!skip) { toast("complete the relay job in flight"); sfx("warn"); return false; }
      if (typeof toast === "function") toast("DEBUG: force end trap", "#ffd24a", 2);
      this._completeSpecialEnd(q);
      return true;
    }
    if (!this.questObjectiveDone(q) && !skip) {
      toast("quest objectives not complete"); sfx("warn"); return false;
    }
    if (!s.docked || s.dockStationId !== q.stationId) {
      // Dev skip: still require a dock so the lounge button path stays honest,
      // but allow turn-in at ANY station (not only the issuer) for speed.
      if (!(skip && s.docked)) {
        const st = this._questStation(q);
        toast("turn in at " + (st ? st.name : "the issuing station")); sfx("warn"); return false;
      }
    }
    if (skip && !this.questObjectiveDone(q) && typeof toast === "function")
      toast("DEBUG: skip objectives — " + (q.title || q.action || "quest"), "#ffd24a", 1.8);
    this._questDespawnBoost(q); if (SITE_JOBS[q.action]) SITE_JOBS[q.action].end(this, q);
    s.quests.splice(s.quests.indexOf(q), 1);
    if (s.activeQuestId === q.id) this.setActiveQuest(null);
    s.credits += q.reward;
    GAME.addXpFromCredits(q.reward, SKILLS.questMult);   // XP: doing quests (bonus multiplier)
    this.gainRep("delivery");
    toast(`+${q.reward}cr — ${q.title}`, "#ffd24a"); sfx("sell");
    this.checkWin();
    // onboarding ladder: hand over the next step (game/onboarding.js). Soft hook
    // so quests.js stays loadable without the onboarding module.
    if (q.kind === "tutor" && this.onboardQuestTurnedIn) this.onboardQuestTurnedIn(q);
    // story quest chain: advance companion beats + grant next mission (game/story_quests.js).
    if (q.kind === "story" && this.storyQuestTurnedIn) this.storyQuestTurnedIn(q);
    // mercenary contract pool: mark spec complete + refresh next dock (game/merc_quests.js).
    if (q.kind === "merc" && this.mercQuestTurnedIn) this.mercQuestTurnedIn(q);
    return true;
  },
  setActiveQuest(id) {   // null untracks; the sync below re-aims (or clears) the waypoint
    const s = this.state;
    s.activeQuestId = id == null ? null : id;
    s._questWpKey = null;   // force a fresh aim even if the objective is unchanged
    const active = this.activeQuest();
    this._questBoostTick(active);      // despawn the previous quest's extra defenders now
    this._questWaypointSync(active);
  },

  // Special wing missions: rendezvous → approach body → SCAN → next mark.
  _tickSpecialMission(q, dt) {
    const s = this.state;
    if (!q || q.survived || q.trapSprung) return;
    this._tickTutorWing(q, dt);
    this.updateWingChat(dt);
    const hold = q.scanHold || QUESTS.scanHold || 3;
    const wing = (s.tutorWing && s.tutorWing.name) || this._tutorWingName();

    // ---- form up on QUEST START (wing parked near dock) ----
    if (q.phase === "rendezvous") {
      const rv = q.rendezvous;
      if (!rv) { q.phase = "escort"; if (s.tutorWing) s.tutorWing.parked = false; return; }
      const near = this.dist(s.x, s.y, rv.x, rv.y) < (rv.r || 200);
      q.nearObj = near;
      if (near) {
        q.phase = "escort";
        q.wpIndex = 0;
        if (s.tutorWing) s.tutorWing.parked = false;
        s._questWpKey = null;
        if (typeof sfx === "function") sfx("grab");
        this.wingChat("formup",
          "Good. You made it. Stick on my six — first mark is live. When we arrive, you press SCAN.");
        if (typeof toast === "function")
          toast("Wing formed — follow " + wing, "#ffd27a", 2.2);
      } else {
        this.wingChatCd("wait_start",
          "Still holding QUEST START outside the berth. Undock and form up on me.",
          "#ffd27a", 14);
      }
      return;
    }

    if (q.phase === "escort" && q.waypoints) {
      const wp = q.waypoints[q.wpIndex];
      if (!wp) {
        this._specialAllMarksDone(q);
        return;
      }
      const reach = this._tutorScanReach(wp);
      const near = this.dist(s.x, s.y, wp.x, wp.y) < reach;
      q.nearObj = near && !wp.done;

      if (near && !wp.done) {
        this.wingChatCd("approach_" + q.wpIndex, this._tutorApproachLine(wp), "#ffd27a", 20);
      }

      // Scan only advances after the player armed it with the SCAN button.
      // Grace: once armed, allow a slightly larger bubble so jostling mid-fight
      // doesn't cancel a 90%-complete sweep.
      const holdReach = reach * 1.2;
      const stillNear = this.dist(s.x, s.y, wp.x, wp.y) < holdReach;
      if (q.scanArmed && stillNear && !wp.done) {
        q.scanning = true;
        q.scanT = Math.min(hold, (q.scanT || 0) + dt);
        if (q.scanT >= hold) {
          this._finishTutorMark(q, wp, wing);
        }
      } else if (q.scanArmed && !stillNear) {
        // Left the bubble — drop the lock
        q.scanArmed = false;
        q.scanning = false;
        q.scanT = 0;
        this.wingChatCd("scan_lost", "Lock broken. Get back on the " + (wp.kindLabel || "mark") + " and SCAN again.", "#ff8a8a", 5);
      } else if (!q.scanArmed) {
        q.scanning = false;
      }

      // Ambient gossip while traveling between marks
      if (!near && !q.scanning && (q.wpIndex | 0) > 0)
        this.wingChatCd("travel_" + q.wpIndex,
          "Lane gossip: Combine dock clerks are taking side chits for Ember Creed crates. Voss pretends not to hear. That is how he stays Dockmaster.",
          "#ffb45e", 28);

    } else if (q.phase === "flee" || q.phase === "ambush") {
      if (q.action === "special_scout") {
        // Docked completion is handled by checkTutorSpecialDock (openDock) —
        // this branch never runs while berthing (update early-returns).
        if (s.docked && this.checkTutorSpecialDock) {
          this.checkTutorSpecialDock();
          return;
        }
        this.wingChatCd("flee_line", "Do not fight the board — RUN. Dock is the only win condition.", "#ff6b6b", 10);
        const home = this.homeStationObj();
        const hx = (home && home.pos) ? home.pos.x : q.homeX;
        const hy = (home && home.pos) ? home.pos.y : q.homeY;
        if (this.dist(s.x, s.y, hx, hy) < (CONFIG.dockR || 160) * 1.2 && s.atStation && !q._nearHomeToast) {
          q._nearHomeToast = true;
          if (typeof toast === "function") toast("Dock — get inside", "#7bd88f", 2);
          this.wingChat("home", "Berth lights. Get us in.");
        }
      } else if (q.action === "special_end") {
        q._ambushT = (q._ambushT || 0) + dt;
        const away = this.dist(s.x, s.y, q.homeX, q.homeY);
        if (q._ambushT > 18 || away > ((CONFIG.sectorSize || 4000) * 1.4))
          this._completeSpecialEnd(q);
      }
    }
  },
  _finishTutorMark(q, wp, wing) {
    const s = this.state;
    wp.done = true;
    q.scanT = 0;
    q.scanning = false;
    q.scanArmed = false;
    q.nearObj = false;
    // Sync objective visual
    if (s.tutorObjectives) {
      const o = s.tutorObjectives.find(x => x.wpIndex === (q.wpIndex | 0) && x.questId === q.id);
      if (o) o.done = true;
    }
    if (typeof toast === "function")
      toast("⊚ " + (wp.label || "mark") + " logged", "#57e6ff", 2.2);
    if (typeof sfx === "function") sfx("sell");
    this.wingChat("done_" + (wp.kind || q.wpIndex), this._tutorScanDoneLine(wp));
    q.wpIndex = (q.wpIndex | 0) + 1;
    s._questWpKey = null;
    if (q.wpIndex >= q.waypoints.length) {
      this._specialAllMarksDone(q);
    } else {
      const next = q.waypoints[q.wpIndex];
      this.wingChatCd("next_" + q.wpIndex,
        "Mark solid. Next pin — " + (next.kindLabel || next.label || "follow me") + ".",
        "#ffd27a", 8);
    }
  },
  _specialAllMarksDone(q) {
    const s = this.state;
    s._questWpKey = null;
    if (q.action === "special_scout") {
      this._spawnNoWinAmbush(q);
      q.phase = "flee";
      this.wingChat("ambush", "Scopes full — that is not a survey party. We are the cargo. HOME. NOW.");
    } else {
      this._spawnNoWinAmbush(q);
      q.phase = "ambush";
      q._ambushT = 0;
      this.wingChat("end_ambush", "Relay was never empty. Hold what you can — or die trying.");
    }
  },

  // ---- per-frame tick (flight only — main.js update, after contracts) -----
  updateQuests(dt) {
    const s = this.state;
    if (!s.quests) return;
    for (const q of s.quests) {
      // objective progress advances for EVERY held quest; only the active one
      // steers the waypoint + defender boost below
      if (q.kind === "chain") {
        for (const t of q.tiers) {
          if (t.done) continue;
          const p = this._questTierPos(t);
          if (!p) continue;
          if (this.dist(s.x, s.y, p.x, p.y) < QUESTS.sensorR) {
            t.done = true;
            const nDone = q.tiers.filter(x => x.done).length;
            toast(`⊚ sensor placed — ${this.regionLabel(this.regionGet(t.regionId))} (${nDone}/${q.tiers.length})`, "#57e6ff"); sfx("grab");
          }
        }
      } else if (q.kind === "multi") {
        const site = this.siteById(q.siteId);
        for (const nd of q.nodes) {
          if (nd.done) continue;
          if (nd.action === "defeat") {
            if (this._questDefendersLeft(q) === 0) { nd.done = true; this._questNodeToast(q, nd); }
          } else if (site) {
            const p = this._questNodePos(q, nd);
            if (this.dist(s.x, s.y, p.x, p.y) < (nd.r || QUESTS.collectR)) {
              if (nd.action === "collect") { nd.done = true; this._questNodeToast(q, nd); }
              else { nd.t = Math.min(nd.dur, (nd.t || 0) + dt);   // hold: breach the seal
                if (nd.t >= nd.dur) { nd.done = true; this._questNodeToast(q, nd); } }
            }
          }
        }
      } else if (q.kind === "tutor" && (q.action === "home_war" || q.action === "home_push"
          || q.action === "home_hold" || q.action === "invade_war")) {
        if (this.tickFactionCampaign) this.tickFactionCampaign(dt);
      } else if (q.kind === "tutor" && (q.action === "special_scout" || q.action === "special_end")
          && !q.survived && !q.trapSprung) {
        this._tickSpecialMission(q, dt);
      } else if (q.action === "scan" && q.scanT < QUESTS.scanHold) {
        // Hold near the site; active orange SCAN pulse speeds the channel.
        const t = this.siteById(q.siteId);
        const scanR = Math.max(QUESTS.scanR, (this.activeScanRange && this.activeScanRange() * 0.45) || 700);
        if (t && this.dist(s.x, s.y, t.x, t.y) < scanR) {
          const pulsing = !!(s.scanPulse);
          q.scanT = Math.min(QUESTS.scanHold, q.scanT + dt * (pulsing ? 1.6 : 1));
          if (q.scanT >= QUESTS.scanHold) { toast("⊚ survey complete", "#57e6ff"); sfx("grab"); }
        }
      } else if (q.action === "collect" && !q.collected) {
        const p = this._questCachePos(q);
        if (p && this.dist(s.x, s.y, p.x, p.y) < QUESTS.collectR) {
          q.collected = true; toast("+ supply cache recovered", "#ffd27a"); sfx("grab");
        }
      } else if (SITE_JOBS[q.action]) {
        if (!q.collected) SITE_JOBS[q.action].tick(this, q);
      } else if (QUEST_GODO[q.action]) {
        const spec = QUEST_GODO[q.action];
        const cleared = !q.needClear || this._questTargetDefendersLeft(q) === 0;
        if (spec.mech === "hold" && q.holdT < q.holdDur) {
          const p = this._questActionPos(q);
          if (p && cleared && this.dist(s.x, s.y, p.x, p.y) < q.holdR) {
            q.holdT = Math.min(q.holdDur, q.holdT + dt);
            if (q.holdT >= q.holdDur) { toast("⊚ objective secured", "#57e6ff"); sfx("grab"); }
          }
        } else if (spec.mech === "collect" && !q.collected) {
          const p = this._questActionPos(q);
          if (p && cleared && this.dist(s.x, s.y, p.x, p.y) < QUESTS.collectR) {
            q.collected = true; toast("+ objective recovered", "#ffd27a"); sfx("grab");
          }
        }
        // bounty: completion is derived from the commander's state, no tick needed
      }
      if (q.status === "held" && this.questObjectiveDone(q)) {
        q.status = "ready";
        const st = this._questStation(q);
        toast("QUEST READY: " + q.title + " — return to " + (st ? st.name : "the issuer"), "#7bd88f"); sfx("sell");
      }
    }
    this._questBoostTick(this.activeQuest());
    this._questMissionBeats(this.activeQuest());
    this._questWaypointSync(this.activeQuest());
  },

  // One-shot approach / clear radio for the active field job (engagement pass)
  _questMissionBeats(q) {
    if (!q || q.kind === "tutor") return;
    if (this.questObjectiveDone(q)) return;
    const s = this.state;
    q._beats = q._beats || {};
    const p = this._questObjectivePoint(q);
    if (!p) return;
    const d = this.dist(s.x, s.y, p.x, p.y);
    const approachR = Math.min(CONFIG.outpostGuardStreamR || 5200, 2800);
    if (!q._beats.approached && d < approachR) {
      q._beats.approached = true;
      let line = "On station — objective in range";
      if (q.kind === "merc" && q.mercStationId != null) {
        line = this._stationFixerInfo(q.mercStationId).name + " — You're on the mark. Work the site.";
      } else if (q.kind === "merc") {
        line = this._sideContactInfo(q).name + " — Site is live. Make it clean.";
      } else if (q.kind === "story") {
        line = this._mainContactInfo(s).name + " — Hold the line. Do not leave the mark unfinished.";
      } else {
        line = "DISPATCH — Marker locked. Complete the work.";
      }
      if (typeof toast === "function") toast(line, "#57e6ff", 3);
      if (this.radioQuestApproach) this.radioQuestApproach(q);
      else if (this.radioSay) this.radioSay("dispatch", line, "#57e6ff");
    }
    if (q.needClear && !q._beats.cleared) {
      if (this._questTargetDefendersLeft(q) === 0) {
        q._beats.cleared = true;
        if (typeof toast === "function") toast("Path clear — extract / hold position", "#7bd88f", 2.5);
        if (this.radioQuestClear) this.radioQuestClear(q);
      }
    }
  },

  // ---- quest-layer defenders (ACTIVE quest only) --------------------------
  // Boost targets: the godo site target, or every incomplete chain tier that
  // points at a hostile site/outpost. Player-owned outposts never boost.
  _questBoostAnchors(q) {
    const out = []; if (SITE_JOBS[q.action]) return out;   // their sites are strong enough
    const addSite = (siteId) => {
      const t = this.siteById(siteId);
      if (t) out.push({ regionId: t.regionId, x: t.x, y: t.y, groupId: t.id,
        faction: SITE_DEFS[t.type].guardFaction, tier: SITE_DEFS[t.type].guardTier });
    };
    const addOutpost = (o) => {
      if (o && o.owner !== "player") out.push({ regionId: o.regionId, x: o.x, y: o.y,
        groupId: o.id, faction: o.faction, tier: "normal" });
    };
    if ((q.kind === "godo" || q.kind === "story" || q.kind === "merc") && q.siteId) addSite(q.siteId);
    if ((q.kind === "godo" || q.kind === "story" || q.kind === "merc") && q.outpostId) addOutpost(this.outpostById(q.outpostId));
    if (q.kind === "multi" && q.siteId && !q.nodes.every(n => n.done)) addSite(q.siteId);
    if (q.kind === "chain") for (const t of q.tiers) {
      if (t.done) continue;
      if (t.type === "site") addSite(t.refId); else addOutpost(this.outpostById(t.refId));
    }
    return out;
  },
  _questBoostTick(active) {
    const s = this.state, streamR = CONFIG.outpostGuardStreamR;
    for (const q of s.quests) if (q !== active) this._questDespawnBoost(q);
    if (!active) return;
    const q = active, anchors = this._questBoostAnchors(q);
    q._bShips = q._bShips || {};
    // anchors that dropped out (tier placed, outpost captured) stand down now
    for (const rid of Object.keys(q._bShips).map(Number))
      if (!anchors.some(a => a.regionId === rid)) this._questBoostOut(q, rid);
    for (const a of anchors) {
      const rid = a.regionId, d = this.dist(s.x, s.y, a.x, a.y);
      if (q._bShips[rid]) {
        if (d > streamR + 1500) this._questBoostOut(q, rid);
        continue;
      }
      if (d > streamR) continue;
      // first approach mints the persistent recs: +1-2 extra defenders
      // (station-merc hard ranks may raise boostMin/Max on the quest object)
      if (!q.boosts[rid]) {
        const bMin = (q.boostMin != null) ? q.boostMin : QUESTS.boostMin;
        const bMax = (q.boostMax != null) ? q.boostMax : QUESTS.boostMax;
        const span = Math.max(0, bMax - bMin);
        const nB = bMin + (span ? (this._siteHash(q.id * 131 + rid) % (span + 1)) : 0);
        q.boosts[rid] = [];
        for (let i = 0; i < nB; i++) q.boosts[rid].push({ frac: 1, alive: true });
      }
      const recs = q.boosts[rid];
      if (!recs.some(r => r.alive)) continue;
      const ships = [], dl = getDangerLevel(a.x, a.y);
      for (let i = 0; i < recs.length; i++) {
        const rec = recs[i];
        if (!rec.alive) continue;
        const ship = ForgeFaction.generateAlienShip(a.faction, a.tier,
          { rng: rnd, x: a.x, y: a.y, groupId: a.groupId, orbitRadius: 260, danger: dl });
        applyDangerToShip(ship, dl);   // scale full pools first, then the saved frac
        const ang = i / recs.length * TAU + 2.1;
        ship.x = a.x + Math.cos(ang) * 320; ship.y = a.y + Math.sin(ang) * 320;
        ship.hp.shield *= rec.frac; ship.hp.armor *= rec.frac; ship.hp.hull *= rec.frac;
        ship._questId = q.id; ship._questRegion = rid; ship._qbIdx = i;
        s.aliens.push(ship); ships.push(ship);
      }
      if (ships.length) {
        q._bShips[rid] = ships;
        if (!q._beats) q._beats = {};
        if (!q._beats.boostToast) {
          q._beats.boostToast = true;
          if (typeof toast === "function") toast("Hostiles lighting up the site", "#ff8a8a", 2.5);
        }
      }
    }
  },
  _questBoostOut(q, rid) {   // write the fight back into the recs, cull the ships
    const s = this.state, recs = q.boosts[rid] || [], ships = (q._bShips && q._bShips[rid]) || [];
    for (const ship of ships) {
      const rec = recs[ship._qbIdx];
      if (!rec) continue;
      rec.frac = Math.max(0, ship.hp.hull / ship.hp.hullMax);
      rec.alive = ship.hp.hull > 0 && ship.state !== "DEAD";
    }
    s.aliens = s.aliens.filter(a => !(a._questId === q.id && a._questRegion === rid));
    if (q._bShips) delete q._bShips[rid];
  },
  _questDespawnBoost(q) {
    if (!q._bShips) return;
    for (const rid of Object.keys(q._bShips).map(Number)) this._questBoostOut(q, rid);
  },

  // ---- waypoint drive (the ONE nav waypoint belongs to the active quest) --
  // Re-aims only when the objective point changes, so main.js's "waypoint
  // reached" clear sticks until the quest moves the goalpost (next tier /
  // return leg) — no set/clear fight inside the arrival radius.
  _questWaypointSync(active) {
    const s = this.state;
    if (!active) {
      if (s._questWp) {   // untracked/finished → take the quest's waypoint down
        if (s.navWaypoint && s.navWaypoint.x === s._questWp.x && s.navWaypoint.y === s._questWp.y)
          s.navWaypoint = null;
        s._questWp = null; s._questWpKey = null;
      }
      return;
    }
    const p = this._questObjectivePoint(active);
    if (!p) return;
    const key = active.id + ":" + Math.round(p.x) + ":" + Math.round(p.y);
    if (s._questWpKey !== key) {
      s._questWpKey = key;
      s.navWaypoint = { x: p.x, y: p.y };
      s._questWp = { x: p.x, y: p.y };
    }
  },

  // ---- world overlay: pulsing reticle on the active quest's objectives ----
  drawQuestWorld(g) {
    if (HEADLESS) return;
    const s = this.state, q = this.activeQuest();
    if (!q || s.docked) return;
    const z = s.cam.zoom, viewR = Math.max(CONFIG.W, CONFIG.H) * 0.6 / z + 400;
    const pts = [];
    if (q.kind === "chain") {
      for (const t of q.tiers) {
        if (t.done) continue;
        const p = this._questTierPos(t);
        if (p) pts.push(p);
      }
    } else if (q.kind === "multi") {
      for (const nd of q.nodes) {
        if (nd.done) continue;
        const p = this._questNodePos(q, nd);
        if (p) pts.push(p);
      }
    } else if (!this.questObjectiveDone(q)) {
      if (SITE_JOBS[q.action]) pts.push(...SITE_JOBS[q.action].points(this, q)); else { const p = this._questObjectivePoint(q); if (p) pts.push(p); }
    }
    // escort: draw the mining drone the player is covering, orbiting the cluster
    if (q.kind === "godo" && q.action === "escort" && !this.questObjectiveDone(q)) {
      const t = this.siteById(q.siteId);
      if (t && this.dist(t.x, t.y, s.cam.x, s.cam.y) <= viewR) {
        const a = s.t * 0.8, dp = this.SF(t.x + Math.cos(a) * 90, t.y + Math.sin(a) * 90);
        if (!FLIGHT.draw(g, QUEST_MINER, dp.x, dp.y)) ART.draw(g, "drone_t0", dp.x, dp.y, 25 * z, a + Math.PI / 2);
        g.strokeStyle = "rgba(255,210,122,0.5)"; g.lineWidth = 1;
        g.beginPath(); g.arc(dp.x, dp.y, Math.max(6, 17 * z), 0, TAU); g.stroke();
      }
    }
    for (const w of pts) {
      if (this.dist(w.x, w.y, s.cam.x, s.cam.y) > viewR) continue;
      const p = this.SF(w.x, w.y), pw = 0.5 + 0.5 * Math.sin(s.t * 3);
      g.strokeStyle = `rgba(87,230,255,${0.45 + 0.4 * pw})`; g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, (26 + 6 * pw) * z, 0, TAU); g.stroke();
      g.font = `bold ${Math.max(8, 9 * z) | 0}px monospace`; g.textAlign = "center";
      g.fillStyle = "#57e6ff"; g.fillText((q._beats && q._beats.cleared) ? "◇ CLEAR" : (q._beats && q._beats.approached) ? "◇ HOLD" : "◇ OBJECTIVE", p.x, p.y - (36 + 6 * pw) * z);
      g.textAlign = "left";
    }
  },

  // ---- HUD: active-quest tracker (top-right, under the contract box) ------
  // The quest layer's only always-on readout. Everything else it shows is
  // world-space (drawQuestWorld's reticles, which need the objective on screen)
  // or dock-only (renderQuestsPanel), so without this the player's progress
  // lives entirely in transient toasts — a reload, or one missed toast, leaves
  // a tutor rung looking like it never counted. Shares the top-right column
  // with drawContractHUD, so it drops a row when a contract is also running.
  drawQuestHUD(g) {
    if (HEADLESS) return;
    const s = this.state, q = this.activeQuest();
    if (!q || s.docked) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    // Lower-left above SURVEY/SCAN/MAP — critical progress without covering tools.
    const gb = this.gameButtons && this.gameButtons();
    const box = (gb && gb.quest) || { x: 10, y: CONFIG.H - 218, w: 168, h: 40 };
    const x = box.x, y = box.y, w = box.w, h = box.h;
    const ready = this.questCanTurnIn(q);
    const skipReady = ready && !this.questObjectiveDone(q);
    const st = this._questStation(q);
    const maxW = w - 14;
    const clip = (t) => {
      if (g.measureText(t).width <= maxW) return t;
      while (t.length > 1 && g.measureText(t + "…").width > maxW) t = t.slice(0, -1);
      return t + "…";
    };
    g.fillStyle = "rgba(13,16,23,0.92)";
    g.strokeStyle = ready ? (skipReady ? "#ffd24a" : "#7bd88f") : "#57e6ff"; g.lineWidth = 1.2;
    g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
    g.textAlign = "left"; g.textBaseline = "middle";
    g.font = `bold ${Math.max(8, 9 * k) | 0}px monospace`;
    g.fillStyle = "#e8edf4";
    g.fillText(clip("◇ " + q.title), x + 8, y + 13);
    g.font = `${Math.max(7, 8 * k) | 0}px monospace`;
    g.fillStyle = ready ? (skipReady ? "#ffd24a" : "#7bd88f") : "#9aa7b8";
    g.fillText(clip(ready
      ? (skipReady ? "▸ DEBUG TURN IN · dock" : ("▸ TURN IN · " + (st ? st.name : "issuer")))
      : this.questProgressText(q)),
      x + 8, y + 28);
    g.textBaseline = "alphabetic";
  },

  // ---- persistence (whitelisted by game/save.js) --------------------------
  // Explicit field pick = the sanitizer: runtime _bShips (live ship refs)
  // never reach JSON, and a restored blob re-picks to drop stale keys.
  _serializeQuest(q) {
    return { id: q.id, kind: q.kind, action: q.action || null,
      stationId: q.stationId, territory: q.territory,
      title: q.title, description: q.description, difficulty: q.difficulty, reward: q.reward,
      regionId: q.regionId != null ? q.regionId : null, siteId: q.siteId || null,
      outpostId: q.outpostId || null,
      scanT: +q.scanT || 0, collected: !!q.collected,
      holdT: +q.holdT || 0, holdR: q.holdR != null ? q.holdR : null,
      holdDur: q.holdDur != null ? q.holdDur : null, needClear: !!q.needClear, turrets: !!q.turrets,
      need: q.need != null ? q.need : null, have: +q.have || 0, base: +q.base || 0,
      // special_scout / special_end
      phase: q.phase || null,
      scanHold: q.scanHold != null ? +q.scanHold : null,
      wpIndex: q.wpIndex | 0,
      waypoints: Array.isArray(q.waypoints)
        ? q.waypoints.map(w => ({
          x: +w.x, y: +w.y, done: !!w.done, label: w.label || null,
          kind: w.kind || null, kindLabel: w.kindLabel || null,
          r: w.r != null ? +w.r : null, rot: w.rot != null ? +w.rot : null,
          skirmishSpawned: !!w.skirmishSpawned,
        }))
        : null,
      crateX: q.crateX != null ? +q.crateX : null, crateY: q.crateY != null ? +q.crateY : null,
      homeX: q.homeX != null ? +q.homeX : null, homeY: q.homeY != null ? +q.homeY : null,
      rendezvous: q.rendezvous ? { x: +q.rendezvous.x, y: +q.rendezvous.y, r: +q.rendezvous.r || 200, label: q.rendezvous.label || "QUEST START" } : null,
      ambushSpawned: !!q.ambushSpawned,
      survived: !!q.survived,
      trapSprung: !!q.trapSprung,
      tiers: Array.isArray(q.tiers)
        ? q.tiers.map(t => ({ regionId: t.regionId, type: t.type, refId: t.refId, done: !!t.done }))
        : null,
      nodes: Array.isArray(q.nodes)
        ? q.nodes.map(n => ({ action: n.action, dx: n.dx, dy: n.dy, r: n.r, dur: n.dur, done: !!n.done, t: +n.t || 0, label: n.label }))
        : null,
      boosts: q.boosts && typeof q.boosts === "object" ? q.boosts : {},
      status: q.status === "ready" ? "ready" : "held",
      mercSpecId: q.mercSpecId || null,
      mercStationId: q.mercStationId != null ? q.mercStationId : null,
      mercRank: q.mercRank || null,
      mercLootTier: q.mercLootTier || null,
      minEscortCap: q.minEscortCap || 0,
      boostMin: q.boostMin != null ? q.boostMin : null,
      boostMax: q.boostMax != null ? q.boostMax : null,
      hailShipId: q.hailShipId || null, hailNamedId: q.hailNamedId || null, hailName: q.hailName || null,
      hailPhase: q.hailPhase || null, hailFirst: !!q.hailFirst, shotClosed: !!q.shotClosed,
      cacheX: q.cacheX != null ? +q.cacheX : null, cacheY: q.cacheY != null ? +q.cacheY : null };
  },

  // ================= DOM: lounge contacts on #contractsPanel ====================
  // People-first Work tab: four providers (main/station/side/open) + Your work.
  // Shared onClick in wireContractsDOM routes data-qact / data-lact buttons.
  _jobProviderLabel(p) {
    return ({ main: "MAIN", station: "STATION", side: "SIDE", open: "OPEN" })[p] || p;
  },
  // The face of who gives work, as a square picture. Where the scenes show only a part of a wide painting (pos, zoom), that part.
  _jobPortrait(key) {
    const e = this._vnAssetEntry(key + "_neutral"), img = new Image(); if (!e) return img;
    if (e.zoom) img.onload = () => {
      img.onload = null; const [px, py] = e.pos.replace("center", "50%").split(" ").map(v => parseFloat(v) / 100), a = img.naturalHeight * 100 / parseFloat(e.zoom.split(" ")[1]);
      const c = document.createElement("canvas"); c.width = c.height = 192; c.getContext("2d").drawImage(img, (img.naturalWidth - a) * px, (img.naturalHeight - a) * py, a, a, 0, 0, 192, 192); img.src = c.toDataURL("image/jpeg", 0.9);
    };
    img.src = e.src; return img;
  },
  _mainContactInfo(s) {
    const fac = (s || this.state).playerFaction || "krag";
    const r = RESIDENT_TABLE.find(q => q.role === "contact" && q.faction === fac);
    return {
      provider: "main", name: r.name, title: "Dock Contact",
      color: "#ff9a5a",   // the main slot's own colour on the board; in talks it is r.color
      portraitKey: r.key,
      blurb: "Your main thread — promotions, the ladder, the next real job.",
    };
  },
  _stationFixerInfo(sid) {
    const r = STATION_FIXERS[sid];
    if (!r) return {
      provider: "station", name: "FIXER", title: "Station Fixer",
      color: "#c8a96e", portraitKey: "fixer_brek",
      blurb: "This berth's rank ladder. Ten rungs; finish them in order.",
    };
    return { provider: "station", name: r.name, title: r.title, color: r.color, portraitKey: r.key, blurb: r.blurb };
  },
  _sideContactInfo(offerOrHeld) {
    const r = RESIDENTS[this._mercNpcKey(offerOrHeld)];
    return {
      provider: "side", name: r ? r.name : "FIXER", title: "Roaming Fixer",
      color: r ? r.color : "#7ec8e3", portraitKey: r ? r.key : "harlan",
      blurb: r ? "Free-lane contracts. One at a time." : "Free-lane contracts. Redock after the tutorial.",
    };
  },
  _openContactInfo() {
    return {
      provider: "open", name: "DISPATCH", title: "Bay Contractor",
      color: "#9aa7b8", portraitKey: "station_clerk",
      blurb: "Generic territory runs and combat contracts. One open slot.",
    };
  },
  _boardOffers(sid, s) {
    s = s || this.state;
    return (s.stationQuests[sid] || []).filter(q => q.status === "offer");
  },
  _offerForProvider(provider, sid, s) {
    s = s || this.state;
    const offers = this._boardOffers(sid, s);
    if (provider === "station")
      return offers.find(q => q.kind === "merc" && q.mercStationId != null) || null;
    if (provider === "side")
      return offers.find(q => q.kind === "merc" && q.mercStationId == null) || null;
    if (provider === "open")
      return offers.find(q => q.kind === "godo" || q.kind === "chain" || q.kind === "multi") || null;
    return null;
  },
  _mainJobStatus(s) {
    s = s || this.state;
    const held = this.heldQuestForProvider("main", s);
    if (held) {
      const ready = this.questCanTurnIn(held);
      return { state: ready ? "turnin" : "progress", held, offer: null };
    }
    // Tutor/story grants are scripted — card is talk-only when nothing held
    const vn = this._vnSave ? this._vnSave() : null;
    const onbDone = !!(vn && vn.seen && vn.seen.onb_done);
    if (!onbDone) return { state: "available", held: null, offer: null, note: "Continue the hire ladder with your contact." };
    // Story may grant later; no open offer on board
    return { state: "idle", held: null, offer: null, note: "No main job right now — fly your side work." };
  },
  _providerStatus(provider, sid, s) {
    s = s || this.state;
    if (provider === "main") return this._mainJobStatus(s);
    if (provider === "open") {
      const heldQ = this.heldQuestForProvider("open", s);
      if (heldQ) {
        const ready = this.questCanTurnIn(heldQ);
        return { state: ready ? "turnin" : "progress", held: heldQ, offer: null, contract: null };
      }
      const c = (s.contracts || [])[0] || null;
      if (c) {
        return { state: c.status === "complete" ? "turnin" : "progress", held: null, offer: null, contract: c };
      }
      const offer = this._offerForProvider("open", sid, s);
      const cOff = ((s.stationContracts || {})[sid] || []).find(x => x.status === "available") || null;
      if (offer || cOff) return { state: "available", held: null, offer, contractOffer: cOff };
      return { state: "idle", held: null, offer: null, note: "Nothing on the bay wire — redock to refresh." };
    }
    const held = this.heldQuestForProvider(provider, s);
    if (held) {
      const ready = this.questCanTurnIn(held);
      return { state: ready ? "turnin" : "progress", held, offer: null };
    }
    const offer = this._offerForProvider(provider, sid, s);
    if (offer) return { state: "available", held: null, offer };
    const vn = this._vnSave ? this._vnSave() : null;
    if (provider === "side" || provider === "station") {
      if (!(vn && vn.seen && vn.seen.onb_done))
        return { state: "idle", held: null, offer: null, note: "Finish your first jobs on the main thread, then there is work here." };
    }
    return { state: "idle", held: null, offer: null, note: provider === "station" ? "No rank job right now." : "No free-lane job right now." };
  },
  _loungeChip(state) {
    return ({
      available: ["HAS WORK", "#9fd36a"],
      progress: ["IN PROGRESS", "#57e6ff"],
      turnin: ["TURN IN", "#ffd27a"],
      idle: ["NOTHING", "#5a6578"],
    })[state] || ["—", "#5a6578"];
  },
  renderQuestsPanel() {
    const ct = this._ctDOM(); if (!ct || !ct.qsHeld) return;
    const s = this.state, sid = s.dockStationId;
    const ui = this._loungeUI || (this._loungeUI = { sel: "main" });
    if (!ui.sel) ui.sel = "main";

    // ---- character strip ----
    const lounge = ct.lounge || ct.qsList; // prefer #ctLounge, fallback qsList
    const detail = ct.detail || ct.qsHeld; // prefer #ctDetail — we'll map in _ctDOM
    // Layout: qsList = lounge strip, qsHeld = detail+work when lounge markup present
    // With new markup: ct.lounge, ct.detail, ct.work
    const stripEl = ct.lounge || ct.qsList;
    const detailEl = ct.detail || null;
    const workEl = ct.work || ct.qsHeld;

    const contacts = [
      this._mainContactInfo(s),
      this._stationFixerInfo(sid),
      (() => {
        const st = this._providerStatus("side", sid, s);
        const src = st.held || st.offer;
        return this._sideContactInfo(src);
      })(),
      this._openContactInfo(),
    ];

    if (stripEl) {
      stripEl.innerHTML = "";
      stripEl.classList.add("ctLoungeStrip");
      for (const c of contacts) {
        const st = this._providerStatus(c.provider, sid, s);
        const [chip, chipCol] = this._loungeChip(st.state);
        const card = document.createElement("button");
        card.type = "button";
        card.className = "ctContact" + (ui.sel === c.provider ? " on" : "");
        card.dataset.lact = "select";
        card.dataset.provider = c.provider;
        card.style.borderColor = ui.sel === c.provider ? c.color : "";
        const face = document.createElement("div"); face.className = "ctFace";
        face.style.boxShadow = "inset 0 0 0 2px " + c.color;
        const img = this._jobPortrait(c.portraitKey);
        img.alt = c.name;
        img.onerror = function () { this.style.display = "none"; };
        face.appendChild(img);
        const nm = document.createElement("div"); nm.className = "ctContactName";
        nm.textContent = c.name; nm.style.color = c.color;
        const role = document.createElement("div"); role.className = "ctContactRole";
        role.textContent = this._jobProviderLabel(c.provider) + " · " + c.title;
        const badge = document.createElement("div"); badge.className = "ctContactBadge";
        badge.textContent = chip; badge.style.color = chipCol;
        card.appendChild(face); card.appendChild(nm); card.appendChild(role); card.appendChild(badge);
        stripEl.appendChild(card);
      }
    }

    // ---- detail for selected provider ----
    const targetDetail = detailEl || workEl;
    // If we have separate workEl and detailEl, detail is separate; else reuse workEl top
    if (detailEl) detailEl.innerHTML = "";
    if (workEl) workEl.innerHTML = "";

    const sel = ui.sel || "main";
    const info = contacts.find(c => c.provider === sel) || contacts[0];
    const st = this._providerStatus(sel, sid, s);
    const droot = detailEl || (() => {
      const box = document.createElement("div"); box.className = "ctDetailBox";
      if (workEl) workEl.appendChild(box);
      return box;
    })();
    if (detailEl) { /* droot is detailEl */ }

    const head = document.createElement("div"); head.className = "ctDetailHead";
    const hName = document.createElement("div"); hName.className = "ctDetailName";
    hName.textContent = info.name; hName.style.color = info.color;
    const hSub = document.createElement("div"); hSub.className = "ctDesc";
    hSub.textContent = info.title + " — " + (info.blurb || "");
    head.appendChild(hName); head.appendChild(hSub);
    droot.appendChild(head);

    // body: offer / held / idle
    const body = document.createElement("div"); body.className = "ctCard";
    if (st.held) {
      const q = st.held;
      const t = document.createElement("div"); t.className = "ctTitle"; t.textContent = q.title;
      const desc = document.createElement("div"); desc.className = "ctDesc"; desc.textContent = q.description || "";
      const meta = document.createElement("div"); meta.className = "ctMeta";
      meta.textContent = "◇ " + q.reward + "cr · " + this.questProgressText(q);
      body.appendChild(t); body.appendChild(desc); body.appendChild(meta);
    } else if (st.contract) {
      const c = st.contract;
      const t = document.createElement("div"); t.className = "ctTitle"; t.textContent = c.title;
      const desc = document.createElement("div"); desc.className = "ctDesc"; desc.textContent = c.description || "";
      const meta = document.createElement("div"); meta.className = "ctMeta";
      meta.textContent = "◇ " + c.reward + "cr · " + (this.contractProgressText ? this.contractProgressText(c) : c.status);
      body.appendChild(t); body.appendChild(desc); body.appendChild(meta);
    } else if (st.offer) {
      const q = st.offer;
      const t = document.createElement("div"); t.className = "ctTitle"; t.textContent = q.title;
      const desc = document.createElement("div"); desc.className = "ctDesc"; desc.textContent = q.description || "";
      const meta = document.createElement("div"); meta.className = "ctMeta";
      let metaTxt = "◇ " + q.reward + "cr" + (q.difficulty ? " · " + "⭐".repeat(q.difficulty) : "");
      if ((q.minEscortCap | 0) > 0 && typeof this.escortCap === "function") {
        const have = this.escortCap(), need = q.minEscortCap | 0;
        metaTxt += " · wing " + have + "/" + need;
        if (have < need) metaTxt += " (NEED UPGRADE)";
      }
      meta.textContent = metaTxt;
      body.appendChild(t); body.appendChild(desc); body.appendChild(meta);
    } else if (st.contractOffer) {
      const c = st.contractOffer;
      const t = document.createElement("div"); t.className = "ctTitle"; t.textContent = c.title;
      const desc = document.createElement("div"); desc.className = "ctDesc"; desc.textContent = c.description || "";
      const meta = document.createElement("div"); meta.className = "ctMeta";
      meta.textContent = "◇ " + c.reward + "cr · combat contract";
      body.appendChild(t); body.appendChild(desc); body.appendChild(meta);
    } else {
      const note = document.createElement("div"); note.className = "ghNote";
      note.textContent = st.note || "Nothing right now.";
      body.appendChild(note);
    }
    droot.appendChild(body);

    // actions
    const row = document.createElement("div"); row.className = "ctBtnRow";
    if (st.held) {
      const q = st.held;
      const isActive = s.activeQuestId === q.id;
      const tr = document.createElement("button"); tr.className = "ghBtn" + (isActive ? " go" : "");
      tr.textContent = isActive ? "◉ TRACKING — map waypoint" : "○ TRACK";
      tr.dataset.qact = "active"; tr.dataset.qid = String(q.id);
      row.appendChild(tr);
      const ready = this.questCanTurnIn(q);
      const skip = this.questSkipEnabled();
      // Dev skip: any dock works; otherwise must be the issuer.
      const here = q.stationId === sid || (skip && !!sid);
      const ti = document.createElement("button"); ti.className = "ghBtn";
      const stn = this._questStation(q);
      ti.textContent = ready
        ? (here
          ? ((skip && !this.questObjectiveDone(q) ? "DEBUG TURN IN ▸ " : "TURN IN ▸ +")
            + q.reward + "cr")
          : "turn in at " + (stn ? stn.name : "issuer"))
        : "IN PROGRESS";
      ti.disabled = !(ready && here);
      if (ready && here) ti.classList.add("go");
      ti.dataset.qact = "turnin"; ti.dataset.qid = String(q.id);
      row.appendChild(ti);
      const ab = document.createElement("button"); ab.className = "ghBtn ctAbandon";
      ab.textContent = "DROP JOB"; ab.dataset.qact = "abandon"; ab.dataset.qid = String(q.id);
      row.appendChild(ab);
    } else if (st.contract) {
      const c = st.contract;
      const here = c.stationId === sid;
      const ready = c.status === "complete" && here;
      const ti = document.createElement("button"); ti.className = "ghBtn";
      ti.textContent = c.status === "complete"
        ? (here ? "TURN IN ▸ +" + c.reward + "cr" : "turn in at issuer")
        : "IN PROGRESS";
      ti.disabled = !ready;
      if (ready) ti.classList.add("go");
      ti.dataset.act = "turnin";
      row.appendChild(ti);
      const ab = document.createElement("button"); ab.className = "ghBtn ctAbandon";
      ab.textContent = "DROP JOB"; ab.dataset.act = "abandon";
      row.appendChild(ab);
    } else if (st.offer) {
      const btn = document.createElement("button"); btn.className = "ghBtn go";
      btn.textContent = "TALK / TAKE JOB";
      btn.dataset.qact = "accept"; btn.dataset.qid = String(st.offer.id);
      row.appendChild(btn);
    } else if (st.contractOffer) {
      const btn = document.createElement("button"); btn.className = "ghBtn go";
      btn.textContent = "TALK / TAKE JOB";
      btn.dataset.act = "accept"; btn.dataset.cid = String(st.contractOffer.id);
      row.appendChild(btn);
    } else if (sel === "main" && st.state === "available") {
      const note = document.createElement("div"); note.className = "ghNote";
      note.textContent = "Your contact handles the main ladder in dialogue — check the dockmaster after hauls.";
      droot.appendChild(note);
    }
    if (row.childNodes.length) droot.appendChild(row);

    // Prefer quest offer over contract for open when both exist: show secondary take
    if (sel === "open" && st.offer && st.contractOffer && !st.held && !st.contract) {
      const row2 = document.createElement("div"); row2.className = "ctBtnRow";
      const btn2 = document.createElement("button"); btn2.className = "ghBtn";
      btn2.textContent = "OR COMBAT: " + st.contractOffer.title.slice(0, 28);
      btn2.dataset.act = "accept"; btn2.dataset.cid = String(st.contractOffer.id);
      row2.appendChild(btn2);
      droot.appendChild(row2);
    }

    // ---- Your work list ----
    const wroot = workEl;
    if (wroot) {
      // if detail was inlined into workEl, append section header
      const h2 = document.createElement("h2");
      h2.textContent = "Your work — TRACK sets the map waypoint";
      h2.style.marginTop = "12px";
      wroot.appendChild(h2);
      if (!s.quests.length && !(s.contracts || []).length) {
        const note = document.createElement("div"); note.className = "ghNote";
        note.textContent = "no jobs held — talk to someone above";
        wroot.appendChild(note);
      }
      for (const q of s.quests) {
        const isActive = s.activeQuestId === q.id;
        const card = this._ctCard(q);
        if (isActive) card.classList.add("qActive");
        const prov = this.questProvider(q);
        const tag = document.createElement("div"); tag.className = "ctMeta";
        tag.textContent = this._jobProviderLabel(prov) + (isActive ? " · TRACKING" : "");
        card.insertBefore(tag, card.firstChild);
        const brow = document.createElement("div"); brow.className = "ctBtnRow";
        const act = document.createElement("button"); act.className = "ghBtn" + (isActive ? " go" : "");
        act.textContent = isActive ? "◉ TRACKING" : "○ TRACK";
        act.dataset.qact = "active"; act.dataset.qid = String(q.id);
        brow.appendChild(act);
        const ready = this.questCanTurnIn(q);
        const skip = this.questSkipEnabled();
        const here = q.stationId === sid || (skip && !!sid);
        const ti = document.createElement("button"); ti.className = "ghBtn";
        const stn = this._questStation(q);
        ti.textContent = ready
          ? (here
            ? ((skip && !this.questObjectiveDone(q) ? "DEBUG TURN IN ▸ " : "TURN IN ▸ +") + q.reward + "cr")
            : "turn in at " + (stn ? stn.name : "issuer"))
          : this.questProgressText(q);
        ti.disabled = !(ready && here);
        if (ready && here) ti.classList.add("go");
        ti.dataset.qact = "turnin"; ti.dataset.qid = String(q.id);
        brow.appendChild(ti);
        card.appendChild(brow);
        wroot.appendChild(card);
      }
      if ((s.contracts || [])[0]) {
        const c = s.contracts[0];
        const card = this._ctCard(c, { active: true });
        const tag = document.createElement("div"); tag.className = "ctMeta";
        tag.textContent = "OPEN · COMBAT";
        card.insertBefore(tag, card.firstChild);
        wroot.appendChild(card);
      }
    }
  },
  questDomAct(btn) {
    const s = this.state, act = btn.dataset.qact;
    if (act === "select" || btn.dataset.lact === "select") {
      this._loungeUI = this._loungeUI || {};
      this._loungeUI.sel = btn.dataset.provider || "main";
      return;
    }
    const id = +btn.dataset.qid;
    if (act === "accept") {
      const q = (s.stationQuests[s.dockStationId] || []).find(x => x.id === id);
      if (!q) return;
      // Play merc brief if registered, then accept (vnStart is fire-and-forget flavour).
      if (q.mercBriefSceneId && typeof this.vnStart === "function" && typeof VN_SCENES !== "undefined"
          && VN_SCENES[q.mercBriefSceneId] && !HEADLESS) {
        try { this.vnStart(q.mercBriefSceneId); } catch (e) { /* non-fatal */ }
      }
      this.acceptQuest(q);
      return;
    }
    const q = s.quests.find(x => x.id === id);
    if (!q) return;
    if (act === "active") this.setActiveQuest(s.activeQuestId === q.id ? null : q.id);
    else if (act === "turnin") this.turnInQuest(q);
    else if (act === "abandon") this.abandonQuest(q);
  },

  // ---- selfTest (build.py --check wires this in) --------------------------
  questsSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      this.init();
      const s = this.state, stations = ForgeWorld.getStations();

      // 1. every station's board: 3-5 offers, and every target region belongs
      // to the ISSUER's territory (per the lineage lists, chains included)
      const shapes = new Set();
      for (const st of stations) {
        const list = this.generateStationQuests(st, s);
        check(list.length >= QUESTS.perStationMin && list.length <= QUESTS.perStationMax,
          st.name + " board size " + list.length);
        check(s.stationQuests[st.id] === list, st.name + " board not stored by stationId");
        const terr = politicalRegionAt(st.pos.x, st.pos.y);
        check(!!terr, st.name + " resolves no territory");
        const rids = new Set(regionsOfTerritory(terr.name));
        for (const q of list) {
          shapes.add(q.kind === "chain" ? "chain" : q.action);
          check(q.territory === terr.name, q.title + " carries the wrong territory");
          const targets = q.kind === "chain" ? q.tiers.map(t => t.regionId) : [q.regionId];
          if (!SITE_JOBS[q.action]) for (const rid of targets)   // there are fortresses in no station's territory
            check(rids.has(rid), st.name + " quest '" + q.title + "' targets R-" + rid + " outside " + terr.name);
          if (q.kind === "chain") {
            check(q.tiers.length === QUESTS.chainTiers, "chain tier count " + q.tiers.length);
            check(new Set(q.tiers.map(t => t.regionId)).size === q.tiers.length, "chain tiers must hit distinct regions");
            for (const t of q.tiers)
              check(t.type === "site" ? !!this.siteById(t.refId) : !!this.outpostById(t.refId),
                "chain tier entity missing at R-" + t.regionId);
          }
          if (q.siteId) {
            const t = this.siteById(q.siteId);
            check(!!t && t.regionId === q.regionId, q.title + " site/region mismatch");
          }
        }
      }
      // 1b. pay goes by the danger of the target: every job within its band, a harder one better paid, and a job already taken keeps its pay
      { const seen = {}, rm = q => q.kind === "chain" ? QUESTS.chainRewardMult : q.kind === "multi" ? QUESTS.relicRewardMult : QUEST_RMULT[q.action] || 1;
        for (let k = 0; k < 300; k++) for (const q of this.generateStationQuests(stations[k % stations.length], s)) {
          const danger = this._questDanger(q), pay = q.reward / rm(q), [lo, hi] = QUESTS.rewards[danger]; check(q.difficulty === this._dangerStars(danger), q.title + " stars " + q.difficulty + " at danger " + danger);
          if (SITE_JOBS[q.action]) continue; check(pay > lo - 5 && pay < hi + 5, q.title + " pays " + q.reward + " at danger " + danger); (seen[danger] = seen[danger] || []).push(pay);
        }
        const mean = Object.keys(seen).map(d => seen[d].reduce((a, b) => a + b, 0) / seen[d].length); check(mean.length >= 5 && mean.every((m, i) => !i || m > mean[i - 1]), "harder jobs must pay more: " + mean.map(Math.round));
        let q = null; for (let k = 0; k < 200 && !q; k++) q = this.generateStationQuests(stations[0], s).find(q => q.action === "collect");
        q.reward = 3215; q.difficulty = 3; check(this.acceptQuest(q), "accept of the old job"); check(this._serializeQuest(q).reward === 3215, "a job taken before keeps its pay in the save");
        this.generateStationQuests(stations[0], s); q.collected = true; q.status = "ready"; s.docked = true; s.dockStationId = q.stationId; const purse = s.credits; check(this.turnInQuest(q) && s.credits === purse + 3215, "and is paid what was promised: " + (s.credits - purse)); s.docked = false; }
      // 1c. fixers and combat contracts go by the same table: each kind in its band at every danger, contracts of all three sizes at one station
      { const mid = d => (QUESTS.rewards[d][0] + QUESTS.rewards[d][1]) / 2, near = (a, b) => Math.abs(a - b) <= 2.5, seen = new Set(), roam = new Set(), vn = this._vnSave().seen, onb = vn.onb_done;
        for (let d = 1; d <= 9; d++) {
          for (let r = 1; r <= 10; r++) { const pay = this._stationMercPay(d, r); check(pay >= mid(d) - 3 && pay <= 2 * mid(d) + 3 && (r === 1 || pay > this._stationMercPay(d, r - 1)), "a station fixer pays " + pay + " at danger " + d + ", rank " + r); }
          for (let n = 1; n <= 3; n++) check(near(this.contractPay(d, n), 1.3 * n * mid(d)), "a contract for " + n + " squads pays " + this.contractPay(d, n) + " at danger " + d);
        }
        vn.onb_done = true;
        for (let k = 0; k < 400; k++) {
          const st = stations[k % stations.length], rank = 1 + k % 10; s.mercCompleted = Array.from({ length: rank - 1 }, (_, i) => "st" + st.id + "_r" + (i + 1));
          for (const q of this.generateStationQuests(st, s).filter(q => q.kind === "merc")) { const d = this._questDanger(q), [lo, hi] = QUESTS.rewards[d], pay = q.reward / (QUEST_RMULT[q.action] || 1); check(q.difficulty === this._dangerStars(d), q.title + " stars");
            if (q.mercStationId != null) { seen.add(d); check(q.mercRank === rank && q.reward === this._stationMercPay(d, rank), q.title + " pays " + q.reward + " at danger " + d); } else { roam.add(d); check(pay > lo - 5 && pay < hi + 5, q.title + " of a roaming fixer pays " + q.reward + " at danger " + d); } }
        }
        check(seen.size >= 5 && roam.size >= 5, "fixers must send to many dangers: " + [...seen] + " / " + [...roam]);
        for (const st of stations) { const sizes = new Set(); for (let k = 0; k < 40; k++) for (const c of this.generateStationContracts(st, s)) { sizes.add(c.difficulty); const d = [1, 2].find(d => c.reward === this.contractPay(d, c.difficulty)); check(d, st.name + ": " + c.title + " pays " + c.reward); if (c.killsNeeded) check(c.killsNeeded === c.difficulty * CONFIG.spawn.ships[d - 1], c.title + " wants " + c.killsNeeded + " ships at danger " + d); }
          check(sizes.size === 3, st.name + " must offer contracts for one, two and three squads: " + [...sizes]); }
        s.mercCompleted = []; vn.onb_done = onb; }
      // both shapes + every original godo action appear over enough boards (the
      // wider archetype pool dilutes each, so loop until the four are all present)
      const wantBase = ["chain", "scan", "defeat", "collect"];
      for (let tries = 0; tries < 160 && !wantBase.every(w => shapes.has(w)); tries++)
        for (const q of this.generateStationQuests(stations[tries % stations.length], s))
          shapes.add(q.kind === "chain" ? "chain" : q.action);
      for (const want of wantBase)
        check(shapes.has(want), "quest shape '" + want + "' never generated");
      // redock refresh: a second generation replaces the board
      const before = s.stationQuests[stations[0].id];
      check(this.generateStationQuests(stations[0], s) !== before, "board must refresh on redock");

      // 2+3. chain: out-of-order tiers, death-persistent progress, turn-in
      let qc = null;
      for (let tries = 0; tries < 160 && !qc; tries++)
        qc = this.generateStationQuests(stations[tries % stations.length], s).find(q => q.kind === "chain");
      check(!!qc, "no chain quest generated in 160 boards");
      if (qc) {
        check(this.acceptQuest(qc), "chain accept failed");
        check(qc.status === "held" && s.quests.includes(qc), "accepted chain not held");
        check(s.activeQuestId === qc.id, "first accepted quest must auto-track");
        const goTier = (idx, full) => {
          const p = this._questTierPos(qc.tiers[idx]);
          s.x = p.x + 100; s.y = p.y; s.vx = s.vy = 0;
          if (full) this.update(1 / 60); else this.updateQuests(1 / 60);
        };
        goTier(2, true);   // full update once — proves the main-loop wiring
        check(qc.tiers[2].done && !qc.tiers[0].done && !qc.tiers[1].done,
          "tier 3 alone should be done after the first stop (out-of-order)");
        // death mid-chain: the real destruction path must not touch the quest
        const credits0 = s.credits;
        s.hp.hull = 0; this.update(1 / 60);   // onShipDestroyed → respawn at home
        check(s.credits < credits0, "death penalty missing (death path did not run)");
        check(s.quests.includes(qc) && s.activeQuestId === qc.id, "death dropped the held quest");
        check(qc.tiers[2].done, "placed sensor must survive death/respawn");
        goTier(0, false); goTier(1, false);
        check(qc.tiers.every(t => t.done), "all tiers done after visiting the rest in any order");
        check(this.questObjectiveDone(qc) && qc.status === "ready", "finished chain must read ready");
        const st = this._questStation(qc);
        if (this.turnInQuest(qc)) fails.push("FAIL: turn-in must require docking at the issuer");
        s.docked = true; s.dockStationId = st.id;
        const cr0 = s.credits;
        check(this.turnInQuest(qc), "chain turn-in failed");
        check(s.credits === cr0 + qc.reward, "chain reward not credited");
        check(!s.quests.includes(qc) && s.activeQuestId === null, "turned-in quest must clear log + tracking");
        s.docked = false;
      }

      // 4. waypoint: only the ACTIVE quest aims the nav waypoint
      let qa = null, qb = null;
      for (let tries = 0; tries < 160 && !(qa && qb); tries++) {
        const list = this.generateStationQuests(stations[tries % stations.length], s);
        for (const q of list) {
          if (q.kind !== "godo") continue;
          if (!qa) qa = q; else if (!qb && q !== qa) qb = q;
        }
      }
      check(!!(qa && qb), "could not source two godo quests");
      if (qa && qb) {
        s.navWaypoint = null; s._questWp = null; s._questWpKey = null;
        check(this.acceptQuest(qa), "first open accept must succeed");
        check(!this.acceptQuest(qb), "OPEN provider allows only one godo/chain/multi");
        check(s.activeQuestId === qa.id, "first accepted quest must auto-track");
        // free OPEN slot, then accept qb to test waypoint handoff
        this.abandonQuest(qa);
        check(this.acceptQuest(qb), "second open accept after abandon must succeed");
        // grab another godo for dual-hold is impossible; use a merc side if available
        // waypoint tests on single held open job:
        this.updateQuests(1 / 60);
        const pb = this._questObjectivePoint(qb);
        check(!!s.navWaypoint && s.navWaypoint.x === pb.x && s.navWaypoint.y === pb.y,
          "waypoint must aim at the ACTIVE quest's objective");
        this.setActiveQuest(null);
        check(s.navWaypoint === null, "untracking must clear the quest waypoint");
        this.setActiveQuest(qb.id);
        check(!!s.navWaypoint && s.navWaypoint.x === pb.x && s.navWaypoint.y === pb.y, "re-track must re-aim");
        this.abandonQuest(qb);
        // provider helpers sanity
        check(this.questProvider({ kind: "tutor" }) === "main", "tutor is main");
        check(this.questProvider({ kind: "merc", mercStationId: 0 }) === "station", "station merc");
        check(this.questProvider({ kind: "merc" }) === "side", "side merc");
        check(this.questProvider({ kind: "godo" }) === "open", "godo is open");
      }

      // 5. quest-layer defenders: +1-2 on approach, persistent recs, despawn on end
      let qs = null;
      for (let tries = 0; tries < 160 && !qs; tries++)
        qs = this.generateStationQuests(stations[tries % stations.length], s).find(q => q.action === "scan");
      check(!!qs, "no scan quest generated in 160 boards");
      if (qs) {
        this.acceptQuest(qs); this.setActiveQuest(qs.id);
        const site = this.siteById(qs.siteId);
        s.x = site.x + 2000; s.y = site.y; s.vx = s.vy = 0;   // inside streamR, outside scanR
        this.updateQuests(1 / 60);
        const boosted = () => s.aliens.filter(a => a._questId === qs.id);
        const n0 = boosted().length;
        check(n0 >= QUESTS.boostMin && n0 <= QUESTS.boostMax, "boost size on approach: " + n0);
        check(Array.isArray(qs.boosts[qs.regionId]) && qs.boosts[qs.regionId].length === n0,
          "boost recs must mirror the spawned ships");
        s.x = site.x + CONFIG.outpostGuardStreamR + 4000;   // leave → stream out
        this.updateQuests(1 / 60);
        check(boosted().length === 0, "boost must despawn when the player leaves");
        check(qs.boosts[qs.regionId].every(r => r.alive), "unhurt boost recs must survive the stream-out");
        s.x = site.x + 2000;                                 // return → stream back in
        this.updateQuests(1 / 60);
        check(boosted().length === n0, "boost must respawn from its recs on re-approach");
        this.abandonQuest(qs);
        check(boosted().length === 0, "boost must despawn when the quest ends");
        check(!s.aliens.some(a => a._questId === qs.id), "no quest ships may outlive their quest");
      }

      // ============ archetype-specific shapes (this phase) ==================
      this.init();
      const s2 = this.state, sts = ForgeWorld.getStations();

      // 6. every new archetype shape generates somewhere (all site types +
      // hostile outposts exist globally, so every action is reachable).
      const acts = new Set();
      let sawMulti = false;
      for (let round = 0; round < 120 && (acts.size < 9 || !sawMulti); round++)
        for (const st of sts)
          for (const q of this.generateStationQuests(st, s2)) {
            if (q.kind === "multi") { sawMulti = true; continue; }
            if (q.kind === "godo" && QUEST_GODO[q.action]) acts.add(q.action);
          }
      for (const want of ["extract", "escort", "salvage", "blackbox", "rescue", "sensor", "bounty", "sabotage", "assault"])
        check(acts.has(want), "archetype quest shape '" + want + "' never generated");
      check(sawMulti, "multi-tier relic quest never generated");

      // pull one fresh OFFER matching pred, across every station's board
      const pull = (pred) => {
        for (let round = 0; round < 200; round++)
          for (const st of sts) {
            const hit = this.generateStationQuests(st, s2).find(pred);
            if (hit) return hit;
          }
        return null;
      };

      // 7. hold + needClear: an ASSAULT only progresses once the target is clear.
      // Held-but-untracked so no boost layer spawns to muddy the defender count.
      const qh = pull(q => q.action === "assault");
      check(!!qh, "no assault quest to test");
      if (qh) {
        this.acceptQuest(qh); this.setActiveQuest(null);
        const o = this.outpostById(qh.outpostId);
        o.streamed = false; o.guardRecs.forEach(r => { r.alive = true; r.frac = 1; });
        const p = this._questActionPos(qh); s2.x = p.x; s2.y = p.y; s2.vx = s2.vy = 0;
        for (let k = 0; k < 10; k++) this.updateQuests(1 / 60);
        check(qh.holdT === 0, "needClear hold must not advance while defenders live");
        o.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });   // player clears the garrison
        for (let k = 0; k < Math.ceil(qh.holdDur * 60) + 4; k++) this.updateQuests(1 / 60);
        check(this.questObjectiveDone(qh), "assault must complete once cleared and held");
        this.abandonQuest(qh);
      }

      // 8. bounty: completes when the outpost commander (garrison index 0) is down.
      const qbty = pull(q => q.action === "bounty");
      check(!!qbty, "no bounty quest to test");
      if (qbty) {
        this.acceptQuest(qbty); this.setActiveQuest(null);
        const o = this.outpostById(qbty.outpostId);
        o.streamed = false; o.guardRecs.forEach(r => { r.alive = true; r.frac = 1; });
        check(!this.questObjectiveDone(qbty), "bounty must stay open while the commander lives");
        o.guardRecs[0].alive = false;                                 // commander eliminated
        check(this.questObjectiveDone(qbty), "bounty must complete when the commander is down");
        this.abandonQuest(qbty);
      }

      // 9. multi-tier relic: ANY-order nodes, death-persistent progress, turn-in.
      const qm = pull(q => q.kind === "multi");
      check(!!qm, "no multi-tier relic quest to test");
      if (qm) {
        this.acceptQuest(qm); this.setActiveQuest(null);   // untracked → no boost interference
        const site = this.siteById(qm.siteId);
        site.streamed = false; site._ships = [];
        site.guardRecs.forEach(r => { r.alive = false; r.frac = 0; });   // outer sentinels down
        site.fight = this._makeFight(site, { cleared: true });           // and its turrets, if it has any
        const relic = qm.nodes.find(n => n.action === "collect");
        const hold = qm.nodes.find(n => n.action === "hold");
        const rp = this._questNodePos(qm, relic); s2.x = rp.x; s2.y = rp.y; s2.vx = s2.vy = 0;
        this.update(1 / 60);   // full loop once — proves main.js wiring
        check(relic.done, "relic (collect) node must complete out of order");
        // death mid-dig: node progress must survive the respawn
        const cr0 = s2.credits; s2.hp.hull = 0; this.update(1 / 60);
        check(s2.credits < cr0, "death penalty missing (death path did not run)");
        check(s2.quests.includes(qm) && relic.done, "relic-node progress must survive death");
        for (let k = 0; k < 4; k++) this.updateQuests(1 / 60);          // defeat node sees 0 defenders
        check(qm.nodes.find(n => n.action === "defeat").done, "defeat node must clear with no defenders left");
        const hp = this._questNodePos(qm, hold); s2.x = hp.x; s2.y = hp.y; s2.vx = s2.vy = 0;
        for (let k = 0; k < Math.ceil(hold.dur * 60) + 4; k++) this.updateQuests(1 / 60);
        check(qm.nodes.every(n => n.done), "all relic nodes done after visiting in any order");
        check(this.questObjectiveDone(qm) && qm.status === "ready", "finished relic must read ready");
        const stq = this._questStation(qm); s2.docked = true; s2.dockStationId = stq.id;
        const c2 = s2.credits;
        check(this.turnInQuest(qm), "relic turn-in failed");
        check(s2.credits === c2 + qm.reward, "relic reward not credited");
        s2.docked = false;
      }

      // 10. new persistent fields survive _serializeQuest (the save whitelist path)
      const qms = pull(q => q.kind === "multi");
      if (qms) {
        const b = this._serializeQuest(qms);
        check(Array.isArray(b.nodes) && b.nodes.length === 3, "multi nodes must serialize");
        check(b.nodes.every(n => typeof n.done === "boolean" && typeof n.dx === "number"), "serialized node shape");
      }
      const qhs = pull(q => q.action === "assault" || q.action === "rescue");
      if (qhs) {
        const b = this._serializeQuest(qhs);
        check(b.holdDur > 0 && b.needClear === true && typeof b.holdT === "number", "hold fields must serialize");
        check(b.outpostId != null || b.siteId != null, "hold-quest target id must serialize");
      }

      // 11. HUD tracker (drawQuestHUD): it is the only always-on quest readout,
      // and it prints questProgressText verbatim — an empty string there renders
      // a blank box, so every shape the generator can emit must have copy.
      check(typeof this.drawQuestHUD === "function", "drawQuestHUD missing (the in-flight quest tracker)");
      const seenShapes = new Set();
      for (let round = 0; round < 60 && seenShapes.size < 12; round++)
        for (const st of sts)
          for (const q of this.generateStationQuests(st, s2)) {
            const shape = q.kind === "godo" ? q.action : q.kind;
            if (seenShapes.has(shape)) continue;
            seenShapes.add(shape);
            check(!!this.questProgressText(q),
              "quest shape '" + shape + "' has no tracker progress text");
            check(!!q.title, "quest shape '" + shape + "' has no title to track");
          }

      this.init();   // leave a clean world behind (the walk moved the ship)
    } catch (e) {
      fails.push("FAIL: questsSelfTest threw: " + (e && e.message));
    }
    return fails;
  },

  // ---- lounge / provider playtest (Work tab flow, headless) ---------------
  loungeSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      this.init();
      const s = this.state;
      const stations = ForgeWorld.getStations();
      check(!!stations.length, "no stations");
      s.playerFaction = "krag";
      this._vnSave().seen.onb_done = true;
      s.mercCompleted = [];

      // Taxonomy
      check(this.questProvider({ kind: "tutor" }) === "main", "tutor → main");
      check(this.questProvider({ kind: "story" }) === "main", "story → main");
      check(this.questProvider({ kind: "merc", mercStationId: 0 }) === "station", "station merc");
      check(this.questProvider({ kind: "merc" }) === "side", "side merc");
      check(this.questProvider({ kind: "godo" }) === "open", "godo → open");
      check(this.questProvider({ kind: "chain" }) === "open", "chain → open");
      check(this.questProvider({ kind: "multi" }) === "open", "multi → open");

      // Portraits resolve
      for (const key of [...Object.keys(RESIDENTS), "station_clerk"]) {
        const { src } = this._vnAssetEntry(key + "_neutral");
        check(!!src && src.indexOf("sprites/") === 0, "portrait path for " + key + ": " + src);
      }

      // Contact info helpers
      const main = this._mainContactInfo(s);
      check(main.provider === "main" && main.name === "VOSS", "krag main contact is VOSS");
      const fix = this._stationFixerInfo(stations[0].id);
      check(fix.provider === "station" && !!fix.name, "station fixer has a name");
      const openC = this._openContactInfo();
      check(openC.provider === "open" && openC.name === "DISPATCH", "open contact is DISPATCH");

      // Board after tutorial: merc inject
      this.generateStationQuests(stations[0], s);
      if (typeof this.generateStationContracts === "function")
        this.generateStationContracts(stations[0], s);
      const board = s.stationQuests[stations[0].id] || [];
      const stationMercs = board.filter(q => q.kind === "merc" && q.mercStationId != null);
      const sideMercs = board.filter(q => q.kind === "merc" && q.mercStationId == null);
      const opens = board.filter(q => q.kind === "godo" || q.kind === "chain" || q.kind === "multi");
      check(stationMercs.length <= 1, "≤1 station merc offer, got " + stationMercs.length);
      check(sideMercs.length <= 1, "≤1 side merc offer, got " + sideMercs.length);
      check(opens.length >= 1, "at least one OPEN territory offer");

      // Provider status chips
      let stOpen = this._providerStatus("open", stations[0].id, s);
      check(stOpen.state === "available" || stOpen.state === "idle", "open status before accept: " + stOpen.state);
      if (opens[0]) {
        check(stOpen.offer || stOpen.state === "available", "open should surface an offer when board has godo");
      }

      // Accept OPEN once; second OPEN refused
      const o1 = opens[0];
      const o2 = opens[1] || null;
      check(this.acceptQuest(o1), "first OPEN accept");
      check(this.heldQuestForProvider("open", s) === o1, "held open is o1");
      check(s.activeQuestId === o1.id, "first job auto-tracks");
      stOpen = this._providerStatus("open", stations[0].id, s);
      check(stOpen.state === "progress" || stOpen.state === "turnin", "open status after accept: " + stOpen.state);
      if (o2) {
        check(!this.acceptQuest(o2), "second OPEN must be refused");
        check(s.quests.filter(q => this.questProvider(q) === "open").length === 1, "still one open held");
      }
      // openSlotBusy
      check(this.openSlotBusy(s) === true, "open slot busy with quest");

      // SIDE + STATION can coexist with OPEN
      if (sideMercs[0]) {
        // re-fetch board may have removed accepted; side still on board if not accepted
        let side = (s.stationQuests[stations[0].id] || []).find(q => q.kind === "merc" && q.mercStationId == null);
        if (!side) {
          // regenerate other station for side offer without wiping held
          this._vnSave().seen.onb_done = true;
          // push a synthetic side offer
          side = {
            id: s.nextQuestId++, kind: "merc", action: "scan", status: "offer",
            stationId: stations[0].id, territory: "test", title: "SIDE TEST",
            description: "test", difficulty: 1, reward: 100,
            regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
            scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
            boosts: {}, mercSpecId: "lounge_side_test", mercNpc: "harlan",
          };
          (s.stationQuests[stations[0].id] = s.stationQuests[stations[0].id] || []).push(side);
        }
        check(this.acceptQuest(side), "SIDE accept while OPEN held");
        check(this.heldQuestForProvider("side", s), "side held");
        // second side refused
        const side2 = {
          id: s.nextQuestId++, kind: "merc", action: "scan", status: "offer",
          stationId: stations[0].id, territory: "test", title: "SIDE TEST 2",
          description: "test", difficulty: 1, reward: 100,
          regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
          scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
          boosts: {}, mercSpecId: "lounge_side_test2", mercNpc: "zera",
        };
        (s.stationQuests[stations[0].id] || []).push(side2);
        check(!this.acceptQuest(side2), "second SIDE refused");
      }

      let stationOffer = (s.stationQuests[stations[0].id] || [])
        .find(q => q.kind === "merc" && q.mercStationId != null);
      if (!stationOffer) {
        stationOffer = {
          id: s.nextQuestId++, kind: "merc", action: "scan", status: "offer",
          stationId: stations[0].id, territory: "test", title: "STATION R1",
          description: "test", difficulty: 1, reward: 100,
          regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
          scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
          boosts: {}, mercSpecId: "st0_r1", mercNpc: "fixer_brek",
          mercStationId: stations[0].id, mercRank: 1,
        };
        (s.stationQuests[stations[0].id] = s.stationQuests[stations[0].id] || []).push(stationOffer);
      }
      check(this.acceptQuest(stationOffer), "STATION accept with OPEN (+ SIDE) held");
      check(this.heldQuestForProvider("station", s), "station held");
      check(s.quests.length >= 2, "multi-provider hold works, n=" + s.quests.length);

      // TRACK handoff
      const sideHeld = this.heldQuestForProvider("side", s);
      const openHeld = this.heldQuestForProvider("open", s);
      if (sideHeld && openHeld) {
        this.setActiveQuest(sideHeld.id);
        check(s.activeQuestId === sideHeld.id, "track side");
        this.setActiveQuest(openHeld.id);
        check(s.activeQuestId === openHeld.id, "track open");
        this.setActiveQuest(null);
        check(s.activeQuestId == null, "untrack");
        this.setActiveQuest(openHeld.id);
      }

      // Contract vs OPEN mutual exclusion
      this.abandonQuest(this.heldQuestForProvider("open", s));
      check(!this.openSlotBusy(s) || this.heldQuestForProvider("side", s) || this.heldQuestForProvider("station", s),
        "open free after abandon (other providers may remain)");
      check(!this.heldQuestForProvider("open", s), "open cleared");
      // If contracts system available, take one and ensure open blocked
      if (typeof this.generateStationContracts === "function" && typeof this.acceptContract === "function") {
        this.generateStationContracts(stations[0], s);
        const cAvail = (s.stationContracts[stations[0].id] || []).filter(c => c.status === "available");
        if (cAvail[0]) {
          check(this.acceptContract(cAvail[0]), "accept combat contract into OPEN slot");
          check(this.openSlotBusy(s), "contract occupies open slot");
          // fresh open offer should refuse
          const freshOpen = {
            id: s.nextQuestId++, kind: "godo", action: "scan", status: "offer",
            stationId: stations[0].id, territory: "test", title: "BLOCKED OPEN",
            description: "test", difficulty: 1, reward: 50,
            regionId: null, siteId: null, outpostId: null, tiers: null, nodes: null,
            scanT: 0, collected: false, holdT: 0, holdR: null, holdDur: null, needClear: false,
            boosts: {},
          };
          (s.stationQuests[stations[0].id] || []).push(freshOpen);
          check(!this.acceptQuest(freshOpen), "OPEN quest refused while contract held");
          if (typeof this.abandonContract === "function") this.abandonContract(s.contracts[0]);
        }
      }

      // MAIN status post-tutorial (no held main)
      const mainSt = this._mainJobStatus(s);
      check(mainSt.state === "idle" || mainSt.state === "available", "main status: " + mainSt.state);

      // Loadout slot count helper (same source as UI)
      const vN = this.hullEquipSlots(CONFIG.hulls.vulture);
      const eN = this.hullEquipSlots(CONFIG.hulls.nox_eclipse);
      check(vN === 5, "vulture 5 slots, got " + vN);
      check(eN === 12, "eclipse 12 slots (4 guns + 8 systems), got " + eN);
      check(this.hullWeaponSlots(CONFIG.hulls.vulture) === 2, "vulture 2 gun hardpoints");
      check(this.hullSystemSlots(CONFIG.hulls.vulture) === 3, "vulture 3 system bays");

      // canAcceptQuestProvider gate messages
      const gate = this.canAcceptQuestProvider({ kind: "godo", status: "offer" }, s);
      // may or may not be free depending on contract abandon
      check(typeof gate.ok === "boolean" && gate.provider === "open", "gate shape ok");

      this.init();
    } catch (e) {
      fails.push("FAIL: loungeSelfTest threw: " + (e && e.message));
    }
    return fails;
  },
});

FLIGHT.from((G, see) => {
  const s = G.state, w = s.tutorWing, q = w && w.alive && s.playMode !== "battle" && see(w); if (!q) return;
  q.id = (w.spriteKey || G._tutorWingSpriteKey()).replace("ship_", ""); q.width = CONFIG.shipR * 4.6 * s.cam.zoom; q.heading = w.angle || 0;
  q.cruise = w.speed; q.fired = w._muzzleT || 0; q.side = "friend";
});
const QUEST_MINER = { x: 0, y: 0 };   // the mining drone of an escort quest, circling its site
FLIGHT.from((G, see) => {
  const s = G.state; if (s.playMode === "battle") return;
  for (const w of s.quests || []) {
    const t = w.kind === "godo" && w.action === "escort" && !G.questObjectiveDone(w) && G.siteById(w.siteId); if (!t) continue;
    const a = s.t * 0.8; QUEST_MINER.x = t.x + Math.cos(a) * 90; QUEST_MINER.y = t.y + Math.sin(a) * 90; const q = see(QUEST_MINER); if (!q) return;
    q.id = "drone_repair_t0"; q.loadout = MINER_KIT; q.width = 25 * s.cam.zoom; q.heading = a + Math.PI / 2; q.thrust = 0.6; q.side = "friend"; return;
  }
});
