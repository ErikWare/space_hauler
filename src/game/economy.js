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
        else if (j && j.siteChest) {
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
  // ---- finds: how many, how good and how much gold is CONFIG.loot ----
  // A module of that danger. base: which one, else any that junk crates hold; tier: else by the danger; good: never a normal one.
  rollFind(danger, { base, tier, good, ilvl } = {}) {
    if (!tier) {
      const odds = CONFIG.loot.tiers[clamp(Math.round(danger) || 1, 1, 9) - 1].map((n, i) => good && !i ? 0 : n); let x = rnd() * odds.reduce((a, b) => a + b);
      tier = ["normal", "rare", "unique", "elite"][odds.findIndex(n => (x -= n) < 0)];
    }
    return ForgeItemSystem.generateItem(base || ForgeItemSystem.rollTier("junk_crate", { rng: rnd }).baseType, tier, { ilvl, rng: rnd });
  },
  // What a destroyed ship leaves: gold by its tier and danger, and one find or none.
  shipLoot(al) {
    const L = CONFIG.loot, d = al._dangerLevel || getDangerLevel(al.x, al.y), base = ForgeFaction.getDrop(al, { rng: rnd });
    return { gold: Math.round((L.bounty[al.tier] || L.bounty.normal) * L.times[d - 1]), finds: base ? [this.rollFind(d, { base, ilvl: al.ilvl || 1 })] : [] };
  },
  findColour(item) { return item.named ? CONFIG.loot.named.col : ForgeItemSystem.rarityColor(item.tier); },
  // A named find or none; chance: before the lamps (CONFIG.loot.named).
  rollNamed(chance) {
    const N = CONFIG.loot.named, bases = Object.keys(N.finds);
    return rnd() < chance * (1 + N.more * this.state.lamps) ? ForgeItemSystem.namedItem(bases[(rnd() * bases.length) | 0], { ilvl: N.ilvl, rng: rnd }) : null;
  },
  _dropNamed(chance, x, y) { const item = this.rollNamed(chance); if (item) this.state.loot.push({ x, y: y - 70, vx: 0, vy: 0, item, t: 0 }); },
  // A place is taken: perhaps a named find lies there, and one lamp more is lit. Docking and a lost ship put them out.
  placeTaken(kind, x, y) {
    const s = this.state, N = CONFIG.loot.named; if (s.playMode === "battle") return;
    this._dropNamed(N.chance[kind], x, y); s.trip.places++;
    if (s.lamps < N.lamps) { s.lamps++; toast(this.lampLine() + "  better finds until you dock", N.col); }
  },
  lampLine() { const n = this.state.lamps; return n ? "lamps " + "◆".repeat(n) + "◇".repeat(CONFIG.loot.named.lamps - n) : ""; },
  sayNamed(item) { this.critNotify("★ " + item.name.toUpperCase() + " — " + ForgeItemSystem.DB.bases[item.base].name + ". " + CONFIG.loot.named.finds[item.base].says, CONFIG.loot.named.col, "local"); },
  // ---- the way home ----
  // s.trip: what the ship did since it left the dock; from, earned: the clock and the lifetime earnings then; home: the clock when it docked, until the card was shown.
  newTrip() { const s = this.state; this.countCredits(); s.trip = { from: s.timePlayed, earned: s.creditsEarned, home: null, places: 0, ships: 0, bounties: 0, finds: [] }; },
  // Earnings are what was added to the purse, spending is ignored. Called every frame, and before a fee would hide a gain.
  countCredits() {
    const s = this.state; if (s.credits > s._lastCredits) { s.creditsEarned += s.credits - s._lastCredits; AUDIO.play("credits"); }   // any gain chimes (sell, salvage, trade run, spoils)
    s._lastCredits = s.credits;
  },
  // What the card says; its finds are those still in the hold, so never what is fitted.
  haul() {
    const s = this.state, T = s.trip; this.countCredits();
    const gold = s.creditsEarned - T.earned, bounties = Math.min(gold, T.bounties);
    return { minutes: Math.max(1, Math.round((T.home - T.from) / 60)), places: T.places, ships: T.ships, bounties, other: gold - bounties, finds: s.inventory.filter(i => T.finds.includes(i.id)) };
  },
  // Sells the finds below gold (plain and rare).
  sellHaul(finds) { for (const item of finds) if (!item.named && (item.tier === "normal" || item.tier === "rare")) this._ghSellItem(this.state.inventory.indexOf(item)); },
  // At the dock, once nothing else is on the screen: one card, if finds are aboard.
  _updateHaul() { const s = this.state; if (s.trip.home == null || this._vn || s.playMode === "battle") return; const h = this.haul(); this.newTrip(); if (h.finds.length) this.showHaul(h); },

  // kind: "crate" or "wreck"; first: the module its first find is.
  crateLoot(kind, danger, first) {
    const C = CONFIG.loot[kind], d = clamp(Math.round(danger) || 1, 1, 9), R = C.rows.find(r => d <= r.to), [lo, hi] = R.gold;
    return { gold: Math.round(lo + rnd() * (hi - lo)), finds: Array.from({ length: C.finds }, (_, i) => this.rollFind(d, { base: i ? null : first, tier: rnd() < R.elite ? "elite" : rnd() < R.unique ? "unique" : "rare", ilvl: Math.max(R.ilvl, d) })) };
  },
  // A piece of junk: its kind says which module, the danger where it was grabbed how good it is.
  rollJunkDrop(junkKey, dangerLevel) {
    const s = this.state;
    const mods = ForgeWorld.getNebulaModifiers({ x: s.x, y: s.y });
    const dl = dangerLevel || getDangerLevel(s.x, s.y);
    const voided = (typeof claimFactionAt === "function" && claimFactionAt(s.x, s.y) === "pirate");
    const ilvl = 1 + (mods.tierBoost || 0) + Math.max(0, (dl | 0) - 2) + (voided ? 2 : 0);
    const r = ForgeItemSystem.rollTier(junkKey, { ilvl, rng: rnd });
    if (!r.baseType) return null;
    return this.rollFind(dl, { base: r.baseType, ilvl });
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
