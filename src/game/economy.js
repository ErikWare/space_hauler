/*=== HARNESS:ECONOMY ========================================================*/
// Credits, cargo, ore refining & sell (a separate path from Forge salvage
// items). Junk floaters roll a Forge item drop (ForgeItemSystem.rollDrop) into
// the inventory; ore rocks stack by type and sell directly with a refine bonus.
Object.assign(GAME, {
  // deposit the tow chain: rocks → ore stacks, junk floaters → Forge salvage.
  depositTows() {
    const s = this.state; let ore = 0, mods = 0, fuel = 0;
    // Each junk floater cracked at a station or outpost siphons a sip of fuel
    // (CONFIG.junkFuel). Battle uses BATTLE_PACE.junkFuel so the arena can
    // pace its only refill source without changing the campaign number.
    const perJunk = s.playMode === "battle" && typeof BATTLE_PACE !== "undefined"
      ? (BATTLE_PACE.junkFuel || 0)
      : (CONFIG.junkFuel || 0);
    // what physically left the tow chain this dock — the onboarding ladder's
    // only delivery tap (game/quests.js questTutorDeposit). Counts BODIES, not
    // ore yield, so a danger-multiplied haul still reads as "1 rock towed".
    const hauled = { junk: 0, rocks: 0, types: {} };
    for (const t of s.tows) {
      if (t.arr === "rocks") {
        const r = s.rocks[t.i], slot = s.ore[r.type] || (s.ore[r.type] = { count: 0, bonus: false });
        hauled.rocks++; hauled.types[r.type] = (hauled.types[r.type] || 0) + 1;
        // ore yield scales by the sec rating of the grab site (danger 4-6 ×1.3,
        // 7-9 ×1.6); the fractional part rolls probabilistically to stay integer
        const om = dangerLootMult(t.dangerLevel || 1).ore;
        let q = om | 0; if (rnd() < om - q) q++;
        slot.count += q; if (r.ringBonus) slot.bonus = true; ore += q;
        this.consumeRock(t.i);          // hauled home = gone from the world for good
      } else {
        hauled.junk++;
        const j = s.junk[t.i];
        if (j && j.tutorCrate) {
          for (const qq of (s.quests || []))
            if (qq.kind === "tutor" && qq.action === "home_crate") qq.collected = true;
        }
        if (j && j.coreOf != null) this.coreHome(j.coreOf);   // game/site_quests.js
        else if (j && j.siteChest && this.openSiteChest) {
          mods += this.openSiteChest(j);
        } else {
          const drop = this.rollJunkDrop(j && j.key, t.dangerLevel);
          if (drop) { s.inventory.push(drop); mods++; this.onContractItem(drop); }   // Phase 4 salvage hook
        }
        if (perJunk) {
          const before = s.fuel;
          s.fuel = Math.min(s.fuelMax, s.fuel + perJunk);
          if (s.fuel > 0) s.fuelOut = false;
          fuel += s.fuel - before;
        }
        this.consumeJunk(t.i);          // ditto for salvage
      }
    }
    s.tows = [];
    this.questTutorDeposit(hauled);   // onboarding counters (game/quests.js)
    if (fuel > 0) {
      toast("⛽ +" + Math.round(fuel) + " fuel reclaimed from salvage", "#7bd88f", 2.4);
      if (typeof sfx === "function") sfx("sell");
    }
    return { ore, mods, fuel };
  },
  // roll a Forge salvage item from a junk floater type: base from the floater's
  // drop pool, TIER from the danger table (where the junk was grabbed).
  rollJunkDrop(junkKey, dangerLevel) {
    const s = this.state;
    const mods = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y });
    const dl = dangerLevel || getDangerLevel(s.x, s.y);
    const voided = (typeof claimFactionAt === "function" && claimFactionAt(s.x, s.y) === "pirate");
    const ilvl = 1 + (mods.tierBoost || 0) + Math.max(0, (dl | 0) - 2) + (voided ? 2 : 0);
    const r = ForgeItemSystem.rollTier(junkKey, { ilvl, rng: rnd });
    if (!r.baseType) return null;
    return ForgeItemSystem.generateItem(r.baseType, rollDangerTier(dl, rnd), { ilvl, rng: rnd });
  },
  // NOTE: weapons no longer mine rocks or bust junk for loot. Rocks and junk are
  // collected ONLY by towing them to a station (see depositTows). Shooting a rock
  // just destroys it (player.js fireAtRock) with no reward — combat targets ships.

  // ---- ore value / sell (home-station refine bonus) ----
  oreUnitValue(type) {
    const s = this.state, ring = CONFIG.rings.find(r => r.type === type), o = s.ore[type];
    let v = ring.value * (o && o.bonus ? 1.5 : 1);
    v *= 1 + (s.refineBonus || 0);           // ForgeStore sets refineBonus when a station is home
    return Math.round(v);
  },
  sellOre(type) {
    const s = this.state, o = s.ore[type];
    if (!o || o.count <= 0) return 0;
    const total = this.oreUnitValue(type) * o.count;
    s.credits += total; delete s.ore[type]; sfx("sell"); toast(`sold ${type} +${total}cr`);
    GAME.addXpFromCredits(total);   // XP: selling
    this.gainRep("sell"); this.checkWin(); return total;
  },
  sellAllOre() { let t = 0; for (const type of Object.keys(this.state.ore)) t += this.sellOre(type); return t; },

  // reputation hook (ForgeNPC) keyed to the docked station. Outpost docks have
  // no NPC station behind them — trading there moves no reputation.
  gainRep(event) {
    const s = this.state; if (s.dockStationId == null) return;
    if (s.docked && s.dockKind === "outpost") return;
    ForgeNPC.updateReputation(s.dockStationId, event);
    const st = ForgeWorld.getStations().find(x => x.id === s.dockStationId);
    if (st) st.reputation = ForgeNPC.getReputation(s.dockStationId);
  },

  refuel() {
    const s = this.state, missing = s.fuelMax - s.fuel;
    if (missing <= 0.5) { toast("tank full"); return 0; }
    const cost = Math.ceil(missing / CONFIG.fuelPerCredit);
    if (s.credits >= cost) { s.credits -= cost; s.fuel = s.fuelMax; s.fuelOut = false; sfx("buy"); toast(`refueled (-${cost}cr)`); GAME.addXpFromCredits(cost); return cost; }
    if (s.credits > 0) { s.fuel += s.credits * CONFIG.fuelPerCredit; s.credits = 0; s.fuelOut = false; sfx("buy"); toast("partial refuel"); return -1; }
    toast("no credits for fuel"); return 0;
  },

  checkWin() {
    const s = this.state;
    if (s.tradeNetworkComplete) return;
    const stations = ForgeWorld.getStations();
    const allDiscovered = stations.every(st => st.discovered);
    const allWarped = stations.every(st => st.warpActive);
    if (allDiscovered && allWarped) {
      s.tradeNetworkComplete = true;
      s.credits += CONFIG.tradeNetworkBonus;
      sfx("grab");
      toast("★ GALACTIC TRADE NETWORK COMPLETE ★", "#ffd24a");
      toast(`+${CONFIG.tradeNetworkBonus}cr bonus!`, "#ffd24a");
    }
  },
});
