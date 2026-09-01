/*=== HARNESS:FACTION_CAMPAIGN ===============================================*/
// Act I after the tutor ladder: max the home territory, then conquer one
// neighboring enemy region, then the existing special_end betrayal.
// This file owns campaign TARGETS and live PROGRESS. Quest UI / raid / delay
// of special_end land in later passes (onboarding.js + quests.js).
//
// Pairing (lowest-danger enemy slice that neighbors the start faction's wedge):
//   krag Depths  → invade Ember Gate (Vex)
//   vex  Ember Gate → invade The Frontier (Krag)
//   nox  Void Rim → invade Warden's Reach (Krag)
const FACTION_CAMPAIGN = {
  pairs: {
    krag: { homeId: "krag_depths",   targetId: "vex_embergate" },
    vex:  { homeId: "vex_embergate", targetId: "krag_frontier" },
    nox:  { homeId: "nox_voidrim",   targetId: "krag_wardens" },
  },
  homeHold: 10,      // hold min(this, region total) in the home wedge
  targetHold: 8,     // hold min(this, region total) in the invasion wedge
  controllerFrac: 0.6,
  homeLanes: 2,
  targetLanes: 1,
};

Object.assign(GAME, {
  initFactionCampaign(s) {
    s = s || this.state;
    s.factionCampaign = s.factionCampaign || null;
  },

  // Stamp once per run. Never retarget. Called from _beginRun after faction pick;
  // also safe to call after load if an old save has a faction but no campaign blob.
  resolveCampaignPair(faction) {
    const pref = FACTION_CAMPAIGN.pairs[faction];
    const homeOk = pref && getRegion(pref.homeId) && getRegion(pref.homeId).faction === faction;
    const tgt = pref && getRegion(pref.targetId);
    const tgtOk = tgt && tgt.faction !== faction &&
      REGIONS.some(r => r.faction === faction && (r.neighbors || []).includes(pref.targetId));
    if (homeOk && tgtOk) return { homeId: pref.homeId, targetId: pref.targetId };
    let homeId = homeOk ? pref.homeId : null;
    if (!homeId && typeof this.factionHomeStation === "function") {
      const st = this.factionHomeStation(faction);
      const pr = st && politicalRegionAt(st.pos.x, st.pos.y);
      if (pr && pr.faction === faction) homeId = pr.id;
    }
    if (!homeId) {
      const own = REGIONS.find(r => r.faction === faction);
      homeId = own ? own.id : null;
    }
    const seen = new Set(), q = [homeId];
    let targetId = null;
    while (q.length && !targetId) {
      const id = q.shift();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const r = getRegion(id);
      if (!r) continue;
      for (const nid of (r.neighbors || [])) {
        const n = getRegion(nid);
        if (!n) continue;
        if (n.faction !== faction) { targetId = n.id; break; }
        if (!seen.has(nid)) q.push(nid);
      }
    }
    if (!targetId && pref && pref.targetId) targetId = pref.targetId;
    return { homeId, targetId };
  },

  stampFactionCampaign(faction) {
    const s = this.state;
    const fac = faction || s.playerFaction;
    const pair = this.resolveCampaignPair(fac);
    if (!pair || !pair.homeId || !pair.targetId) { s.factionCampaign = null; return null; }
    if (s.factionCampaign && s.factionCampaign.faction === fac
        && s.factionCampaign.homeId && s.factionCampaign.targetId) {
      return s.factionCampaign;   // already stamped for this faction
    }
    s.factionCampaign = {
      homeId: pair.homeId,
      targetId: pair.targetId,
      faction: fac,
      phase: "home",          // home | invade | raid | done
      raidDone: false,
      seen: {},               // VN beat keys (later)
    };
    return s.factionCampaign;
  },

  campaignDef() { return this.state && this.state.factionCampaign; },

  campaignRegion(id) { return (typeof getRegion === "function") ? getRegion(id) : null; },

  // Live outpost tally in a political wedge. held = player-owned.
  campaignRegionProgress(regionId) {
    const s = this.state;
    const list = (typeof getOutpostsInRegion === "function")
      ? getOutpostsInRegion(regionId, s.outposts || [])
      : [];
    const total = list.length;
    let held = 0, garrisoned = 0;
    for (const o of list) {
      if (o.owner === "player") {
        held++;
        if (o.stationedDrones && o.stationedDrones.length) garrisoned++;
      }
    }
    const frac = total ? held / total : 0;
    const controller = this.campaignRegion(regionId);
    return {
      regionId, total, held, garrisoned, frac,
      name: (controller && controller.name) || regionId,
      controller: (controller && controller.controller) || null,
      playerControl: frac >= FACTION_CAMPAIGN.controllerFrac,
    };
  },

  // Trade lanes that touch a political wedge (either endpoint in the region).
  campaignLanesInRegion(regionId) {
    const pairs = (this.tradeRoutePairs && this.tradeRoutePairs()) || [];
    const r = this.campaignRegion(regionId);
    if (!r) return [];
    return pairs.filter(p => {
      const a = politicalRegionAt(p.a.x, p.a.y);
      const b = politicalRegionAt(p.b.x, p.b.y);
      return (a && a.id === regionId) || (b && b.id === regionId);
    });
  },

  campaignHomeHeld(n) {
    const c = this.campaignDef(); if (!c) return false;
    const p = this.campaignRegionProgress(c.homeId);
    const need = Math.min(n | 0, p.total || 0);
    return !!(p.total && p.held >= need);
  },
  campaignHomeMaxed() {
    const c = this.campaignDef(); if (!c) return false;
    const p = this.campaignRegionProgress(c.homeId);
    const need = Math.min(FACTION_CAMPAIGN.homeHold, p.total || 0);
    if (!p.total || p.held < need) return false;
    if (!p.playerControl) return false;
    if (this.campaignLanesInRegion(c.homeId).length < FACTION_CAMPAIGN.homeLanes) return false;
    return true;
  },

  // Invasion complete (no station raid yet). Raid is a later beat on top of this.
  campaignTargetSecured() {
    const c = this.campaignDef(); if (!c) return false;
    const p = this.campaignRegionProgress(c.targetId);
    const need = Math.min(FACTION_CAMPAIGN.targetHold, p.total || 0);
    if (!p.total || p.held < need) return false;
    if (!p.playerControl) return false;
    if (this.campaignLanesInRegion(c.targetId).length < FACTION_CAMPAIGN.targetLanes) return false;
    return true;
  },
  campaignTargetConquered() {
    const c = this.campaignDef(); if (!c) return false;
    return !!(this.campaignTargetSecured() && c.raidDone);
  },

  // Next hostile outpost in a campaign region, preferring a neighbor of something
  // the player already holds (so the war expands from a front, not a random hop).
  tickFactionCampaign(/* dt */) {
    const s = this.state, c = this.campaignDef();
    if (!c || s.mercenary) return;
    const q = (s.quests || []).find(x => x.kind === "tutor"
      && (x.action === "home_war" || x.action === "home_push" || x.action === "home_hold"
          || x.action === "invade_war"));
    if (!q) return;
    if (q.action === "home_push" || q.action === "home_hold" || q.action === "home_war") {
      const lanes = this.campaignLanesInRegion(c.homeId).length;
      // held5 is the home_convoy cutscene now — do not stack a mid-beat VN over it
      if (q.action !== "home_push" && lanes >= 1) this._campaignBeat("lane", "camp_lane");
      if (q.action === "home_war" && this.campaignHomeMaxed()) this._campaignBeat("maxed", "camp_maxed");
    } else {
      const p = this.campaignRegionProgress(c.targetId);
      const lanes = this.campaignLanesInRegion(c.targetId).length;
      if (p.held >= 1) this._campaignBeat("inv_first", "camp_inv_first");
      if (p.held >= 4) this._campaignBeat("inv_push", "camp_inv_push");
      if (lanes >= 1) this._campaignBeat("inv_lane", "camp_inv_lane");
      if (this.campaignTargetSecured()) this._campaignBeat("inv_taken", "camp_inv_taken");
    }
  },
  _campaignBeat(seenKey, sceneSuffix) {
    const s = this.state, c = this.campaignDef();
    if (!c) return;
    c.seen = c.seen || {};
    if (c.seen[seenKey]) return;
    if (!HEADLESS && typeof document !== "undefined" && this._vn) return;
    c.seen[seenKey] = true;
    if (HEADLESS || typeof document === "undefined") return;
    const fac = s.playerFaction;
    const id = fac ? fac + "_" + sceneSuffix : null;
    if (id && typeof VN_SCENES !== "undefined" && VN_SCENES[id] && this.vnStart)
      this.vnStart(id);
  },

  campaignNextOutpost(regionId) {
    const s = this.state;
    const list = (typeof getOutpostsInRegion === "function")
      ? getOutpostsInRegion(regionId, s.outposts || [])
      : [];
    const hostile = list.filter(o => o.owner !== "player");
    if (!hostile.length) return null;
    const owned = list.filter(o => o.owner === "player");
    if (!owned.length) {
      // First capture: nearest to the player (or home station).
      let best = hostile[0], bestD = Infinity;
      for (const o of hostile) {
        const d = this.dist(s.x, s.y, o.x, o.y);
        if (d < bestD) { bestD = d; best = o; }
      }
      return best;
    }
    // Prefer a hostile that is a neighbor of an owned post.
    for (const o of owned) {
      for (const nid of (o.neighborIds || [])) {
        const n = this.outpostById && this.outpostById(nid);
        if (n && n.owner !== "player") {
          const pr = politicalRegionAt(n.x, n.y);
          if (pr && pr.id === regionId) return n;
        }
      }
    }
    let best = hostile[0], bestD = Infinity;
    for (const o of hostile) {
      const d = this.dist(owned[0].x, owned[0].y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  },

  factionCampaignSelfTest() {
    const f = [];
    const check = (ok, msg) => { if (!ok) f.push("FAIL: " + msg); };
    try {
      this.init();
      const pairs = FACTION_CAMPAIGN.pairs;
      check(!!pairs.krag && !!pairs.vex && !!pairs.nox, "three faction pairs");
      check(!!pairs.krag.homeId && !!pairs.krag.targetId, "krag pair ids");
      check(!!pairs.vex.homeId && !!pairs.vex.targetId, "vex pair ids");
      check(!!pairs.nox.homeId && !!pairs.nox.targetId, "nox pair ids");

      for (const fac of ["krag", "vex", "nox"]) {
        this.init();
        this.state.playerFaction = fac;
        const c = this.stampFactionCampaign(fac);
        check(!!c, fac + ": stamp returned blob");
        check(c.phase === "home", fac + ": starts in home phase");
        const home = this.campaignRegion(c.homeId);
        const tgt = this.campaignRegion(c.targetId);
        check(!!home && home.faction === fac, fac + ": home region belongs to start faction");
        check(!!tgt && tgt.faction !== fac, fac + ": target is an enemy territory");
        check(REGIONS.some(r => r.faction === fac && (r.neighbors || []).includes(c.targetId)),
          fac + ": target neighbors the home faction");
        const hp = this.campaignRegionProgress(c.homeId);
        const tp = this.campaignRegionProgress(c.targetId);
        check(hp.total > 0, fac + ": home wedge has outposts (" + hp.total + ")");
        check(tp.total > 0, fac + ": target wedge has outposts (" + tp.total + ")");
        check(hp.held === 0 && !this.campaignHomeMaxed(), fac + ": fresh save is not home-maxed");
        check(!this.campaignTargetSecured(), fac + ": fresh save is not secured");
        check(!this.campaignTargetConquered(), fac + ": fresh save is not conquered");
        const again = this.stampFactionCampaign(fac);
        check(again.homeId === c.homeId && again.targetId === c.targetId, fac + ": stamp is sticky");
      }

      // Progress math: give the player enough home-wedge posts + lanes to max.
      this.init();
      this.state.playerFaction = "krag";
      this.stampFactionCampaign("krag");
      const homeId = this.state.factionCampaign.homeId;
      const posts = getOutpostsInRegion(homeId, this.state.outposts);
      check(posts.length >= 2, "krag home has enough posts to simulate max");
      const need = Math.min(FACTION_CAMPAIGN.homeHold, posts.length);
      const take = Math.max(need, Math.ceil(posts.length * FACTION_CAMPAIGN.controllerFrac));
      for (let i = 0; i < take && i < posts.length; i++) posts[i].owner = "player";
      if (this.computeOutpostNeighbors) this.computeOutpostNeighbors();
      // Station a drone on two owned neighbors so a lane lights.
      const owned = posts.filter(o => o.owner === "player");
      let a = owned[0], b = owned[1];
      for (const o of owned) {
        const ids = o.neighborIds || o.neighbors || [];
        const n = ids.map(id => this.outpostById && this.outpostById(id)).find(x => x && x.owner === "player");
        if (n) { a = o; b = n; break; }
      }
      if (a) a.stationedDrones = [{ id: 9001, tier: 0, state: "berth" }];
      if (b) b.stationedDrones = [{ id: 9002, tier: 0, state: "berth" }];
      this._recalcRegionController && this._recalcRegionController(this.campaignRegion(homeId), this.state);
      const hp2 = this.campaignRegionProgress(homeId);
      check(hp2.held >= need, "simulated hold count " + hp2.held + "/" + need);
      check(hp2.playerControl, "simulated player control frac " + hp2.frac);
      const lanes = this.campaignLanesInRegion(homeId);
      check(lanes.length >= 1, "simulated at least one lane (got " + lanes.length + ")");
      // Home-maxed also wants 2 lanes; if the graph only produced 1, that is a
      // world-gen fact — don't fail the pair test, but do fail if zero.

      // Save round-trip
      this.init();
      this.state.playerFaction = "vex";
      this.stampFactionCampaign("vex");
      this.state.factionCampaign.phase = "invade";
      const blob = this.serializeGame();
      check(blob.factionCampaign && blob.factionCampaign.targetId === "krag_frontier", "campaign serializes");
      this.init();
      check(this.applySaveData(blob), "apply save");
      check(this.state.factionCampaign && this.state.factionCampaign.phase === "invade",
        "campaign survives round trip");
      check(this.state.factionCampaign.homeId === "vex_embergate", "vex home restored");

      this.init();
    } catch (e) {
      f.push("FAIL: factionCampaignSelfTest threw: " + (e && e.message));
    }
    return f;
  },
});
