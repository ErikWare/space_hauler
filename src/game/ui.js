/*=== HARNESS:UI =============================================================*/
/*
  AUDIT FINDINGS — full click-through of every dock tab (2026-07-09):
  ─────────────────────────────────────────────────────────────────────
  GEAR TAB
  • No ship stats shown — player has no idea of current DPS, shield, armor, hull, speed, cargo.
  • No UNEQUIP button on filled slots — only way to unequip is to click the slot (undiscoverable).
  • No EQUIP/SELL buttons on cargo items — tap-to-select then tap-empty-slot is the only path.
  • SELL ALL ORE has no credit yield preview — player can't see what they'll earn.
  • Item tooltip/stat info missing — only name, rarity, and value shown.

  STORE TAB (canvas — ForgeStore)
  • Buy shows "bought <name>" toast but no "+1 Item" confirmation.
  • Sell shows "sold <name> +<cr>cr" — acceptable.
  • Insufficient credits: no toast, silent fail.
  • Station stock doesn't show item stats in tooltip (ForgeStore limitation — would need module change).
  • SELL ALL ORE on gear tab doesn't show credit yield.

  WARP TAB (DOM #warpPanel + in-flight canvas overlay)
  • No gate economy: charting a station (flying within range once) unlocks its warp.
  • Uncharted stations list a MARK ON MAP action → a galaxy-map waypoint to fly to.

  HANGAR TAB (DOM — drones + fleet)
  • Refine/launch/active drones all functional.
  • Fleet cards: no DPS/Shield/Armor/Hull stats shown.
  • Fleet SWAP flow works end-to-end but no stat preview.

  CONTRACTS TAB (DOM)
  • Board generates per dock, shows type/difficulty/reward/description.
  • ACCEPT works. Active card shows, ABANDON works.
  • TURN IN properly gated to completed + issuer station.

  FIXES IMPLEMENTED BELOW:
  • Ship loadout stats panel (DPS, Shield, Armor, Hull, Speed, Cargo, weapon type)
  • UNEQUIP buttons on filled equipment slots
  • EQUIP and SELL buttons on cargo item rows
  • SELL ALL ORE shows credit yield preview
  • Store buy shows "+1 Item" toast, insufficient credits shows red error
  • Fleet drone cards show DPS/Shield/Armor/Hull stats
  • Fleet drone cards show 3 loadout slots with working SWAP
*/
// Dock screen (DOM gear panel + ForgeStore market + ForgeWorld warp), flight HUD
// wiring (ForgeHUD), and the glue that keeps s.inventory / ForgeEquipment / credits
// in sync as the player equips, sells, buys and warps.
//
// v4.1 UI revamp: the gear tab is now a DOM overlay (#gearPanel — see build.py
// <body>); equipment is the flat 6-slot
// ForgeEquipment rack. s.inventory is the single source of truth for cargo.

// Rarity + category palette shared by the DOM gear panel (canvas HUD keeps its own).
const GH_RARITY = { normal: "#8a8f98", rare: "#57d1c9", unique: "#ffd24a", elite: "#9b70ff" };
const ghCol = item => item.named ? CONFIG.loot.named.col : GH_RARITY[item.tier];
const GH_RARITY_LABEL = { normal: "Normal", rare: "Rare", unique: "Unique", elite: "Elite" };
const GH_CAT_COL = { weapon: "#ff5060", shield: "#57d1c9", armor: "#ffd24a", hull: "#7bd88f", skill: "#9b70ff", misc: "#8a8f98" };
// Scrollable body of every dock panel (build.py <body>) — see _resetDockScroll.
const DOCK_BODY_IDS = ["loBody", "drBody", "ctBody", "ftBody", "stBody",
                       "wpBody", "spBody", "skBody", "foBody", "btBody"];

// Map a v4 item to its badge {category-key} — weapons red, skill modules purple,
// shield/armor/hull by name, everything else (mining/propulsion/cargo/utility/fuel) grey.
function ghBadgeKey(item) {
  if (!item) return "misc";
  if (item.weapon) return "weapon";
  if (item.skill) return "skill";
  if (item.cat === "shield") return "shield";
  if (item.cat === "armor") return "armor";
  if (item.cat === "hull") return "hull";
  return "misc";
}
function ghBadge(item) {
  const key = ghBadgeKey(item);
  return { col: GH_CAT_COL[key], txt: key.slice(0, 2).toUpperCase() };
}

Object.assign(GAME, {
  // ---- one-time UI callback wiring (idempotent) ----
  wireUI(canvas, ctx) {
    if (this._uiWired) return;
    this._uiWired = true;
    // HUD lays out from the dims it's handed — always feed LOGICAL CONFIG.W/H
    // (the real canvas buffer is now physical device px and would mis-size k/fonts).
    ForgeHUD.initHUD({ width: CONFIG.W, height: CONFIG.H }, ctx || null, { onSkillActivate: (i) => this.toggleSkill(i) });
  },

  // ---- dock lifecycle ----
  openDock(stationId) {
    const s = this.state;
    if (s.docked) return;
    const said = toasts[toasts.length - 1];
    s.docked = true; s.dockKind = "station"; s.outpostDockId = null; s.lamps = 0; this.countCredits(); s.trip.home = s.timePlayed;
    s.dockTab = "loadout"; s.dockStationId = stationId;
    s.vx = s.vy = 0; s.holdT = 0; s.charge = 0; s.thrusting = false; input.ax = input.ay = 0;
    // docking fee / reputation (ForgeNPC)
    const dock = ForgeNPC.canDock(stationId);
    if (dock.fee > 0 && s.credits >= dock.fee) { s.credits -= dock.fee; toast(`docking fee −${dock.fee}cr (${dock.status})`); }
    ForgeNPC.updateReputation(stationId, "dock_buy");
    const st = ForgeWorld.getStations().find(x => x.id === stationId); if (st) st.reputation = ForgeNPC.getReputation(stationId);
    ForgeEquipment.restockAmmo();
    if (st) this.generateStationContracts(st, s);   // Phase 4: fresh board every dock
    if (st) this.generateStationQuests(st, s);      // Phase 5: fresh region-quest board too
    if (this.settlePiracyDock && st) this.settlePiracyDock("station", st.pos.x, st.pos.y);
    // instant full repair on docking — station crew patches the ship and wing
    s.hp.shield = s.hp.shieldMax; s.hp.armor = s.hp.armorMax; s.hp.hull = s.hp.hullMax;
    s.fuel = s.fuelMax;
    if (this.repairDronesOnDock) this.repairDronesOnDock();
    this.settleChoices();
    // REVA wing survey (special_scout): flee/ambush completes on berth — must
    // run here because update() returns before updateQuests while docked.
    if (this.checkTutorSpecialDock) this.checkTutorSpecialDock();
    if (!STATION_ROOM.enter(s)) this._openTab("loadout");
    AUDIO.play("dock");
    this.saveOnDock(said);   // before a homecoming scene: none saves while it is open
    if (stationId === s.homeStationId) {
      this._vnMaybeAct2();         // the homecoming of a mercenary
      this._storyMaybePending();   // safety net: a story quest still owed after a reload
    }
  },
  // Docking at a player-owned outpost: same DOM overlay flow as a station, but
  // the tab set trims to GEAR / STORE / FORTIFY (no warp/hangar/fleet/jobs) and
  // the store trades against the outpost's own synthetic stock.
  openOutpostDock(outpostId) {
    const s = this.state;
    if (s.docked) return;
    const o = this.outpostById(outpostId);
    if (!o || o.owner !== "player") return;
    const said = toasts[toasts.length - 1];
    s.docked = true; s.dockKind = "outpost"; s.outpostDockId = outpostId; s.lamps = 0; this.countCredits(); s.trip.home = s.timePlayed;
    s.dockTab = "loadout";
    s.vx = s.vy = 0; s.holdT = 0; s.charge = 0; s.thrusting = false; input.ax = input.ay = 0;
    ForgeEquipment.restockAmmo();
    // instant full repair on docking — outpost crew patches the ship and wing
    s.hp.shield = s.hp.shieldMax; s.hp.armor = s.hp.armorMax; s.hp.hull = s.hp.hullMax;
    s.fuel = s.fuelMax;
    if (this.repairDronesOnDock) this.repairDronesOnDock();
    this.settleChoices();
    if (this.settlePiracyDock) this.settlePiracyDock("outpost", o.x, o.y);
    this._openTab("loadout");
    AUDIO.play("dock");
    this.saveOnDock(said);
  },
  dockedOutpost() {
    const s = this.state;
    return s.docked && s.dockKind === "outpost" ? this.outpostById(s.outpostDockId) : null;
  },
  closeDock() {
    const s = this.state; if (!s.docked) return;
    // Battle hub (pre-match): do not undock into an empty arena with no P2.
    // Player must launch a match card / career duel first.
    if (s.playMode === "battle" && s.battle && s.battle.phase === "hub") {
      toast("pick a match first — or EXIT TO TITLE", "#ffd27a", 2);
      if (typeof sfx === "function") sfx("warn");
      s.dockTab = "battle";
      if (typeof this.renderBattlePanel === "function") this.renderBattlePanel();
      return;
    }
    // Battle result screen: stay docked on the result panel
    if (s.playMode === "battle" && s.battle && s.battle.phase === "result") {
      s.dockTab = "battle";
      if (typeof this.renderBattlePanel === "function") this.renderBattlePanel();
      return;
    }
    this._closeAllOverlays();
    s.docked = false; s.dockKind = "station"; s.outpostDockId = null; STATION_ROOM.leave(); this.newTrip();
    // Sync EVERY dock panel, not just loadout: draw() stops walking the dock
    // syncs once undocked (battle perf change), so a panel left .show here —
    // exiting from STORE / FLEET / any non-loadout tab — stayed fullscreen
    // forever over the live game, eating every tap. One sweep on the way out.
    this._syncAllDockDOM(); sfx("boost"); toast("launching");
  },
  // One pass over every dock-panel sync (cheap class toggles). Used on undock —
  // any panel whose show-condition is now false hides itself.
  _syncAllDockDOM() {
    for (const fn of ["syncLoadoutDOM", "syncDroneDOM", "syncContractsDOM", "syncFleetDOM",
      "syncStoreDOM", "syncWarpDOM", "syncShipsDOM", "syncSkillsDOM", "syncFortifyDOM", "syncBattleDOM"])
      if (typeof this[fn] === "function") this[fn]();
  },
  setDockTab(tab) {
    const s = this.state; if (!s.docked || s.dockTab === tab) return;
    this._closeAllOverlays(); s.dockTab = tab; this._openTab(tab); this.syncLoadoutDOM();
    if (typeof this.syncBattleDOM === "function") this.syncBattleDOM();
  },
  // the station-like object the STORE tab trades against (real station, or the
  // docked outpost's synthetic storefront, or the sandbox armory)
  _dockStation() {
    const s = this.state;
    if (s.playMode === "battle" && s.battle && s.battle.lane === "sandbox"
        && typeof this._battleSandboxStore === "function")
      return this._battleSandboxStore();
    const o = this.dockedOutpost();
    if (o) return this._outpostStore(o);
    return ForgeWorld.getStations().find(x => x.id === s.dockStationId);
  },
  // Lazily mint a ForgeStore-compatible station for a captured outpost: id/pos
  // drive the deterministic restock seed + ilvl (far outposts stock rich gear).
  _outpostStore(o) {
    if (!o._store) {
      o._store = { id: 9000 + (parseInt(String(o.id).replace(/\D/g, ""), 10) || 0),
                   name: "Outpost " + this.regionLabel(this.regionGet(o.regionId)),
                   pos: { x: o.x, y: o.y } };
    }
    ForgeStore.restockIfExpired(o._store);
    return o._store;
  },
  // Dock panels keep their DOM between openings, so a panel left scrolled down
  // came back scrolled down — the player had no way to "get back to the top"
  // except swiping. Reset every dock body on tab navigation; only one is
  // visible, and the others should start at the top next time they open.
  _resetDockScroll() {
    if (HEADLESS || typeof document === "undefined") return;
    for (const id of DOCK_BODY_IDS) {
      const el = document.getElementById(id);
      if (el) el.scrollTop = 0;
    }
  },
  _openTab(tab) {
    const s = this.state, st = this._dockStation();
    this._resetDockScroll();
    if (tab === "loadout") { this.renderLoadoutPanel(); this.syncLoadoutDOM(); }
    else if (tab === "fortify") { this.renderFortifyPanel(); }
    else if (tab === "store") {
      ForgeStore.openStore(st, s, {
        onBuy: (item, price) => { s.inventory = s.inventory; sfx("buy"); toast("+1 " + item.name, "#7bd88f"); toast("-" + price + "cr", "#ffd27a");
          // Phase 6: 25-battle territory milestone → 10% refunded at this territory's station
          const disc = s.dockKind === "station" && s.playMode !== "battle" ? this.territoryDiscount(st) : 0;
          const back = Math.round(price * disc);
          if (back > 0) { s.credits += back; toast("◈ territory discount +" + back + "cr", "#57d1c9"); }
          if (s.playMode !== "battle") { this.addXpFromCredits(price); this.gainRep("buy"); this.checkWin(); }
          if (s.playMode === "battle" && s.battle && s.battle.lane === "sandbox" && this.saveSandboxSession)
            this.saveSandboxSession({ quiet: true });
          this.renderStorePanel(); },
        onSell: (item, gain) => { sfx("sell"); toast("+" + gain + "cr", "#ffd27a");
          if (s.playMode !== "battle") { this.addXpFromCredits(gain); this.gainRep("sell"); this.checkWin(); }
          if (s.playMode === "battle" && s.battle && s.battle.lane === "sandbox" && this.saveSandboxSession)
            this.saveSandboxSession({ quiet: true });
          this.renderStorePanel(); },
        onBuyFail: () => { sfx("warn"); toast("NOT ENOUGH CREDITS", "#ff5060"); },
        onSetHome: (sid) => {
          if (s.playMode === "battle") return;
          s.homeStationId = sid; s.refineBonus = 0.10; toast("home port set"); sfx("buy"); this.renderStorePanel();
        },
      });
      this.renderStorePanel();
    } else if (tab === "warp") { this.renderWarpPanel(); }
    else if (tab === "ships") { this.renderShipsPanel(); }
    else if (tab === "skills") { this.renderSkillsPanel(); }
    else if (tab === "battle") { if (typeof this.renderBattlePanel === "function") this.renderBattlePanel(); }
  },
  _closeAllOverlays() {
    if (ForgeStore.isOpen()) ForgeStore.closeStore();
    this._ghCloseModal();   // switching tabs / leaving dock clears any open item modal
  },
  // Warp to a discovered station (shared by the dock WARP tab + the in-flight
  // overlay). Commits the jump, then shows the fullscreen tunnel — the update
  // loop drops s.warpOverlay once tickWarp reports arrival.
  warpJump(sid) {
    const s = this.state;
    const st = ForgeWorld.getStations().find(x => x.id === sid);
    if (!st || !st.discovered || !st.warpActive) { toast("can't warp there yet"); sfx("warn"); return false; }
    ForgeWorld.setPlayer(s);
    const r = ForgeWorld.jumpTo(sid, (station) => { toast("⌘ warped to " + station.name); this._afterWarp(); });
    if (!r.ok) { toast(r.reason || "can't jump"); sfx("warn"); return false; }
    s.fuel = r.newFuel != null ? r.newFuel : s.fuel;
    s.x = st.pos.x; s.y = st.pos.y;
    if (s.docked) this.closeDock();   // leave the bay so the tunnel plays fullscreen
    s.warpOverlay = true;             // draw the warp tunnel; update loop closes it on arrival
    ForgeWorld.closeWarpUI();         // no destination picker under the tunnel
    return true;
  },
  _afterWarp() {   // ForgeWorld.jumpTo already moved s.x/s.y/s.fuel
    const s = this.state; s.vx = s.vy = 0; s.cam.x = s.x; s.cam.y = s.y;
    ForgeCombat.clearLock();
    if (s.docked) this.closeDock();
  },

  // ================= DOM LOADOUT PANEL (#loadoutPanel — build.py <body>) ========
  // The one-stop refit screen: a carousel over [player ships…, fleet drones…].
  // Center: baked sprite portrait; below: the hull's equipSlots module rack
  // (3–6 by hull; drones use DRONES.slotCount); then full stat readout + cargo
  // grid. Tap a slot or a cargo tile → detail modal with stat DELTA preview
  // computed statelessly via ForgeEquipment.applyItemsToStats — the live rack
  // is only touched for the ACTIVE ship (gearEquip/gearUnequip).
  _loadoutDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._lo) return this._lo;
    const $ = id => document.getElementById(id);
    const panel = $("loadoutPanel");
    if (!panel) return null;
    this._lo = { panel, cred: $("loCred"), fuel: $("loFuel"),
                 canvas: $("loShipCanvas"), shipName: $("loShipName"), shipSub: $("loShipSub"),
                 activeBtn: $("loActiveBtn"), pageLbl: $("loPageLbl"),
                 wingDots: $("loWingDots"),
                 slotsGrid: $("loSlotsGrid"),
                 stats: $("loStats"), inv: $("loInv") };
    return this._lo;
  },
  // Active-hull drone wing indicator under the loadout portrait: one dot per
  // escortSlots hardpoint. Filled = on the wing, in the colour of its class; empty = grey;
  // .on = the drone page you're currently editing (when that drone is attached).
  _loRenderWingDots(page) {
    const lo = this._loadoutDOM(); if (!lo || !lo.wingDots) return;
    const s = this.state;
    const cap = typeof this.escortCap === "function" ? this.escortCap() : 1;
    const wing = typeof this.escorts === "function" ? this.escorts(s) : [];
    const bySlot = [];
    for (const d of wing) {
      if (d && d.formationIdx != null) bySlot[d.formationIdx] = d;
    }
    let selectedIdx = -1;
    if (page && page.kind === "drone" && page.drone
        && this.onWing(page.drone)
        && page.drone.formationIdx != null) {
      selectedIdx = page.drone.formationIdx;
    }
    lo.wingDots.innerHTML = "";
    lo.wingDots.style.display = cap > 0 ? "" : "none";
    const lbl = document.createElement("span");
    lbl.className = "loWingLbl";
    // Slot index of the drone you're editing (1-based), not how full the wing is.
    // Ship / hangar pages have no active wing slot → em dash.
    lbl.textContent = selectedIdx >= 0
      ? ("WING " + (selectedIdx + 1) + "/" + cap)
      : ("WING —/" + cap);
    lo.wingDots.appendChild(lbl);
    for (let i = 0; i < cap; i++) {
      const d = bySlot[i];
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "loWingDot";
      const slotName = (typeof FLEET !== "undefined" && FLEET.slotNames && FLEET.slotNames[i]) || ("SLOT " + (i + 1));
      if (d) {
        const cls = this.droneClass(d);
        dot.classList.add(cls === "attack" ? "filled" : cls);
        const tier = (typeof DRONES !== "undefined" && DRONES.tiers && DRONES.tiers[d.tier]) || null;
        dot.title = slotName + " · " + (tier ? tier.name : "drone")
          + " (" + cls + ")";
        // Jump to that wing drone's loadout page when tapped.
        dot.addEventListener("click", () => {
          const pages = this._loPages();
          const idx = pages.findIndex(p => p.kind === "drone" && p.drone === d);
          if (idx < 0) return;
          this._loUI = this._loUI || { idx: 0 };
          this._loUI.idx = idx;
          sfx("grab");
          this.renderLoadoutPanel();
        });
      } else {
        dot.disabled = true;
        dot.title = slotName + " · empty";
      }
      if (i === selectedIdx) dot.classList.add("on");
      lo.wingDots.appendChild(dot);
    }
  },
  // Station docks show the full tab bar; outpost docks trim. Battle hub splits
  // sandbox (store + ships) vs career ladder (no store — bring farmed gear).
  _syncDockTabs(panel) {
    const s = this.state;
    const b = s.battle;
    const sandboxHub = !!(s.playMode === "battle" && b && b.lane === "sandbox");
    let mode;
    if (s.playMode === "battle" && s.docked && s.dockKind === "outpost"
        && b && b.phase === "match") mode = "battle_outpost";
    else if (s.playMode === "battle" && sandboxHub) mode = "battle_sandbox";
    else if (s.playMode === "battle") mode = "battle_career";
    else if (s.docked && s.dockKind === "outpost") mode = "outpost";
    else mode = "station";
    // Always re-apply when playMode / dock kind / lane flips.
    if (panel._tabMode === mode && panel._tabPlayMode === s.playMode
        && panel._tabLane === (b && b.lane)) return;
    panel._tabMode = mode;
    panel._tabPlayMode = s.playMode;
    panel._tabLane = b && b.lane;
    panel.querySelectorAll(".ghTab").forEach(btn => {
      const t = btn.dataset.tab;
      let vis;
      if (mode === "battle_sandbox") {
        // Non-ladder: shop, buy ships, hangar, fit, matches
        vis = (t === "loadout" || t === "store" || t === "ships" || t === "drones"
          || t === "fleet" || t === "battle");
      } else if (mode === "battle_career") {
        // Ladder: snapshot refit only — no store (farm in campaign)
        vis = (t === "loadout" || t === "ships" || t === "drones" || t === "fleet" || t === "battle");
      } else if (mode === "battle_outpost") {
        vis = (t === "loadout" || t === "store" || t === "fortify" || t === "drones" || t === "fleet");
      } else if (mode === "outpost") {
        vis = (t === "loadout" || t === "store" || t === "fortify" || t === "drones");
      } else {
        vis = (t !== "fortify" && t !== "battle");
      }
      btn.style.display = vis ? "" : "none";
    });
  },
  // Toggle overlay visibility from game state (called each draw frame; cheap).
  syncLoadoutDOM() {
    const lo = this._loadoutDOM(); if (!lo) return;
    const s = this.state, show = !!(s.docked && s.dockTab === "loadout");
    lo.panel.classList.toggle("show", show);
    if (show) { this._syncDockTabs(lo.panel); this._loTurn(lo); }
    else if (lo._page) { SHOWROOM.leave(lo.canvas); lo._page = null; }
    // #ghModal is shared by every dock tab (loadout/store/…). Only tear it down
    // when the dock is fully closed — NOT merely because we're off the loadout
    // tab, or the store's Buy modal gets nuked the same frame it opens.
    if (!s.docked) this._ghCloseModal();
  },
  // carousel pages: owned ships, personal hangar drones, then every network
  // reinforcement-queue drone (editable until a berth claims them).
  _loPages() {
    const s = this.state, pages = [];
    // Only the ship you're FLYING. Owned hulls keep their own fitted racks
    // (switchActiveShip snapshots them) — the SHIPS tab is where you pick which
    // one to fly. Paging every owned hull here buried the drones behind a long
    // carousel once the player owned a few ships.
    const active = s.ships.find(sh => sh.id === s.activeShipId) || s.ships[0];
    if (active) pages.push({ kind: "ship", ship: active });
    // Fleet order for the carousel: wing drones first (formation slot 1..N),
    // then bay/trade/claim/etc. by quality (tier desc) so the best hangar
    // drones sit right after the wing when paging ◀ ▶.
    const fleet = s.playerFleet || [];
    const entries = fleet.map((d, fi) => ({ d, fi }));
    const wing = entries.filter(e => this.onWing(e.d))
      .sort((a, b) => (a.d.formationIdx ?? 99) - (b.d.formationIdx ?? 99));
    const bay = entries.filter(e => !this.onWing(e.d))
      .sort((a, b) => (b.d.tier || 0) - (a.d.tier || 0) || a.fi - b.fi);
    for (const { d, fi } of wing.concat(bay))
      pages.push({ kind: "drone", drone: d, fleetIdx: fi, source: "fleet" });
    if (this.listNetworkQueueEntries) {
      for (const ent of this.listNetworkQueueEntries()) {
        pages.push({
          kind: "drone", drone: ent.drone, source: "reinforce",
          reinforceIdx: ent.queueIdx, rootId: ent.root && ent.root.id,
          netLabel: ent.netLabel,
        });
      }
    }
    return pages;
  },
  _loPage() {
    const pages = this._loPages(), ui = this._loUI = this._loUI || { idx: 0 };
    if (!pages.length) return null;
    ui.idx = ((ui.idx % pages.length) + pages.length) % pages.length;
    return pages[ui.idx];
  },
  // stat block for a ship page — live derived for the active ship, a stateless
  // applyItemsToStats pass for everything else (never touches the rack)
  _loShipStats(ship) {
    const s = this.state;
    if (ship.id === s.activeShipId && s.derived) return s.derived;
    const base = (CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture).baseShip;
    return ForgeEquipment.applyItemsToStats(base, ship.slots.filter(Boolean));
  },
  // Build one badge element: a per-type icon glyph (item_icons.js) tinted by the
  // item's category color, on a dark tile. Same element everywhere items show.
  _ghBadgeEl(item) {
    const b = ghBadge(item), el = document.createElement("span");
    el.className = "ghBadge";
    el.style.background = "#0e1626";
    el.style.color = b.col;                       // drives currentColor in the SVG glyph
    el.style.border = "1px solid " + b.col;
    el.innerHTML = itemIconSVG(item);
    el.title = ITEM_ICON_LABEL[itemIconKey(item)] || "";
    return el;
  },
  // Effective sustained DPS of the gun that will ACTUALLY fire. Combat fires ONE
  // weapon at a time (player.js activeWeaponItem), so the readout reflects the
  // single best-DPS equipped weapon — never the sum of the whole rack (which
  // over-reported 2–4× on multi-weapon fits). Accuracy is folded in: the real
  // fire path rolls hit / glance / crit (combat.js HIT_CHANCE 0.92, CRIT 0.15×
  // 1.5, GLANCE 0.20×0.5), so a sustained shot lands ~0.91 of its raw damage.
  _ghDpsAccuracy: 0.92 * (0.15 * 1.5 + 0.85 * (0.20 * 0.5 + 0.80 * 1)),   // ≈0.911
  _ghComputeDps(derived, items) {
    const eq = items || ForgeEquipment.getEquipped().slots;
    let best = 0;
    for (const item of eq) {
      if (!item || !item.weapon) continue;
      const w = item.weapon;
      // Mirror the fire path's per-weapon-type skill boosts so the readout tracks
      // Focused Beam / Heavy Rounds / Warhead (dmgMult) AND Shield Disruptor /
      // Armor Piercer (per-layer mults). Present only on the active ship's derived;
      // other ships show equipment-only DPS.
      const wsk = derived.wpnSkill && derived.wpnSkill[w.type];
      const dmgMult = (wsk && wsk.dmgMult) || 1;
      const shM = (wsk && wsk.shieldDmgMult) || 1, arM = (wsk && wsk.armorDmgMult) || 1;
      const avgCoeff = (w.dmgShield * shM + w.dmgArmor * arM + (w.dmgHull || 0)) / 3;
      const dmg = (derived.weaponDmg || 10) * dmgMult * avgCoeff * this._ghDpsAccuracy;
      const cdMs = ForgeCombat.weaponCooldownMs(item, { fireRate: derived.fireRate });
      const wdps = dmg / (cdMs / 1000);
      if (wdps > best) best = wdps;   // the firing weapon = the ship's best gun, not a sum
    }
    return Math.round(best * 10) / 10;
  },
  // Per-layer effective DPS for the firing weapon (the ship's best gun): what it
  // actually does to shield / armor / hull separately, accuracy-corrected. Drives
  // the loadout matchup readout. Returns null if no weapon is equipped.
  _ghLayerDps(derived, items) {
    const eq = items || ForgeEquipment.getEquipped().slots;
    let bestItem = null, bestDps = -1;
    for (const item of eq) {
      if (!item || !item.weapon) continue;
      const w = item.weapon;
      const wsk = derived.wpnSkill && derived.wpnSkill[w.type];
      const dm = (wsk && wsk.dmgMult) || 1;
      const avg = (w.dmgShield + w.dmgArmor + (w.dmgHull || 0)) / 3;
      const d = (derived.weaponDmg || 10) * dm * avg / (ForgeCombat.weaponCooldownMs(item, { fireRate: derived.fireRate }) / 1000);
      if (d > bestDps) { bestDps = d; bestItem = item; }
    }
    if (!bestItem) return null;
    const w = bestItem.weapon;
    const wsk = derived.wpnSkill && derived.wpnSkill[w.type];
    const dm = (wsk && wsk.dmgMult) || 1;
    const shM = (wsk && wsk.shieldDmgMult) || 1, arM = (wsk && wsk.armorDmgMult) || 1;
    const base = (derived.weaponDmg || 10) * dm * this._ghDpsAccuracy;
    const perSec = 1000 / ForgeCombat.weaponCooldownMs(bestItem, { fireRate: derived.fireRate });
    const r1 = v => Math.round(v * 10) / 10;
    return { shield: r1(base * w.dmgShield * shM * perSec),
             armor:  r1(base * w.dmgArmor * arM * perSec),
             hull:   r1(base * (w.dmgHull || 0) * perSec) };
  },
  // What a drone's modules give, for the LOADOUT page and the FORTIFY berth cards: DPS of its weapons, and what it really
  // mends a second in a fight, by one step of the game's own healing (DroneMend) on stand-ins at the danger level there.
  // In the wing shield modules, and a Repair drone's repair modules, mend the player's ship; another class's repair
  // modules mend only the drone itself. A guard of outpost o mends only itself. max: the bar's full width.
  _droneStats(d, o) {
    const s = this.state, C = CONFIG.mend, dt = 1 / 60, at = o || s, r1 = v => Math.round(v * 10) / 10, big = 1e9;
    const cap = s.playMode === "battle" ? C.battleCap : C.cap[getDangerLevel(at.x, at.y) - 1];
    const ship = { x: 0, y: 0, hp: { hull: 1, hullMax: big, armor: 0, armorMax: 0, shield: 0, shieldMax: big } }, me = { loadout: d.loadout, hp: 1, maxHp: big, shield: 0, maxShield: big };
    const q = DroneMend.side(ship); q.fleet = o ? [] : [{ ...d, role: "escort", x: 0, y: 0, hp: 1 }]; q.foe = true; q.cap = cap;
    DroneMend.tick(this, q, dt); DroneMend.mendSelf([me], () => true, cap, true, dt);
    return { dps: r1((d.loadout || []).reduce((a, m) => a + (m.type === "weapon" ? m.dmg * (m.fireRate || 1) : 0), 0)),
      repair: r1((o || this.droneClass(d) !== "repair" ? me.hp - 1 : ship.hp.hull - 1) / dt), shield: r1((o ? me.shield : ship.hp.shield) / dt), max: Math.max(20, cap) };
  },
  _ghWeaponType(items) {
    const eq = items || ForgeEquipment.getEquipped().slots;
    const types = [];
    for (const item of eq) {
      if (!item || !item.weapon) continue;
      const t = item.weapon.type;
      if (t && types.indexOf(t) < 0) types.push(t);
    }
    return types.length ? types.join(" / ") : "none";
  },
  _ghSellItem(invIdx) {
    const s = this.state, item = s.inventory[invIdx];
    if (!item) return;
    const val = Math.round(ForgeItemSystem.getItemValue(item) * 0.7);
    s.inventory.splice(invIdx, 1);
    s.credits += val;
    // the sold item lands back on the station's shelf (front of the list) so it's
    // buyable again — survives launching, cleared on the next 5-min restock
    const station = this._dockStation();
    if (station && station.stock) station.stock.unshift(item);
    sfx("sell"); toast("sold " + item.name + " +" + val + "cr");
    this.gainRep("sell"); this._ghCloseModal();
    if (s.dockTab === "store") { this.renderStorePanel(); return; }
    if (s.dockTab === "fortify") { this.renderFortifyPanel(); return; }
    this.renderLoadoutPanel();
  },
  // Human labels for catalog base keys (quality rolls land here — not on affixes).
  _ghStatLabel(key) {
    const map = {
      skill_power: "Power", skill_duration: "Duration", skill_emp_ms: "EMP ms",
      shield_cap_pct: "Shield capacity", armor_hp: "Armor HP", hull_hp: "Hull HP",
      thrust_pct: "Thrust", damage_pct: "Damage", weapon_range_pct: "Weapon range",
      rof_pct: "Rate of fire", scan_range_pct: "Scan range", tractor_range_pct: "Tractor range",
      fuel_cap_pct: "Fuel capacity", fuel_eff_pct: "Fuel efficiency", solar_regen: "Solar recharge, last 10 fuel",
      shield_regen: "Shield regen", armor_repair: "Armor repair",
    };
    return map[key] || key.replace(/_pct$/, "").replace(/_/g, " ");
  },

  _ghSectionHead(box, title, color) {
    const hd = document.createElement("div");
    hd.className = "ghMRar";
    hd.style.color = color || "#8a9bb0";
    hd.style.marginTop = "4px";
    hd.textContent = title;
    box.appendChild(hd);
  },

  // BASE (catalog + 1–15% quality) then AFFIXES (magic rolls) — never mixed.
  _ghAppendItemStats(box, item) {
    if (item.named) this._ghSectionHead(box, "★ " + ForgeItemSystem.DB.bases[item.base].name + ". " + CONFIG.loot.named.finds[item.base].says, CONFIG.loot.named.col);
    const qByKey = {};
    for (const q of (item.quality || [])) qByKey[q.key] = q;
    const bs = item.base_stats || {};
    const baseKeys = Object.keys(bs);
    if (baseKeys.length) {
      this._ghSectionHead(box, "BASE STATS", "#8fd0ff");
      for (const k of baseKeys) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl";
        l.textContent = this._ghStatLabel(k);
        const r = document.createElement("span"); r.className = "ghMStatVal";
        const q = qByKey[k];
        const v = bs[k];
        const asPct = k.endsWith("_pct");
        if (q) {
          const perfect = q.pct >= 15;
          r.textContent = (asPct ? "+" : "") + q.to + (asPct ? "%" : "")
            + "  (stock " + q.from + " → " + q.to + (perfect ? " ★ PERFECT" : (" +" + q.pct + "%")) + ")";
          r.style.color = perfect ? "#ffd24a" : "#8fd0ff";
        } else {
          r.textContent = (typeof v === "number" && asPct ? "+" + v + "%" : String(v));
          r.style.color = "#c8d4e0";
        }
        const sk = item.skill, pts = k === "skill_power" && sk && (sk.regen_amount != null || sk.damage != null) ? Math.round(bs[k] * this.hullSize()) : 0;
        if (pts && pts !== Math.round(bs[k])) r.textContent += " · " + pts + " on this ship";   // a bigger hull drives a module harder
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    if (item.skill && item.skill.charges != null) {
      const row = document.createElement("div"); row.className = "ghMStatRow";
      const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = "Charges";
      const r = document.createElement("span"); r.className = "ghMStatVal";
      const cur = item.charges != null ? item.charges : item.skill.charges;
      r.textContent = cur + " / " + item.skill.charges + " (dock refill)";
      r.style.color = "#ffd24a";
      row.appendChild(l); row.appendChild(r); box.appendChild(row);
    }
    if (item.specials && item.specials.length) {
      this._ghSectionHead(box, "AFFIXES", "#7bd88f");
      for (const sp of item.specials) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl";
        l.textContent = this._ghStatLabel(sp.key);
        const r = document.createElement("span"); r.className = "ghMStatVal";
        r.textContent = (sp.val > 0 ? "+" : "") + sp.val + (sp.key.endsWith("_pct") ? "%" : "");
        r.style.color = "#57d1c9";
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
  },

  // ---- item modal ----
  _ghOpenModal(item, opts) {
    if (HEADLESS || typeof document === "undefined") return;
    const modal = document.getElementById("ghModal"); if (!modal) return;
    modal.innerHTML = "";
    const box = document.createElement("div"); box.className = "ghMBox";
    const badge = this._ghBadgeEl(item);
    badge.style.width = "36px"; badge.style.height = "36px"; badge.style.fontSize = "14px"; badge.style.borderRadius = "10px";
    box.appendChild(badge);
    const nm = document.createElement("div"); nm.className = "ghMName";
    nm.style.color = ghCol(item) || "#e8edf4"; nm.textContent = item.name;
    box.appendChild(nm);
    const rar = document.createElement("div"); rar.className = "ghMRar";
    rar.style.color = ghCol(item) || GH_RARITY.normal;
    let rarTxt = (GH_RARITY_LABEL[item.tier] || item.tier) + " · " + (item.cat || "misc");
    const grade = (typeof ForgeItemSystem !== "undefined" && ForgeItemSystem.qualityGradeLabel)
      ? ForgeItemSystem.qualityGradeLabel(item.quality) : null;
    if (grade) {
      rarTxt += " · " + grade;
      if (grade.indexOf("PERFECT") >= 0) rar.style.color = "#ffd24a";
    }
    rar.textContent = rarTxt;
    box.appendChild(rar);
    if (opts.buyMode && opts.buyPrice != null) {
      const val = document.createElement("div"); val.className = "ghMVal";
      val.textContent = opts.buyPrice + " cr";
      box.appendChild(val);
    } else if (!opts.buyMode && item.id != null) {   // drone factory modules are pseudo-items with no market value
      const val = document.createElement("div"); val.className = "ghMVal";
      val.textContent = ForgeItemSystem.getItemValue(item) + " cr";
      box.appendChild(val);
    }
    box.appendChild(document.createElement("hr")).className = "ghMSep";
    if (opts.buyStock != null) {
      const row = document.createElement("div"); row.className = "ghMStatRow";
      const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = "Station Stock";
      const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = "×" + opts.buyStock;
      row.appendChild(l); row.appendChild(r); box.appendChild(row);
    }
    if (opts.moduleRows) {
      for (const [lbl, v] of opts.moduleRows) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
        const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    if (item.weapon) {
      const w = item.weapon;
      const stats = [
        ["Type", w.type], ["Shield Dmg", w.dmgShield], ["Armor Dmg", w.dmgArmor],
        ["Hull Dmg", w.dmgHull || 0], ["Range", w.range], ["Fuel/Shot", w.fuelPerShot],
      ];
      if (w.aoe) stats.push(["AoE", w.aoe]);
      if (w.ammo != null) stats.push(["Ammo", item.ammo != null ? item.ammo : w.ammo]);
      for (const [lbl, v] of stats) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
        const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    if (item.skill) {
      const sk = item.skill;
      const stats = [["Skill", sk.skill_fn.replace(/_/g, " ")], ["Cooldown", (sk.cooldown_ms / 1000) + "s"]];
      if (sk.regen_amount) stats.push(["Amount", sk.regen_amount]);
      if (sk.fuel_amount) stats.push(["Fuel", sk.fuel_amount]);
      for (const [lbl, v] of stats) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
        const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    this._ghAppendItemStats(box, item);
    // ---- stat delta preview ("what this module does for THIS ship") ----
    if (opts.deltas && opts.deltas.length) {
      const sep = document.createElement("hr"); sep.className = "ghMSep"; box.appendChild(sep);
      const hd = document.createElement("div"); hd.className = "ghMRar"; hd.style.color = "#8fd0ff";
      hd.textContent = opts.deltaLabel || "ship impact";
      box.appendChild(hd);
      for (const dl of opts.deltas) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = dl.label;
        const r = document.createElement("span"); r.className = "ghMStatVal";
        const diff = Math.round((dl.to - dl.from) * 10) / 10;
        r.textContent = dl.from + " → " + dl.to + "  (" + (diff > 0 ? "+" : "") + diff + ")";
        r.style.color = diff > 0 !== !!dl.less ? "#7bd88f" : "#ff8a8a";
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    const acts = document.createElement("div"); acts.className = "ghMActions";
    if (opts.equipShip != null) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "EQUIP";
      b.addEventListener("click", () => {
        const ship = this.state.ships.find(sh => sh.id === opts.equipShip);
        const emptySlot = ship ? this.firstFitSlot(ship.slots, item, CONFIG.hulls[ship.hullKey]) : -1;
        if (emptySlot >= 0) { this.loadoutEquip(opts.equipShip, opts.invIdx, emptySlot); this._ghCloseModal(); this.renderLoadoutPanel(); }
        else { toast("no free slot for it — unequip one first"); sfx("warn"); }
      });
      acts.appendChild(b);
    }
    if (opts.unequipShip) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "UNEQUIP";
      b.addEventListener("click", () => { this.loadoutUnequip(opts.unequipShip.shipId, opts.unequipShip.slotIdx); this._ghCloseModal(); this.renderLoadoutPanel(); });
      acts.appendChild(b);
    }
    if (opts.fitDrone) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "FIT TO DRONE";
      b.addEventListener("click", () => {
        // Prefer live drone ref (covers reinforce-queue pages); fleetIdx is legacy hangar
        const d = opts.fitDrone.drone
          || this.state.playerFleet[opts.fitDrone.fleetIdx];
        if (d) this.droneFitModule(d, (d.loadout || []).length, opts.invIdx);
        this._ghCloseModal(); this.renderLoadoutPanel();
      });
      acts.appendChild(b);
    }
    if (opts.unfitDrone) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "UNEQUIP";
      b.addEventListener("click", () => {
        const d = opts.unfitDrone.drone
          || this.state.playerFleet[opts.unfitDrone.fleetIdx];
        if (d) this.droneUnequipModule(d, opts.unfitDrone.slotIdx);
        this._ghCloseModal(); this.renderLoadoutPanel();
      });
      acts.appendChild(b);
    }
    if (opts.fortifyEquip) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "FIT TO OUTPOST";
      b.addEventListener("click", () => {
        const o = this.dockedOutpost();
        if (o && this.fortifyEquipModule(o, opts.invIdx)) { this._ghCloseModal(); this.renderFortifyPanel(); }
      });
      acts.appendChild(b);
    }
    if (opts.unfitFortify) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "UNEQUIP";
      b.addEventListener("click", () => {
        const o = this.dockedOutpost();
        if (o) this.fortifyUnequipModule(o, opts.unfitFortify.slotIdx);
        this._ghCloseModal(); this.renderFortifyPanel();
      });
      acts.appendChild(b);
    }
    // fit a cargo module onto a specific berthed outpost drone (one button per berth)
    if (opts.fortifyDroneTargets) for (const t of opts.fortifyDroneTargets) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "FIT → " + t.label;
      b.addEventListener("click", () => {
        const o = this.dockedOutpost(), d = o && o.stationedDrones && o.stationedDrones[t.berthIdx];
        if (d) this.droneFitModule(d, (d.loadout || []).length, opts.invIdx);
        this._ghCloseModal(); this.renderFortifyPanel();
      });
      acts.appendChild(b);
    }
    if (opts.unfitOutpostDrone) {
      const b = document.createElement("button"); b.className = "eq"; b.textContent = "UNEQUIP";
      b.addEventListener("click", () => {
        const o = this.dockedOutpost(), d = o && o.stationedDrones && o.stationedDrones[opts.unfitOutpostDrone.berthIdx];
        if (d) this.droneUnequipModule(d, opts.unfitOutpostDrone.slotIdx);
        this._ghCloseModal(); this.renderFortifyPanel();
      });
      acts.appendChild(b);
    }
    // generic confirm action (e.g. salvage) — a colored YES button + BACK
    if (opts.confirm) {
      const b = document.createElement("button"); b.className = opts.confirm.danger ? "sl" : "eq";
      b.textContent = opts.confirm.label || "CONFIRM";
      b.addEventListener("click", () => { if (opts.confirm.onYes) opts.confirm.onYes(); this._ghCloseModal(); });
      acts.appendChild(b);
      const back = document.createElement("button"); back.textContent = "BACK";
      back.addEventListener("click", () => this._ghCloseModal());
      acts.appendChild(back);
    }
    if (opts.sell) {
      const sellVal = Math.round(ForgeItemSystem.getItemValue(item) * 0.7);
      const b = document.createElement("button"); b.className = "sl"; b.textContent = "SELL " + sellVal + "cr";
      b.addEventListener("click", () => { this._ghSellItem(opts.invIdx); });
      acts.appendChild(b);
    }
    if (opts.buyMode) {
      const unit = opts.buyPrice != null ? opts.buyPrice : 0;
      const qtyMax = Math.max(1, opts.qtyMax || 1);
      let qty = 1;
      const buyBtn = document.createElement("button"); buyBtn.className = "eq";
      const refreshBuy = () => {
        const total = unit * qty;
        const afford = unit === 0 || this.state.credits >= total;
        buyBtn.disabled = !afford;
        buyBtn.textContent = !afford ? "NOT ENOUGH CR"
          : "BUY" + (qty > 1 ? " ×" + qty : "") + (opts.buyPrice != null ? " · " + total + "cr" : "");
      };
      // quantity picker (stepper + slider) — only for stackable buys (bars)
      if (qtyMax > 1) {
        const wrap = document.createElement("div"); wrap.className = "ghMQty";
        const row = document.createElement("div"); row.className = "ghMQtyRow";
        const nLbl = document.createElement("span"); nLbl.className = "ghMQtyN";
        const tLbl = document.createElement("span"); tLbl.className = "ghMQtyTotal";
        row.appendChild(nLbl); row.appendChild(tLbl); wrap.appendChild(row);
        const step = document.createElement("div"); step.className = "ghMQtyStepper";
        const minus = document.createElement("button"); minus.textContent = "−";
        const slider = document.createElement("input"); slider.type = "range";
        slider.className = "ghMQtySlider"; slider.min = "1"; slider.max = String(qtyMax); slider.value = "1";
        const plus = document.createElement("button"); plus.textContent = "+";
        step.appendChild(minus); step.appendChild(slider); step.appendChild(plus); wrap.appendChild(step);
        const setQty = (n) => {
          qty = Math.max(1, Math.min(qtyMax, n | 0));
          slider.value = String(qty);
          nLbl.textContent = "×" + qty + " of " + qtyMax;
          tLbl.textContent = (unit * qty) + "cr";
          refreshBuy();
        };
        slider.addEventListener("input", () => setQty(+slider.value));
        minus.addEventListener("click", () => setQty(qty - 1));
        plus.addEventListener("click", () => setQty(qty + 1));
        box.appendChild(wrap);
        setQty(1);
      } else {
        refreshBuy();
      }
      buyBtn.addEventListener("click", () => { if (opts.onBuy) opts.onBuy(qty); this._ghCloseModal(); });
      acts.appendChild(buyBtn);
      const back = document.createElement("button"); back.textContent = "BACK";
      back.addEventListener("click", () => this._ghCloseModal());
      acts.appendChild(back);
    } else if (!opts.confirm) {   // confirm modals bring their own YES + BACK
      const close = document.createElement("button"); close.textContent = "CLOSE";
      close.addEventListener("click", () => this._ghCloseModal());
      acts.appendChild(close);
    }
    box.appendChild(acts);
    modal.appendChild(box);
    modal.classList.add("show");
    this._ghWireBackdrop(modal);
  },
  // Backdrop tap closes — wired ONCE, persistent. ({once:true} here was a trap:
  // any tap INSIDE the box consumed the listener doing nothing, and every
  // backdrop tap after that was dead — a fullscreen invisible click-eater
  // sitting over the dock tabs until the player found the CLOSE button.)
  _ghWireBackdrop(modal) {
    if (modal._backdropWired) return;
    modal._backdropWired = true;
    modal.addEventListener("click", (e) => { if (e.target === modal) this._ghCloseModal(); });
  },
  _ghCloseModal() {
    if (HEADLESS || typeof document === "undefined") return;
    const modal = document.getElementById("ghModal");
    if (modal) { modal.classList.remove("show"); modal.innerHTML = ""; }
  },
  _ghOpenStoreModal(item, storeIdx) {
    if (HEADLESS || typeof document === "undefined") return;
    const modal = document.getElementById("ghModal"); if (!modal) return;
    modal.innerHTML = "";
    const box = document.createElement("div"); box.className = "ghMBox";
    const badge = this._ghBadgeEl(item);
    badge.style.width = "36px"; badge.style.height = "36px"; badge.style.fontSize = "14px"; badge.style.borderRadius = "10px";
    box.appendChild(badge);
    const nm = document.createElement("div"); nm.className = "ghMName";
    nm.style.color = ghCol(item) || "#e8edf4"; nm.textContent = item.name;
    box.appendChild(nm);
    const rar = document.createElement("div"); rar.className = "ghMRar";
    rar.style.color = ghCol(item) || GH_RARITY.normal;
    let rarTxt = (GH_RARITY_LABEL[item.tier] || item.tier) + " · " + (item.cat || "misc");
    const grade = (typeof ForgeItemSystem !== "undefined" && ForgeItemSystem.qualityGradeLabel)
      ? ForgeItemSystem.qualityGradeLabel(item.quality) : null;
    if (grade) {
      rarTxt += " · " + grade;
      if (grade.indexOf("PERFECT") >= 0) rar.style.color = "#ffd24a";
    }
    rar.textContent = rarTxt;
    box.appendChild(rar);
    const price = ForgeStore.buyPrice(item);
    const val = document.createElement("div"); val.className = "ghMVal";
    val.textContent = price + " cr";
    box.appendChild(val);
    box.appendChild(document.createElement("hr")).className = "ghMSep";
    if (item.weapon) {
      const w = item.weapon;
      for (const [lbl, v] of [["Type", w.type], ["Shield Dmg", w.dmgShield], ["Armor Dmg", w.dmgArmor],
        ["Hull Dmg", w.dmgHull || 0], ["Range", w.range], ["Fuel/Shot", w.fuelPerShot]]) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
        const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    if (item.skill) {
      const sk = item.skill;
      for (const [lbl, v] of [["Skill", sk.skill_fn.replace(/_/g, " ")], ["Cooldown", (sk.cooldown_ms / 1000) + "s"]]) {
        const row = document.createElement("div"); row.className = "ghMStatRow";
        const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
        const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
        row.appendChild(l); row.appendChild(r); box.appendChild(row);
      }
    }
    this._ghAppendItemStats(box, item);
    const acts = document.createElement("div"); acts.className = "ghMActions";
    const s = this.state;
    const canAfford = s.credits >= price;
    const buyBtn = document.createElement("button"); buyBtn.className = "eq";
    buyBtn.textContent = canAfford ? "BUY " + price + "cr" : "NOT ENOUGH CR";
    buyBtn.disabled = !canAfford;   // inventory is unlimited (no cargo hold)
    buyBtn.addEventListener("click", () => {
      const r = ForgeStore.buyItem(storeIdx, this.state);
      if (!r.success) {
        if (r.reason === "insufficient credits") { sfx("warn"); toast("NOT ENOUGH CREDITS", "#ff5060"); }
        else if (r.reason === "inventory full") { sfx("warn"); toast("CARGO FULL", "#ff5060"); }
      } else {
        sfx("buy"); toast("+1 " + r.item.name, "#7bd88f"); toast("-" + r.price + "cr", "#ffd27a");
        this.gainRep("buy"); this.checkWin();
      }
      this._ghCloseModal(); this.renderStorePanel();
    });
    acts.appendChild(buyBtn);
    const close = document.createElement("button"); close.textContent = "CLOSE";
    close.addEventListener("click", () => this._ghCloseModal());
    acts.appendChild(close);
    box.appendChild(acts);
    modal.appendChild(box);
    modal.classList.add("show");
    this._ghWireBackdrop(modal);
  },
  // ---- stat delta preview: swap ONE slot on a copy and diff the derivation ----
  _loShipDeltas(ship, nextSlots) {
    const base = (CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture).baseShip;
    const cur = ForgeEquipment.applyItemsToStats(base, ship.slots.filter(Boolean));
    const nxt = ForgeEquipment.applyItemsToStats(base, nextSlots.filter(Boolean));
    const r1 = v => Math.round(v * 10) / 10;
    const rows = [];
    const dps0 = this._ghComputeDps(cur, ship.slots), dps1 = this._ghComputeDps(nxt, nextSlots);
    if (dps0 !== dps1) rows.push({ label: "DPS", from: dps0, to: dps1 });
    const KEYS = [["Shield", "shieldMax"], ["Sh.Regen", "shieldRegen"], ["Armor", "armorMax"], ["Hull", "hullMax"],
                  ["Fuel", "fuelMax"], ["Solar", "solarRegen"], ["Thrust", "thrust"], ["Turn", "turnSpeed"],
                  ["Scan", "scanRange"], ["T.Range", "tractorRange"], ["T.Power", "tractorStr"],
                  ["Fuel Use", "fuelCostK"], ["Wpn Dmg", "weaponDmg"], ["Fire Rate", "fireRate"]];
    for (const [label, key] of KEYS) {
      const a = r1(cur[key] || 0), b = r1(nxt[key] || 0);
      if (a !== b) rows.push({ label, from: a, to: b, less: key === "fuelCostK" });   // less: the less the better
    }
    for (const rk of ["shield", "armor"]) {
      const a = Math.round((cur.res[rk] || 0) * 100), b = Math.round((nxt.res[rk] || 0) * 100);
      if (a !== b) rows.push({ label: rk + " resist %", from: a, to: b });
    }
    // tow slots come from a game-side affix, not the engine derivation
    const t0 = this._sumAttr(ship.slots.filter(Boolean), "tractor_slots_flat"),
          t1 = this._sumAttr(nextSlots.filter(Boolean), "tractor_slots_flat");
    if (t0 !== t1) {
      const bt = (CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture).baseTows;
      rows.push({ label: "Tow Slots", from: Math.min(6, bt + t0), to: Math.min(6, bt + t1) });
    }
    const rad0 = this._sumAttr(ship.slots.filter(Boolean), "radio_range_pct"),
          rad1 = this._sumAttr(nextSlots.filter(Boolean), "radio_range_pct");
    if (rad0 !== rad1) {
      const baseR = (typeof FLEET !== "undefined" && FLEET.radioRange) || 1900;
      rows.push({ label: "Radio", from: Math.round(baseR * (1 + rad0 / 100)), to: Math.round(baseR * (1 + rad1 / 100)) });
    }
    return rows;
  },

  // ---- portrait: the ship or drone as a model, turning, over the backdrop rings ----
  _loModel(page) {
    return page.kind === "ship" ? (page.ship && page.ship.hullKey) || "vulture"
      : "drone_" + this.droneClass(page.drone) + "_t" + (page.drone.tier || 0);
  },
  _loTurn(lo) {
    const page = lo._page; if (!page) return;
    if (SHOWROOM.tick(lo.canvas, page.drone || page.ship, this._loModel(page), page.drone ? page.drone.loadout : page.ship && page.ship.slots, lo._near))
      this._loDrawPortrait(page);
  },
  _loDrawPortrait(page) {
    const lo = this._loadoutDOM(); if (!lo || !lo.canvas || !lo.canvas.getContext) return;
    const { g, W, H } = SHOWROOM.page(lo.canvas);
    const cx = W / 2, cy = H / 2;
    // hangar-bay backdrop: soft glow + dashed cradle rings
    const glow = g.createRadialGradient(cx, cy, 8, cx, cy, W * 0.48);
    glow.addColorStop(0, "rgba(87,209,201,0.14)"); glow.addColorStop(1, "rgba(87,209,201,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(143,208,255,0.22)"; g.lineWidth = 2; g.setLineDash([6, 8]);
    g.beginPath(); g.arc(cx, cy, W * 0.40, 0, TAU); g.stroke();
    g.setLineDash([2, 10]);
    g.beginPath(); g.arc(cx, cy, W * 0.30, 0, TAU); g.stroke();
    g.setLineDash([]);
    if (page.kind === "drone") {
      const ringCol = (DRONES.tierCol && DRONES.tierCol[page.drone.tier]) || "#8a8f98";
      g.strokeStyle = ringCol; g.globalAlpha = 0.85; g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, W * 0.36, 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    if (SHOWROOM.draw(g, cx, cy, W * 0.84, H * 0.84)) return;
    // Until the model is built, and without WebGL: the old pictures.
    if (page.kind === "drone") SPRITES.draw(g, "drone", cx, cy, 2.6, -Math.PI / 2);
    else if (!ART.draw(g, "ship_" + this._loModel(page), cx, cy, W * 0.80, 0))
      SPRITES.draw(g, "ship", cx, cy, 2.6, -Math.PI / 2);
  },

  _loSlotEl(parent, item, data, emptyLabel) {
    const el = document.createElement("div"); el.className = "ghSlot loSlot";
    for (const [k, v] of Object.entries(data)) el.dataset[k] = v;
    el.classList.toggle("filled", !!item);
    if (item) {
      const badge = this._ghBadgeEl(item);
      badge.style.borderColor = ghCol(item) || GH_RARITY.normal;
      badge.style.boxShadow = "0 0 6px " + (ghCol(item) || GH_RARITY.normal);
      el.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghSlotName"; nm.textContent = item.name;
      nm.style.color = ghCol(item) || "#c7d2e0";
      el.appendChild(nm);
      el.style.borderColor = ghCol(item) || "#2c4a6a";
    } else {
      const e = document.createElement("span"); e.className = "ghEmpty"; e.textContent = emptyLabel || "— empty —";
      el.appendChild(e);
    }
    parent.appendChild(el);
    return el;
  },

  // The whole panel: carousel header, portrait, flanking slots, stat bars, cargo.
  renderLoadoutPanel() {
    const lo = this._loadoutDOM(); if (!lo) return;
    const s = this.state, page = this._loPage(); if (!page) return;
    const pages = this._loPages(), ui = this._loUI;
    lo.cred.textContent = Math.round(s.credits);
    lo.fuel.textContent = Math.round(s.fuel) + "/" + Math.round(s.fuelMax);
    lo.pageLbl.textContent = (ui.idx + 1) + " / " + pages.length;

    // ---- portrait + identity ----
    const n = pages.length;
    lo._page = page; lo._near = n > 1 ? [pages[(ui.idx + 1) % n], pages[(ui.idx + n - 1) % n]].map(p => this._loModel(p)) : [];
    SHOWROOM.repaint();   // syncLoadoutDOM paints it
    this._loRenderWingDots(page);
    lo.slotsGrid.innerHTML = "";
    if (page.kind === "ship") {
      const ship = page.ship, hull = CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture;
      const isActive = ship.id === s.activeShipId;
      lo.shipName.textContent = ship.name;
      lo.shipName.style.color = "#8fd0ff";
      lo.shipSub.textContent = hull.desc + " · hull " + hull.baseShip.hullMax;
      lo.activeBtn.style.display = "";
      lo.activeBtn.textContent = isActive ? "★ ACTIVE SHIP" : "SET ACTIVE";
      lo.activeBtn.classList.toggle("on", isActive);
      lo.activeBtn.disabled = isActive;
      const nW = this.hullWeaponSlots ? this.hullWeaponSlots(hull) : 2;
      const nS = this.hullSystemSlots ? this.hullSystemSlots(hull) : 1;
      const addRow = (label, start, count, emptyLbl) => {
        const wrap = document.createElement("div"); wrap.className = "loSlotBand";
        const lbl = document.createElement("div"); lbl.className = "loSlotBandLbl"; lbl.textContent = label;
        wrap.appendChild(lbl);
        const row = document.createElement("div"); row.className = "loSlotRow";
        for (let i = 0; i < count; i++)
          this._loSlotEl(row, ship.slots[start + i], { slot: String(start + i) }, emptyLbl + " " + (i + 1));
        wrap.appendChild(row);
        lo.slotsGrid.appendChild(wrap);
      };
      addRow("GUNS", 0, nW, "gun");
      addRow("SYSTEMS", nW, nS, "sys");
    } else {
      const d = page.drone, spec = DRONES.tiers[d.tier];
      const roleLbl = {
        escort: "WING · " + this.droneLabel(d), hangar: "IN HANGAR",
        trade: "ON TRADE RUN", claim: "CLAIM READY",
        reinforce: "REINFORCE QUEUE", stationed: "STATIONED", snd: "SEARCH & DESTROY",
      }[d.role] || d.role;
      const fromQueue = page.source === "reinforce";
      lo.shipName.textContent = spec.name + " Drone";
      lo.shipName.style.color = (DRONES.tierCol && DRONES.tierCol[d.tier]) || FLEET.trail;
      lo.shipSub.textContent = "T" + d.tier + " companion · "
        + (fromQueue
          ? ("REINFORCE · " + (page.netLabel || "network") + " (editable until berth)")
          : roleLbl);
      lo.activeBtn.style.display = "none";
      // DRONES.slotCount UNTYPED module slots — any module fits any slot. Each
      // filled slot is labelled by what it actually does (its module's behaviour).
      d.loadout = d.loadout || [];
      for (let i = 0; i < DRONES.slotCount; i++) {
        const m = d.loadout[i] || null;
        const label = m ? m.type.toUpperCase() : "SLOT " + (i + 1);
        this._loSlotEl(lo.slotsGrid, m && (m.srcItem || { name: m.name, tier: "normal", cat: m.type === "weapon" ? "weapons" : "utility" }),
          { dslot: String(i) }, label);
      }
    }

    // ---- stat readout ----
    lo.stats.innerHTML = "";
    const bar = (label, val, max, col) => {
      const row = document.createElement("div"); row.className = "ghStatRow";
      const lbl = document.createElement("span"); lbl.className = "ghStatLabel"; lbl.textContent = label;
      const barOut = document.createElement("div"); barOut.className = "ghStatBarOut";
      const barFill = document.createElement("div"); barFill.className = "ghStatBarFill";
      barFill.style.width = Math.min(100, (val / max) * 100) + "%";
      barFill.style.background = col;
      barOut.appendChild(barFill);
      const valEl = document.createElement("span"); valEl.className = "ghStatVal"; valEl.style.color = col;
      valEl.textContent = val;
      row.appendChild(lbl); row.appendChild(barOut); row.appendChild(valEl);
      lo.stats.appendChild(row);
    };
    if (page.kind === "ship") {
      const ship = page.ship, hull = CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture;
      const d = this._loShipStats(ship);
      const isActive = ship.id === s.activeShipId;
      const tows = isActive ? s.towsCap : Math.min(6, hull.baseTows + this._sumAttr(ship.slots.filter(Boolean), "tractor_slots_flat"));
      bar("DPS", this._ghComputeDps(d, ship.slots), 60, "#ff5060");
      bar("Shield", Math.round(d.shieldMax), Math.max(300, d.shieldMax), "#57d1c9");
      bar("Armor", Math.round(d.armorMax), Math.max(300, d.armorMax), "#ffd24a");
      bar("Hull", Math.round(d.hullMax), Math.max(300, d.hullMax), "#7bd88f");
      bar("Speed", Math.round(d.thrust * 2), 600, "#8fd0ff");
      bar("Fuel", Math.round(d.fuelMax), 300, "#c7d2e0");
      bar("T.Range", Math.round(d.tractorRange), 1200, "#9ab8e0");
      bar("T.Slots", tows, 6, "#9ab8e0");
      const wtype = this._ghWeaponType(ship.slots);
      if (wtype !== "none") {
        const wt = document.createElement("div"); wt.className = "ghWeaponType";
        wt.textContent = "Weapon: " + wtype.toUpperCase();
        lo.stats.appendChild(wt);
        // Per-layer DPS: a single "DPS" number can't show that a laser shreds
        // shields but crawls through armor. This split tells the pilot which gun
        // to bring for which enemy (shield tank vs armor tank vs balanced).
        const ly = this._ghLayerDps(d, ship.slots);
        if (ly) {
          const el = document.createElement("div"); el.className = "ghWeaponType";
          el.style.fontSize = "11px"; el.style.opacity = "0.85";
          el.innerHTML = `vs <span style="color:#57d1c9">shield ${ly.shield}</span> · ` +
            `<span style="color:#ffd24a">armor ${ly.armor}</span> · ` +
            `<span style="color:#7bd88f">hull ${ly.hull}</span> dps`;
          lo.stats.appendChild(el);
        }
      }
    } else {
      const d = page.drone, spec = DRONES.tiers[d.tier];
      const { dps, repair, shield, max } = this._droneStats(d);
      bar("DPS", dps, 40, "#ff5060");
      bar("HP", Math.round(d.hp), d.maxHp, "#7bd88f");
      if (repair) bar("Repair", repair, max, "#7bd88f");   // only shown once a repair module is fitted
      bar("Shield", Math.round(d.shield), Math.max(1, d.maxShield), "#57d1c9");
      if (shield) bar("Shield/s", shield, max, "#57d1c9");
      bar("Fuel", Math.round(d.fuel), d.maxFuel, "#c7d2e0");
      const wt = document.createElement("div"); wt.className = "ghWeaponType";
      wt.textContent = "Trade payout " + spec.payout + "cr · survival " + Math.round(spec.successRate * 100) + "%";
      lo.stats.appendChild(wt);
    }

    // ---- cargo grid (ore stacks sell on tap; items open the fit modal) ----
    lo.inv.innerHTML = "";
    const oreTypes = Object.keys(s.ore).filter(t => s.ore[t] && s.ore[t].count > 0);
    for (const type of oreTypes) {
      const ring = CONFIG.rings.find(r => r.type === type);
      if (!ring) continue;
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.oreType = type;
      const badge = document.createElement("span"); badge.className = "ghBadge"; badge.style.background = ring.col; badge.textContent = "OR";
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.textContent = (CONFIG.oreNames[type] || type) + " ×" + s.ore[type].count;
      tile.appendChild(nm);
      tile.style.borderColor = ring.col;
      lo.inv.appendChild(tile);
    }
    if (!s.inventory.length && !oreTypes.length) {
      const note = document.createElement("div"); note.className = "ghNote";
      note.style.gridColumn = "1 / -1";
      note.textContent = "cargo empty";
      lo.inv.appendChild(note);
    }
    this._invSortedForDisplay().forEach(({ item, idx }) => {
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.inv = String(idx);
      const badge = this._ghBadgeEl(item);
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "12px"; badge.style.borderRadius = "8px";
      badge.style.boxShadow = "0 0 6px " + (ghCol(item) || GH_RARITY.normal);
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.style.color = ghCol(item) || "#c7d2e0";
      nm.textContent = item.name;
      tile.appendChild(nm);
      tile.style.borderColor = ghCol(item) || "#223047";
      lo.inv.appendChild(tile);
    });
  },

  // Cargo display order, shared by every panel that grids the hold (LOADOUT,
  // FORTIFY): best first — rarity tier, then raw strength within a tier. Returns
  // {item, idx} pairs carrying the ORIGINAL s.inventory index, because every
  // tap/drag handler keys off tile.dataset.inv to find the item again.
  _invSortedForDisplay() {
    const TIER_RANK = { elite: 3, unique: 2, rare: 1, normal: 0 };
    return this.state.inventory.map((item, idx) => ({ item, idx })).sort((a, b) => {
      const tDiff = (TIER_RANK[b.item.tier] || 0) - (TIER_RANK[a.item.tier] || 0);
      if (tDiff !== 0) return tDiff;
      return this._invStrength(b.item) - this._invStrength(a.item);
    });
  },

  _invStrength(item) {
    if (item.cat === "weapons" && item.weapon) {
      const w = item.weapon;
      const dmg = (w.dmgShield || 0) + (w.dmgArmor || 0) + (w.dmgHull || 0);
      let dps = dmg / ((w.fireRate_ms || 1000) / 1000);
      for (const sp of item.specials) {
        if (sp.key === "damage_pct") dps *= (1 + sp.val / 100);
      }
      return dps;
    }
    if (item.cat === "armor") {
      let hp = item.base_stats.armor_hp || 0;
      for (const sp of item.specials) {
        if (sp.key === "armor_hp") hp += sp.val;
      }
      return hp;
    }
    return item.value || 0;
  },

  // ---- equip / unequip actions (flat ForgeEquipment rack) ----
  gearEquip(invIdx, slotIndex) {
    const s = this.state;
    const item = s.inventory[invIdx]; if (!item) return false;
    if (slotIndex == null || slotIndex < 0)
      slotIndex = this.firstFitSlot(ForgeEquipment.getEquipped().slots, item, this.activeHull());
    if (slotIndex < 0) { toast("no matching slot — guns up, systems down"); sfx("warn"); return false; }
    if (!this.itemFitsSlot(item, slotIndex, this.activeHull())) {
      toast(this.slotKind(slotIndex) === "weapon" ? "gun hardpoint — weapons only" : "system bay — no guns");
      sfx("warn"); return false;
    }
    const r = ForgeEquipment.equip(slotIndex, item);
    if (!r.ok) { toast(r.reason || "can't equip"); sfx("warn"); return false; }
    s.inventory.splice(invIdx, 1);
    if (r.swapped) s.inventory.push(r.swapped);   // displaced module returns to cargo
    this._syncActiveShipSlots();
    sfx("grab"); this.recomputeDerived(); this.checkWin();
    this.renderLoadoutPanel();
    return true;
  },
  gearUnequip(slotIndex) {
    const s = this.state;
    const r = ForgeEquipment.unequip(slotIndex);
    if (!r.ok) return false;
    s.inventory.push(r.item);
    this._syncActiveShipSlots();
    sfx("drop"); this.recomputeDerived();
    this.renderLoadoutPanel();
    return true;
  },

  // ---- ship-aware equip paths (loadout screen) --------------------------------
  // Active ship → the live-rack primitives above. Inactive ship → pure array
  // moves on ship.slots ↔ s.inventory: no ForgeEquipment, no recomputeDerived —
  // the live rack must never notice another ship's refit.
  loadoutEquip(shipId, invIdx, slotIndex) {
    const s = this.state;
    if (shipId === s.activeShipId) return this.gearEquip(invIdx, slotIndex);
    const ship = s.ships.find(sh => sh.id === shipId); if (!ship) return false;
    const item = s.inventory[invIdx]; if (!item) return false;
    const hull = CONFIG.hulls[ship.hullKey] || CONFIG.hulls.vulture;
    if (slotIndex == null || slotIndex < 0) slotIndex = this.firstFitSlot(ship.slots, item, hull);
    if (slotIndex < 0 || slotIndex >= ship.slots.length) { toast("no matching slot"); sfx("warn"); return false; }
    if (!this.itemFitsSlot(item, slotIndex, hull)) {
      toast(this.slotKind(slotIndex, hull) === "weapon" ? "gun hardpoint — weapons only" : "system bay — no guns");
      sfx("warn"); return false;
    }
    s.inventory.splice(invIdx, 1);
    const swapped = ship.slots[slotIndex];
    ship.slots[slotIndex] = item;
    if (swapped) s.inventory.push(swapped);
    sfx("grab");
    return true;
  },
  loadoutUnequip(shipId, slotIndex) {
    const s = this.state;
    if (shipId === s.activeShipId) return this.gearUnequip(slotIndex);
    const ship = s.ships.find(sh => sh.id === shipId); if (!ship) return false;
    const item = ship.slots[slotIndex]; if (!item) return false;
    ship.slots[slotIndex] = null;
    s.inventory.push(item);
    sfx("drop");
    return true;
  },

  // ---- Long-press to open stat modal on any .ghTile container ----
  _attachLongPress(container) {
    if (!container || HEADLESS || typeof document === "undefined") return;
    let timer = null, startX = 0, startY = 0, lastLpMs = 0;
    container.addEventListener("touchstart", (e) => {
      const tile = e.target.closest && e.target.closest(".ghTile");
      if (!tile) { timer = null; return; }
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      timer = setTimeout(() => {
        timer = null; lastLpMs = Date.now();
        this._onLongPressTile(tile);
      }, 490);
    }, { passive: true });
    container.addEventListener("touchmove", (e) => {
      if (!timer) return;
      const dx = e.touches[0].clientX - startX, dy = e.touches[0].clientY - startY;
      if (Math.hypot(dx, dy) > 10) { clearTimeout(timer); timer = null; }
    }, { passive: true });
    container.addEventListener("touchend", () => { clearTimeout(timer); timer = null; }, { passive: true });
    container.addEventListener("touchcancel", () => { clearTimeout(timer); timer = null; }, { passive: true });
    // suppress the click that fires after long-press touchend
    container.addEventListener("click", (e) => {
      if (Date.now() - lastLpMs < 400) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
  },
  _onLongPressTile(tile) {
    const s = this.state;
    // loadout inventory tile → open fit/sell modal (same as tap)
    if (tile.dataset.inv != null) {
      const item = s.inventory[+tile.dataset.inv]; if (!item) return;
      const page = this._loPage ? this._loPage() : null;
      if (page && page.kind === "ship") {
        const ship = page.ship, empty = ship.slots.indexOf(null);
        let deltas = null;
        if (empty >= 0) { const ns = ship.slots.slice(); ns[empty] = item; deltas = this._loShipDeltas(ship, ns); }
        this._ghOpenModal(item, { equipShip: ship.id, sell: true, invIdx: +tile.dataset.inv,
          deltas, deltaLabel: "if equipped on " + ship.name });
      } else {
        this._ghOpenModal(item, { sell: true, invIdx: +tile.dataset.inv });
      }
      return;
    }
    // store stock tile (module) → open buy modal
    if (tile.dataset.storeIdx != null) {
      const station = this._dockStation();
      const item = station && station.stock && station.stock[+tile.dataset.storeIdx];
      if (!item) return;
      this._ghOpenStoreModal(item, +tile.dataset.storeIdx); return;
    }
    // cargo tile → open sell modal
    if (tile.dataset.cargoIdx != null) {
      const item = s.inventory[+tile.dataset.cargoIdx]; if (!item) return;
      this._ghOpenModal(item, { sell: true, invIdx: +tile.dataset.cargoIdx }); return;
    }
    // material bar tile → info toast
    if (tile.dataset.bar) {
      const type = tile.dataset.bar, price = ForgeStore.barBuyPrice(type);
      const have = (s.refinedBars && s.refinedBars[type]) || 0;
      const station = this._dockStation();
      const left = ((station && station.barStock) || {})[type] || 0;
      toast(type + " bar · " + price + "cr · own " + have + " · stock " + left, "#57d1c9");
    }
  },

  // ---- DOM event wiring (boot-time, non-headless) ----
  wireLoadoutDOM() {
    const lo = this._loadoutDOM(); if (!lo) return;
    const panel = lo.panel;

    // Every dock tab: on a phone the header is one scrolling row and Launch is its
    // last button, so it stays pinned to the right edge while the tabs scroll. The
    // short title makes room for the first tab to show beside it.
    for (const head of document.querySelectorAll("#loHead,#stHead,#drHead,#ftHead,#ctHead,#wpHead,#spHead,#foHead")) {
      if (innerWidth <= 600) { const h1 = head.querySelector("h1"); h1.textContent = h1.textContent.split(" · ").pop(); }
      const go = head.querySelector(".ghBtn.go");   // the battle hub has none: its matches launch
      if (go) Object.assign(go.style, { position: "sticky", right: "0", flex: "none",
        alignSelf: "stretch", boxShadow: "-4px 0 8px 8px #0a1120, 12px 0 0 #0a1120" });
    }

    // header: tab buttons + launch
    panel.querySelectorAll(".ghTab").forEach(btn => {
      btn.addEventListener("click", () => this.setDockTab(btn.dataset.tab));
    });
    const launch = document.getElementById("loLaunch");
    if (launch) launch.addEventListener("click", () => { input.closeMenu = true; });

    // carousel arrows + SET ACTIVE
    const prev = document.getElementById("loPrev"), next = document.getElementById("loNext");
    // Flipping to another page shows a different rack — start it at the top.
    const flip = (dir) => {
      this._loUI = this._loUI || { idx: 0 };
      this._loUI.idx += dir;
      sfx("grab");
      this.renderLoadoutPanel();
      const body = document.getElementById("loBody");
      if (body) body.scrollTop = 0;
    };
    if (prev) prev.addEventListener("click", () => flip(-1));
    if (next) next.addEventListener("click", () => flip(1));
    if (lo.activeBtn) lo.activeBtn.addEventListener("click", () => {
      const page = this._loPage();
      if (page && page.kind === "ship" && this.switchActiveShip(page.ship.id).ok) this.renderLoadoutPanel();
    });

    // tap a cargo tile → fit/sell modal (with the delta preview for the shown ship)
    lo.inv.addEventListener("click", (e) => {
      const tile = e.target.closest ? e.target.closest(".ghTile") : null;
      if (!tile) return;
      if (tile.dataset.oreType) {
        this.sellOre(tile.dataset.oreType); this.renderLoadoutPanel(); return;
      }
      if (tile.dataset.inv == null) return;
      const idx = +tile.dataset.inv;
      const item = this.state.inventory[idx]; if (!item) return;
      const page = this._loPage(); if (!page) return;
      if (page.kind === "ship") {
        const ship = page.ship, empty = ship.slots.indexOf(null);
        let deltas = null;
        if (empty >= 0) {
          const nextSlots = ship.slots.slice(); nextSlots[empty] = item;
          deltas = this._loShipDeltas(ship, nextSlots);
        }
        this._ghOpenModal(item, { equipShip: ship.id, sell: true, invIdx: idx,
          deltas, deltaLabel: "if equipped on " + ship.name });
      } else {
        // any module fits any slot: classify what it WOULD do, then fit to the next free slot
        const m = this.fleetItemToModule(item);
        const full = (page.drone.loadout || []).length >= DRONES.slotCount;
        const rows = m ? [[m.type + " fit", m.type === "weapon" ? m.dmg + " dmg @ " + m.fireRate + "/s" : "+" + m.amount + "/s"]] : [];
        if (full) rows.push(["slots", "full — unfit one first"]);
        this._ghOpenModal(item, {
          fitDrone: (m && !full) ? { drone: page.drone, fleetIdx: page.fleetIdx } : null,
          sell: true, invIdx: idx, moduleRows: rows,
        });
      }
    });

    // tap a slot → contribution modal (UNEQUIP + what-it's-doing deltas)
    const onSlotTap = (e) => {
      const slotEl = e.target.closest ? e.target.closest(".loSlot") : null;
      if (!slotEl) return;
      const page = this._loPage(); if (!page) return;
      if (page.kind === "ship" && slotEl.dataset.slot != null) {
        const ship = page.ship, si = +slotEl.dataset.slot, item = ship.slots[si];
        if (!item) { toast("tap a cargo item to fit this slot"); return; }
        const without = ship.slots.slice(); without[si] = null;
        this._ghOpenModal(item, { unequipShip: { shipId: ship.id, slotIdx: si },
          deltas: this._loShipDeltas(ship, without), deltaLabel: "if unequipped" });
      } else if (page.kind === "drone" && slotEl.dataset.dslot != null) {
        const d = page.drone, si = +slotEl.dataset.dslot;
        const mod = (d.loadout || [])[si];
        if (!mod) { toast("tap a cargo item to fit this slot"); return; }
        const rows = [[mod.type, mod.type === "weapon" ? mod.dmg + " dmg @ " + mod.fireRate + "/s" : "+" + mod.amount + "/s"],
                      ["fuel/tick", mod.fuelCost]];
        // every slot — factory built-in or player-fitted — can be unequipped now
        const modalItem = mod.srcItem || { name: mod.name, tier: "normal", cat: mod.type === "weapon" ? "weapons" : "utility" };
        this._ghOpenModal(modalItem, {
          unfitDrone: { drone: d, fleetIdx: page.fleetIdx, slotIdx: si },
          moduleRows: rows,
        });
      }
    };
    lo.slotsGrid.addEventListener("click", onSlotTap);
    this._attachLongPress(lo.inv);

    // Touch drag-and-drop (covers both loadout and store; safe to init once here)
    this._initTouchDragDrop();
  },

  // ---- Touch drag-and-drop for mobile dock panels ----
  // Inventory → slot:   drag a cargo tile onto an equipment slot to equip
  // Slot → slot:        drag between equipment slots to swap their contents
  // Slot → cargo area:  drag out of a slot to unequip back to cargo
  // Store cargo → sell zone: drag a cargo tile onto #stSellZone to sell instantly
  _initTouchDragDrop() {
    if (HEADLESS || typeof document === "undefined") return;
    if (this._ddInited) return; this._ddInited = true;

    const ghost = document.getElementById("ddGhost");
    if (!ghost) return;

    let drag = null;
    const THRESH = 12; // px of movement before drag activates

    // Hide ghost to sample what's under the pointer, then restore
    const elUnder = (x, y) => {
      const prev = ghost.style.display;
      ghost.style.display = "none";
      const el = document.elementFromPoint(x, y);
      ghost.style.display = prev;
      return el;
    };
    const clearOver = () => {
      document.querySelectorAll(".ddOver").forEach(e => e.classList.remove("ddOver"));
    };

    // Nearest scrollable ancestor that still has room to scroll (or null).
    const scrollerFor = (el) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.scrollHeight - n.clientHeight <= 2) continue;
        const oy = getComputedStyle(n).overflowY;
        if (oy === "auto" || oy === "scroll") return n;
      }
      return null;
    };

    // Shared pointer logic — touch and mouse both funnel through these three.
    const processDragStart = (x, y, isTouch) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return;

      const tile = el.closest && el.closest(".ghTile");
      const slot = el.closest && el.closest(".ghSlot.loSlot");
      // Remembered so a touch swipe can be handed back to the list (see move).
      const scroller = isTouch ? scrollerFor(el) : null;

      if (tile && tile.dataset.inv != null) {
        // Inventory tile in loadout panel
        const idx = +tile.dataset.inv;
        const item = this.state.inventory[idx]; if (!item) return;
        drag = { kind: "inv", idx, name: item.name, sx: x, sy: y, moved: false };
      } else if (tile && tile.dataset.cargoIdx != null) {
        // Cargo tile in store panel
        const idx = +tile.dataset.cargoIdx;
        const item = this.state.inventory[idx]; if (!item) return;
        drag = { kind: "cargo", idx, name: item.name, sx: x, sy: y, moved: false };
      } else if (slot && slot.dataset.slot != null) {
        // Ship equipment slot → drag to swap with another slot or unequip to cargo
        const page = this._loPage();
        if (!page || page.kind !== "ship") return;
        const si = +slot.dataset.slot;
        const item = page.ship.slots[si]; if (!item) return;
        drag = { kind: "slot", si, shipId: page.ship.id, name: item.name, sx: x, sy: y, moved: false };
      } else if (slot && slot.dataset.berth != null) {
        // Outpost berth drone module slot (fortify) — test berth BEFORE dslot,
        // berth slots carry both. Context = docked outpost, never _loPage().
        const o = this.dockedOutpost(); if (!o) return;
        const bi = +slot.dataset.berth, di = +slot.dataset.dslot;
        const d = o.stationedDrones[bi], mod = d && (d.loadout || [])[di]; if (!mod) return;
        drag = { kind: "bslot", bi, di, name: mod.name, sx: x, sy: y, moved: false };
      } else if (slot && slot.dataset.dslot != null) {
        // Drone module slot → drag to reorder or drop on cargo to unequip
        // (works for hangar fleetIdx pages and reinforce-queue pages)
        const page = this._loPage();
        if (!page || page.kind !== "drone") return;
        const di = +slot.dataset.dslot;
        const mod = (page.drone.loadout || [])[di]; if (!mod) return;
        drag = {
          kind: "dslot", di, fleetIdx: page.fleetIdx, drone: page.drone,
          name: mod.name, sx: x, sy: y, moved: false,
        };
      } else {
        // Fleet Command: drag a wing/hangar card between #ftWingSec / #ftHangarSec.
        // Ignore presses that started on a button (JOIN WING / DISMISS / …).
        const btn = el.closest && el.closest("button,[data-act]");
        const card = el.closest && el.closest(".flCard[data-drag]");
        if (card && !btn && this.state && this.state.dockTab === "fleet") {
          const fi = +card.dataset.fi;
          const d = this.state.playerFleet[fi];
          if (d) {
            const nm = (DRONES.tiers[d.tier] && DRONES.tiers[d.tier].name) || "drone";
            drag = { kind: "fleet", fi, name: nm, card, sx: x, sy: y, moved: false };
          }
        }
      }
      if (drag) { drag.touch = !!isTouch; drag.scroller = scroller; }
    };

    const processDragMove = (x, y, evt) => {
      if (!drag) return;
      const dx = x - drag.sx, dy = y - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) < THRESH) return;

      // A vertical touch swipe inside a scrollable list is a SCROLL, not a drag.
      // The cargo grid fills most of the panel, so without this every swipe that
      // began on a tile was claimed by the drag below (which preventDefaults the
      // gesture) and the list could never be scrolled back up. A sideways nudge
      // still starts a drag, as does a list already pinned at that end.
      if (!drag.moved && drag.touch && drag.scroller && Math.abs(dy) > Math.abs(dx)) {
        const sc = drag.scroller;
        const canScrollUp = sc.scrollTop > 0;
        const canScrollDown = sc.scrollTop < sc.scrollHeight - sc.clientHeight - 1;
        if ((dy > 0 && canScrollUp) || (dy < 0 && canScrollDown)) { drag = null; return; }
      }

      drag.moved = true;
      // prevent accidental scroll (touch) / text selection (mouse) during drag
      if (evt && evt.cancelable) evt.preventDefault();
      if (drag.kind === "fleet") this._flDragging = true;

      ghost.textContent = drag.name;
      ghost.style.display = "block";
      ghost.style.left = x + "px";
      ghost.style.top = y + "px";

      clearOver();
      const under = elUnder(x, y);
      if (!under) return;
      if (drag.kind === "fleet") {
        const sec = under.closest && under.closest(".ftSection[data-drop]");
        if (sec) sec.classList.add("ddOver");
        if (drag.card) drag.card.classList.add("flDragging");
        return;
      }
      if (drag.kind === "inv" || drag.kind === "slot" || drag.kind === "dslot" || drag.kind === "bslot") {
        const dropSlot = under.closest && under.closest(".ghSlot.loSlot");
        if (dropSlot) { dropSlot.classList.add("ddOver"); return; }
        // Dragging a fitted slot out to the cargo area → highlight inv wrap (= unequip)
        if (drag.kind === "slot" || drag.kind === "dslot") {
          const inv = under.closest && under.closest("#loInvWrap");
          if (inv) { inv.classList.add("ddOver"); return; }
        }
        if (drag.kind === "bslot") {
          const inv = under.closest && under.closest("#foInvWrap");
          if (inv) { inv.classList.add("ddOver"); return; }
        }
      }
      // Cargo or inventory dragged UP onto the FOR SALE card → sell target
      if (drag.kind === "cargo" || drag.kind === "inv") {
        const zone = under.closest && (under.closest("#stStockWrap"));
        if (zone) {
          const wrap = document.getElementById("stStockWrap");
          if (wrap) wrap.classList.add("ddOver");
        }
      }
    };

    const processDragEnd = (x, y) => {
      if (!drag) return;
      const { kind, moved } = drag;
      ghost.style.display = "none";
      clearOver();
      if (drag.card) drag.card.classList.remove("flDragging");
      this._flDragging = false;

      if (moved) {
        const under = elUnder(x, y);
        if (under) {
          if (kind === "fleet") {
            const sec = under.closest && under.closest(".ftSection[data-drop]");
            if (sec && this.fleetDropRole) {
              this.fleetDropRole(drag.fi, sec.dataset.drop);
              this.renderFleetPanel();
            }
          } else if (kind === "inv") {
            // Drop inventory item onto a slot → equip
            const dropSlot = under.closest && under.closest(".ghSlot.loSlot");
            if (dropSlot && dropSlot.dataset.slot != null) {
              const page = this._loPage();
              if (page && page.kind === "ship") {
                this.loadoutEquip(page.ship.id, drag.idx, +dropSlot.dataset.slot);
                this.renderLoadoutPanel();
              }
            } else if (dropSlot && dropSlot.dataset.berth != null) {
              // Drop cargo item onto an outpost berth drone slot → fit (berth before dslot)
              const o = this.dockedOutpost(), d = o && o.stationedDrones[+dropSlot.dataset.berth];
              if (d && this.droneFitModule(d, +dropSlot.dataset.dslot, drag.idx)) this.renderFortifyPanel();
            } else if (dropSlot && dropSlot.dataset.dslot != null) {
              // Drop inventory item onto a drone module slot → fit to that slot
              // (hangar + reinforce-queue pages both carry page.drone)
              const page = this._loPage();
              if (page && page.kind === "drone" && page.drone) {
                this.droneFitModule(page.drone, +dropSlot.dataset.dslot, drag.idx);
                this.renderLoadoutPanel();
              }
            } else if (dropSlot && dropSlot.dataset.fslot != null) {
              // Drop inventory item onto a fortify hardpoint → fit to outpost
              const o = this.dockedOutpost();
              if (o && this.fortifyEquipModule(o, drag.idx)) this.renderFortifyPanel();
            } else {
              // Drop inventory item onto the FOR SALE card → sell (re-renders store)
              const zone = under.closest && (under.closest("#stStockWrap"));
              if (zone && this.state.inventory[drag.idx]) this._ghSellItem(drag.idx);
            }
          } else if (kind === "slot") {
            const dropSlot = under.closest && under.closest(".ghSlot.loSlot");
            if (dropSlot && dropSlot.dataset.slot != null) {
              // Drop slot onto slot → swap
              const targetSi = +dropSlot.dataset.slot;
              if (targetSi !== drag.si) {
                const ship = this.state.ships.find(sh => sh.id === drag.shipId);
                if (ship) {
                  const hull = CONFIG.hulls[ship.hullKey];
                  const a = ship.slots[drag.si], b = ship.slots[targetSi];
                  if ((a && !this.itemFitsSlot(a, targetSi, hull)) || (b && !this.itemFitsSlot(b, drag.si, hull))) {
                    toast("guns stay up, systems stay down"); sfx("warn");
                  } else {
                    const tmp = ship.slots[targetSi];
                    ship.slots[targetSi] = ship.slots[drag.si];
                    ship.slots[drag.si] = tmp;
                  }
                  sfx("grab"); this.renderLoadoutPanel();
                }
              }
            } else {
              // Drop slot onto cargo area → unequip
              const inv = under.closest && under.closest("#loInvWrap");
              if (inv) {
                this.loadoutUnequip(drag.shipId, drag.si);
                this.renderLoadoutPanel();
              }
            }
          } else if (kind === "dslot") {
            const dropSlot = under.closest && under.closest(".ghSlot.loSlot");
            const d = drag.drone || this.state.playerFleet[drag.fleetIdx];
            if (dropSlot && dropSlot.dataset.dslot != null) {
              // Drop drone slot onto another drone slot → reorder
              const targetDi = +dropSlot.dataset.dslot;
              if (d && targetDi !== drag.di && this.droneReorderModule(d, drag.di, targetDi))
                this.renderLoadoutPanel();
            } else {
              // Drop drone slot onto cargo area → unequip (frees the slot)
              const inv = under.closest && under.closest("#loInvWrap");
              if (inv && d) { this.droneUnequipModule(d, drag.di); this.renderLoadoutPanel(); }
            }
          } else if (kind === "bslot") {
            const o = this.dockedOutpost(), d = o && o.stationedDrones[drag.bi];
            const dropSlot = under.closest && under.closest(".ghSlot.loSlot[data-berth]");
            if (dropSlot && +dropSlot.dataset.berth === drag.bi) {
              // reorder within the same berth (cross-berth intentionally unsupported)
              const targetDi = +dropSlot.dataset.dslot;
              if (targetDi !== drag.di && d && this.droneReorderModule(d, drag.di, targetDi)) this.renderFortifyPanel();
            } else {
              // drop on the fortify cargo area → unequip (frees the slot)
              const inv = under.closest && under.closest("#foInvWrap");
              if (inv && d) { this.droneUnequipModule(d, drag.di); this.renderFortifyPanel(); }
            }
          } else if (kind === "cargo") {
            // Drop cargo UP onto the FOR SALE card → sell immediately
            const zone = under.closest && (under.closest("#stStockWrap"));
            if (zone) this._ghSellItem(drag.idx);
          }
        }
      }
      drag = null;
    };

    // ---- Touch ----
    document.addEventListener("touchstart", (e) => {
      const t = e.touches[0];
      processDragStart(t.clientX, t.clientY, true);
    }, { passive: true });

    document.addEventListener("touchmove", (e) => {
      if (!drag) return;
      const t = e.touches[0];
      processDragMove(t.clientX, t.clientY, e);
    }, { passive: false });

    document.addEventListener("touchend", (e) => {
      const t = e.changedTouches[0];
      processDragEnd(t.clientX, t.clientY);
    }, { passive: true });

    // ---- Mouse (desktop) — same logic as touch ----
    document.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      // Suppress text selection when starting a drag on a draggable element
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const tile = el && el.closest && el.closest(".ghTile");
      const slot = el && el.closest && el.closest(".ghSlot.loSlot");
      const flCard = el && el.closest && el.closest(".flCard[data-drag]");
      if ((tile && (tile.dataset.inv != null || tile.dataset.cargoIdx != null)) ||
          (slot && (slot.dataset.slot != null || slot.dataset.dslot != null)) ||
          (flCard && !(el.closest && el.closest("button,[data-act]")))) {
        e.preventDefault();
      }
      processDragStart(e.clientX, e.clientY);
    }, { passive: false });

    document.addEventListener("mousemove", (e) => {
      if (!drag) return;
      processDragMove(e.clientX, e.clientY, e);
    }, { passive: false });

    document.addEventListener("mouseup", (e) => {
      if (!drag) return;
      processDragEnd(e.clientX, e.clientY);
    }, { passive: true });
  },

  // ================= DOM STORE PANEL (#storePanel — build.py <body>) =============
  _storeDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._st) return this._st;
    const $ = id => document.getElementById(id);
    const panel = $("storePanel");
    if (!panel) return null;
    this._st = { panel, cred: $("stCred"), stock: $("stStock"), cargo: $("stCargo"),
                 stockHead: $("stStockHead"), _shown: false };
    return this._st;
  },
  syncStoreDOM() {
    const st = this._storeDOM(); if (!st) return;
    const s = this.state, show = !!(s.docked && s.dockTab === "store");
    st.panel.classList.toggle("show", show);
    if (!show) { st._shown = false; return; }
    this._syncDockTabs(st.panel);
    if (!st._shown) { st._shown = true; this.renderStorePanel(); }
  },
  renderStorePanel() {
    const sd = this._storeDOM(); if (!sd) return;
    const s = this.state, station = this._dockStation();
    sd.cred.textContent = Math.round(s.credits);
    sd.stockHead.textContent = (station ? station.name.toUpperCase() : "STATION") + " — FOR SALE · drag cargo here to sell";
    const stock = (station && station.stock) || [];

    // ---- station stock (4-col icon grid) — bar tiles first, then modules ----
    sd.stock.innerHTML = "";
    // refined material bar tiles (tap to buy 1)
    const barStock = (station && station.barStock) || {};
    for (const type of ForgeStore.BAR_TYPES) {
      const ring = CONFIG.rings.find(r => r.type === type);
      const have = (s.refinedBars && s.refinedBars[type]) || 0;
      const left = barStock[type] || 0;
      const price = ForgeStore.barBuyPrice(type);
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.bar = type;
      if (left < 1) tile.style.opacity = "0.4";
      const badge = document.createElement("span"); badge.className = "ghBadge";
      badge.style.background = ring ? ring.col : "#8a8f98";
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "10px"; badge.style.borderRadius = "8px";
      badge.textContent = type.slice(0, 2).toUpperCase();
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.textContent = type + " bar";
      tile.appendChild(nm);
      const pr = document.createElement("span"); pr.className = "ghTileName";
      pr.style.color = "#ffd27a"; pr.style.fontSize = "9px";
      pr.textContent = price + "cr · ×" + left + " stk";
      tile.appendChild(pr);
      tile.style.borderColor = ring ? ring.col : "#223047";
      sd.stock.appendChild(tile);
    }
    if (!stock.length) {
      const note = document.createElement("div"); note.className = "ghNote";
      note.style.gridColumn = "1 / -1";
      note.textContent = "store empty — come back later";
      sd.stock.appendChild(note);
    }
    stock.forEach((item, idx) => {
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.storeIdx = String(idx);
      const badge = this._ghBadgeEl(item);
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "12px"; badge.style.borderRadius = "8px";
      badge.style.boxShadow = "0 0 6px " + (ghCol(item) || GH_RARITY.normal);
      tile.appendChild(badge);
      // Qty stack pip (×N) when the shelf collapses identical modules
      const qty = item._qty || 1;
      if (qty > 1) {
        const q = document.createElement("span");
        q.className = "ghQty";
        q.textContent = "×" + qty;
        q.style.cssText = "position:absolute;top:3px;right:4px;font:bold 9px monospace;color:#ffd27a;background:rgba(0,0,0,.55);padding:1px 4px;border-radius:4px;";
        tile.style.position = "relative";
        tile.appendChild(q);
      }
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.style.color = ghCol(item) || "#c7d2e0";
      nm.textContent = item.name;
      tile.appendChild(nm);
      const price = document.createElement("span"); price.className = "ghTileName";
      price.style.color = "#ffd27a"; price.style.fontSize = "9px";
      price.textContent = ForgeStore.buyPrice(item) + "cr" + (qty > 1 ? " · ×" + qty : "");
      tile.appendChild(price);
      tile.style.borderColor = ghCol(item) || "#223047";
      sd.stock.appendChild(tile);
    });

    // ---- home station button (stations only — outpost / battle hub skip) ----
    if (!this.dockedOutpost() && s.playMode !== "battle") {
      const isHome = s.homeStationId === s.dockStationId;
      const homeBtn = document.createElement("button");
      homeBtn.className = "stHomeBtn" + (isHome ? " active" : "");
      homeBtn.dataset.act = "home";
      homeBtn.textContent = isHome ? "★ HOME PORT" : "SET AS HOME PORT";
      homeBtn.style.gridColumn = "1 / -1";
      sd.stock.appendChild(homeBtn);
    }

    // ---- your cargo (4-col icon grid) ----
    sd.cargo.innerHTML = "";
    const oreTypes = Object.keys(s.ore).filter(t => s.ore[t] && s.ore[t].count > 0);
    for (const type of oreTypes) {
      const ring = CONFIG.rings.find(r => r.type === type);
      if (!ring) continue;
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.oreType = type;
      const badge = document.createElement("span"); badge.className = "ghBadge"; badge.style.background = ring.col; badge.textContent = "OR";
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "12px"; badge.style.borderRadius = "8px";
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.textContent = (CONFIG.oreNames[type] || type) + " ×" + s.ore[type].count;
      tile.appendChild(nm);
      tile.style.borderColor = ring.col;
      sd.cargo.appendChild(tile);
    }
    // refined bar cargo tiles — player's held bars shown for sell-back
    const refinedBars = s.refinedBars || {};
    for (const type of ForgeStore.BAR_TYPES) {
      const have = refinedBars[type] || 0;
      if (have < 1) continue;
      const ring = CONFIG.rings.find(r => r.type === type);
      const barSellPr = Math.round(ForgeStore.barBuyPrice(type) * 0.8);
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.barCargo = type;
      const badge = document.createElement("span"); badge.className = "ghBadge";
      badge.style.background = ring ? ring.col : "#8a8f98";
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "10px"; badge.style.borderRadius = "8px";
      badge.textContent = type.slice(0, 2).toUpperCase();
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName"; nm.textContent = type + " bar ×" + have;
      tile.appendChild(nm);
      const sp = document.createElement("span"); sp.className = "ghTileSell"; sp.textContent = barSellPr + "cr";
      tile.appendChild(sp);
      tile.style.borderColor = ring ? ring.col : "#223047";
      sd.cargo.appendChild(tile);
    }
    if (!s.inventory.length && !oreTypes.length) {
      const note = document.createElement("div"); note.className = "ghNote";
      note.style.gridColumn = "1 / -1";
      note.textContent = "cargo empty";
      sd.cargo.appendChild(note);
    }
    this._invSortedForDisplay().forEach(({ item, idx }) => {
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.cargoIdx = String(idx);
      const badge = this._ghBadgeEl(item);
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "12px"; badge.style.borderRadius = "8px";
      badge.style.boxShadow = "0 0 6px " + (ghCol(item) || GH_RARITY.normal);
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.style.color = ghCol(item) || "#c7d2e0";
      nm.textContent = item.name;
      tile.appendChild(nm);
      const sellVal = Math.round(ForgeItemSystem.getItemValue(item) * 0.7);
      const sp = document.createElement("span"); sp.className = "ghTileSell";
      sp.textContent = sellVal + "cr";
      tile.appendChild(sp);
      tile.style.borderColor = ghCol(item) || "#223047";
      sd.cargo.appendChild(tile);
    });
  },
  wireStoreDOM() {
    const sd = this._storeDOM(); if (!sd) return;
    sd.panel.querySelectorAll(".ghTab").forEach(btn => {
      btn.addEventListener("click", () => this.setDockTab(btn.dataset.tab));
    });
    const launch = document.getElementById("stLaunch");
    if (launch) launch.addEventListener("click", () => { input.closeMenu = true; });
    // stock tiles: tap opens stat modal with Buy/Back buttons
    sd.stock.addEventListener("click", (e) => {
      const tile = e.target.closest ? e.target.closest(".ghTile") : null;
      const homeBtn = e.target.closest ? e.target.closest(".stHomeBtn") : null;
      if (homeBtn) {
        const s = this.state;
        ForgeStore.setHomeStation(s.dockStationId, s);
        s.homeStationId = s.dockStationId; s.refineBonus = 0.10;
        toast("home port set"); sfx("buy"); this.renderStorePanel();
        return;
      }
      if (!tile) return;
      // bar tile: open modal with Buy/Back
      if (tile.dataset.bar) {
        const s = this.state, type = tile.dataset.bar;
        const station2 = this._dockStation();
        const barStock2 = (station2 && station2.barStock) || {};
        const left = barStock2[type] || 0;
        const price = ForgeStore.barBuyPrice(type);
        if (left < 1) { toast("sold out"); sfx("warn"); return; }
        // slider caps at whatever's affordable AND in stock, so the buy can't fail
        const affordable = price > 0 ? Math.floor(s.credits / price) : left;
        const qtyMax = Math.max(1, Math.min(left, affordable));
        const pseudoItem = { name: type + " bar", tier: "normal", cat: "material" };
        this._ghOpenModal(pseudoItem, {
          buyMode: true, buyPrice: price, qtyMax,
          onBuy: (qty) => {
            qty = Math.max(1, qty | 0);
            if (!s.refinedBars) s.refinedBars = {};
            const r = ForgeStore.buyBar(type, qty, s);
            if (!r.success) { toast(r.reason === "insufficient credits" ? "not enough credits" : "sold out"); sfx("warn"); return; }
            sfx("buy"); toast(`+${r.qty} ${r.type} bar${r.qty > 1 ? "s" : ""}`, "#7bd88f"); toast(`-${r.price}cr`, "#ffd27a");
            this.addXpFromCredits(r.price); this.gainRep("buy"); this.renderStorePanel();
          }
        });
        return;
      }
      if (tile.dataset.storeIdx == null) return;
      const idx = +tile.dataset.storeIdx;
      const station = this._dockStation();
      const stock = (station && station.stock) || [];
      const item = stock[idx]; if (!item) return;
      const buyPrice = ForgeStore.buyPrice(item);
      this._ghOpenModal(item, {
        buyMode: true, buyPrice: buyPrice,
        onBuy: () => {
          const r = ForgeStore.buyItem(idx, this.state);
          if (!r.success) {
            if (r.reason === "insufficient credits") { sfx("warn"); toast("NOT ENOUGH CREDITS", "#ff5060"); }
            else if (r.reason === "inventory full") { sfx("warn"); toast("CARGO FULL", "#ff5060"); }
          } else {
            sfx("buy"); toast("+1 " + r.item.name, "#7bd88f"); toast("-" + r.price + "cr", "#ffd27a");
            this.gainRep("buy"); this.checkWin();
          }
          this.renderStorePanel();
        }
      });
    });
    this._attachLongPress(sd.stock);
    this._attachLongPress(sd.cargo);
    // cargo tiles → open modal with SELL
    sd.cargo.addEventListener("click", (e) => {
      const tile = e.target.closest ? e.target.closest(".ghTile") : null;
      if (!tile) return;
      // bar cargo tile → sell 1 bar back to station
      if (tile.dataset.barCargo) {
        const s = this.state, type = tile.dataset.barCargo;
        const have = (s.refinedBars && s.refinedBars[type]) || 0;
        if (have < 1) { toast("none to sell"); sfx("warn"); return; }
        const barSellPr = Math.round(ForgeStore.barBuyPrice(type) * 0.8);
        s.refinedBars[type] = have - 1;
        s.credits = (s.credits || 0) + barSellPr;
        // return the bar to the station shelf so its stock count reflects the sale
        const station = this._dockStation();
        if (station) { if (!station.barStock) station.barStock = {}; station.barStock[type] = (station.barStock[type] || 0) + 1; }
        sfx("sell"); toast("-1 " + type + " bar", "#ff9a3c"); toast("+" + barSellPr + "cr", "#ffd27a");
        this.gainRep("sell"); this.renderStorePanel(); return;
      }
      if (tile.dataset.oreType) {
        this.sellOre(tile.dataset.oreType); this.renderStorePanel(); return;
      }
      if (tile.dataset.cargoIdx != null) {
        const idx = +tile.dataset.cargoIdx;
        const item = this.state.inventory[idx]; if (!item) return;
        this._ghOpenModal(item, { sell: true, invIdx: idx });
      }
    });
    // "Sell All…" button → open the rarity/ore modal
    const sellAll = document.getElementById("stSellAllBtn");
    if (sellAll) sellAll.addEventListener("click", () => this._openSellAllModal());
  },

  // ---- a card in the middle of the screen (#findCard, page.css), as SHIP DESTROYED; html: what is in it. keys: { key: what it does }, no other key passes ----
  _openCard(html, keys) {
    const box = document.createElement("div"), key = e => { e.stopImmediatePropagation(); const f = keys[e.key]; if (f && !e.repeat && live) { e.preventDefault(); f(); } }; let live = false;
    box.id = "findCard"; box.innerHTML = '<div class="saCard">' + html + "</div>"; document.body.appendChild(box); addEventListener("keydown", key, true);
    const all = [...box.querySelectorAll("button")]; all.forEach(b => { b.disabled = true; }); setTimeout(() => { live = true; all.forEach(b => { b.disabled = false; }); }, 700);   // a tap meant for flying must not decide
    return { box, close: () => { box.remove(); removeEventListener("keydown", key, true); } };
  },
  // SECTOR CLEARED: one of three (sectors.js). At the dock there is no later.
  showChoice(sec) {
    if (HEADLESS) return;
    const row = (item, i) => { const [fits, than] = this.findFits(item); return '<button class="fcFind" data-i="' + i + '"><b style="color:' + this.findColour(item) + '">' + item.name + "</b><i>" + item.tier + " ›</i><span>fits: " + fits + "</span><span>" + than + "</span></button>"; };
    const take = i => { card.close(); this.takeFind(sec, sec.choice[i]); }, later = () => { card.close(); this.putOffChoice(); }, docked = this.state.docked;
    const card = this._openCard("<h3><span>★ SECTOR CLEARED</span><span>+" + sec.kind.credits.toLocaleString("en-US") + "cr</span></h3><p>Choose one, the others are paid out</p>" + sec.choice.map(row).join("") + (docked ? "" : '<button class="fcEnd">DECIDE LATER</button>'),
      { 1: () => take(0), 2: () => take(1), 3: () => take(2), ...(docked ? {} : { Escape: later }) });
    card.box.addEventListener("click", e => { const b = e.target.closest("button"); if (b) b.dataset.i ? take(+b.dataset.i) : later(); });
  },
  openWaitingChoice() { const s = this.state, sec = !s.asking && !s.docked && !s.onPlanet && !s.dead && this.waitingChoice(); if (sec) this.askChoice(sec); },
  // WHAT YOU BROUGHT (economy.js haul)
  showHaul(h) {
    if (HEADLESS) return;
    const n = (k, one, more) => k + " " + (k === 1 ? one : more), row = (name, cr, col) => '<div><b' + (col ? ' style="color:' + col + '"' : "") + ">" + name + "</b><span>" + cr.toLocaleString("en-US") + "cr</span></div>";
    const sells = h.finds.some(i => !i.named && (i.tier === "normal" || i.tier === "rare"));
    const keep = () => card.close(), sell = () => { card.close(); this.sellHaul(h.finds); };
    const card = this._openCard("<h3><span>WHAT YOU BROUGHT</span><span>" + h.minutes + " min</span></h3><p>" + n(h.places, "place", "places") + ", " + n(h.ships, "ship", "ships") + ' down</p><div class="fcList">' +
      h.finds.map(i => row("◆ " + i.name, ForgeStore.sellPrice(i), this.findColour(i))).join("") + (h.bounties ? row("gold picked up", h.bounties) : "") + (h.other ? row("other gold", h.other) : "") + "</div>" +
      '<div class="fcRow">' + (sells ? '<button class="fcEnd fcSell">SELL ALL BUT GOLD</button>' : "") + '<button class="fcEnd">KEEP</button></div>', { Enter: keep, Escape: keep, ...(sells ? { s: sell, S: sell } : {}) });
    card.box.addEventListener("click", e => { const b = e.target.closest("button"); if (b) b.classList.contains("fcSell") ? sell() : keep(); });
  },

  // ---- "Sell All" modal: bulk-sell inventory by rarity tier (+ optionally mined ores) ----
  _openSellAllModal() {
    if (HEADLESS || typeof document === "undefined") return;
    if (document.getElementById("sellAllModal")) return;   // already open
    const s = this.state;
    // Rarity tiers come straight from GH_RARITY (normal/rare/unique/elite). Only "normal" (Basic) on by default.
    const tiers = Object.keys(GH_RARITY);

    const overlay = document.createElement("div"); overlay.id = "sellAllModal";
    const card = document.createElement("div"); card.className = "saCard";
    card.innerHTML =
      '<h3>Sell All Items</h3>' +
      '<div class="saLbl">Sell items of rarity:</div>' +
      '<div class="saGrid">' +
        tiers.map((t, i) =>
          '<label><input type="checkbox" class="saTier" data-tier="' + t + '"' +
          (i === 0 ? ' checked' : '') + '>' + (GH_RARITY_LABEL[t] || t) + '</label>').join('') +
      '</div>' +
      '<div class="saDiv"></div>' +
      '<label class="saOre"><input type="checkbox" id="saOre">Also sell mined ores</label>' +
      '<div class="saBtns">' +
        '<button class="saCancel">Cancel</button>' +
        '<button class="saConfirm">Sell (0 items)</button>' +
      '</div>';
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    const tierBoxes = () => Array.from(card.querySelectorAll('.saTier'));
    const oreBox = card.querySelector('#saOre');
    const confirm = card.querySelector('.saConfirm');
    const cancel = card.querySelector('.saCancel');

    const checkedTiers = () => tierBoxes().filter(b => b.checked).map(b => b.dataset.tier);
    const oreUnits = () => Object.keys(s.ore).reduce((n, t) =>
      n + ((s.ore[t] && s.ore[t].count > 0) ? s.ore[t].count : 0), 0);
    const countItems = () => {
      const cts = checkedTiers();
      let n = s.inventory.filter(it => it && cts.indexOf(it.tier) >= 0).length;
      if (oreBox.checked) n += oreUnits();
      return n;
    };
    const refresh = () => {
      const n = countItems();
      confirm.textContent = 'Sell (' + n + ' item' + (n === 1 ? '' : 's') + ')';
      confirm.disabled = n === 0;
    };
    refresh();

    const close = () => { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); };
    tierBoxes().forEach(b => b.addEventListener('change', refresh));
    oreBox.addEventListener('change', refresh);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    cancel.addEventListener('click', close);
    confirm.addEventListener('click', () => {
      const cts = checkedTiers();
      // Sell high index → low so earlier removals don't shift the indices we still need.
      for (let i = s.inventory.length - 1; i >= 0; i--) {
        const it = s.inventory[i];
        if (it && cts.indexOf(it.tier) >= 0) this._ghSellItem(i);
      }
      if (oreBox.checked) this.sellAllOre();
      this.renderStorePanel();
      close();
    });
  },

  // ================= DOM WARP PANEL (#warpPanel — build.py <body>) ===============
  _warpDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._wp) return this._wp;
    const $ = id => document.getElementById(id);
    const panel = $("warpPanel");
    if (!panel) return null;
    this._wp = { panel, cred: $("wpCred"), list: $("wpList"), listHead: $("wpListHead"),
                 progress: $("wpProgress"), _shown: false };
    return this._wp;
  },
  syncWarpDOM() {
    const wp = this._warpDOM(); if (!wp) return;
    const s = this.state, show = !!(s.docked && s.dockTab === "warp");
    wp.panel.classList.toggle("show", show);
    if (show) this._syncDockTabs(wp.panel);
    if (!show) { wp._shown = false; return; }
    if (!wp._shown) { wp._shown = true; this.renderWarpPanel(); }
  },
  renderWarpPanel() {
    const wp = this._warpDOM(); if (!wp) return;
    const s = this.state, stations = ForgeWorld.getStations();
    const curStation = stations.find(x => x.id === s.dockStationId);
    const originX = curStation ? curStation.pos.x : s.x, originY = curStation ? curStation.pos.y : s.y;
    if (!s.markedStations) s.markedStations = [];
    wp.cred.textContent = Math.round(s.credits);
    wp.listHead.textContent = "WARP NETWORK — " + (curStation ? curStation.name.toUpperCase() : "STATION");

    const COMPASS = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    const bearing = (dx, dy) => COMPASS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8];
    const distTo = st => Math.round(Math.hypot(st.pos.x - originX, st.pos.y - originY));

    wp.list.innerHTML = "";
    // ---- charted destinations: flying there once already unlocked the warp ----
    const charted = stations.filter(st => st.discovered && st.id !== s.dockStationId).sort((a, b) => distTo(a) - distTo(b));
    for (const st of charted) {
      const row = document.createElement("div"); row.className = "wpRow";
      const nm = document.createElement("span"); nm.className = "wpStName"; nm.textContent = st.name;
      const planet = s.planets.find(p => p.stationIdx === st.id);
      const planetEl = document.createElement("span"); planetEl.className = "wpPlanet"; planetEl.textContent = planet ? planet.name : "";
      const distEl = document.createElement("span"); distEl.className = "wpDist"; distEl.textContent = distTo(st) + "u";
      const jumpBtn = document.createElement("button"); jumpBtn.className = "wpJumpBtn";
      jumpBtn.textContent = "JUMP →"; jumpBtn.dataset.act = "jump"; jumpBtn.dataset.sid = String(st.id);
      if (s.fuel < 50) { jumpBtn.disabled = true; jumpBtn.title = "need 50 fuel to warp"; }
      row.appendChild(nm); row.appendChild(planetEl); row.appendChild(distEl); row.appendChild(jumpBtn);
      wp.list.appendChild(row);
    }

    // ---- uncharted: can't warp yet, but MARK ON MAP drops a waypoint on the galaxy map ----
    const uncharted = stations.filter(st => !st.discovered).sort((a, b) => distTo(a) - distTo(b));
    if (uncharted.length) {
      const sub = document.createElement("div"); sub.className = "wpSubHead";
      sub.textContent = "UNCHARTED — fly there once to unlock warp";
      wp.list.appendChild(sub);
    }
    for (const st of uncharted) {
      const marked = s.markedStations.indexOf(st.id) >= 0;
      const row = document.createElement("div"); row.className = "wpRow uncharted";
      const nm = document.createElement("span"); nm.className = "wpStName"; nm.textContent = "◌ Uncharted";
      const distEl = document.createElement("span"); distEl.className = "wpDist";
      distEl.textContent = distTo(st) + "u · " + bearing(st.pos.x - originX, st.pos.y - originY);
      const markBtn = document.createElement("button"); markBtn.className = "wpMarkBtn" + (marked ? " marked" : "");
      markBtn.textContent = marked ? "✓ ON MAP" : "MARK ON MAP"; markBtn.dataset.act = "mark"; markBtn.dataset.sid = String(st.id);
      row.appendChild(nm); row.appendChild(distEl); row.appendChild(markBtn);
      wp.list.appendChild(row);
    }

    if (!wp.list.children.length) {
      const note = document.createElement("div"); note.className = "ghNote";
      note.textContent = "no other stations in range — explore the system";
      wp.list.appendChild(note);
    }

    wp.progress.innerHTML = "";
    const chartedCount = stations.filter(st => st.discovered).length;
    const markCount = s.markedStations.filter(id => { const st = stations.find(x => x.id === id); return st && !st.discovered; }).length;
    const d1 = document.createElement("span"); d1.innerHTML = "Charted: <b>" + chartedCount + " / " + stations.length + "</b> stations";
    const d2 = document.createElement("span"); d2.innerHTML = "Marked: <b>" + markCount + "</b> on map";
    wp.progress.appendChild(d1); wp.progress.appendChild(d2);
  },
  wireWarpDOM() {
    const wp = this._warpDOM(); if (!wp) return;
    wp.panel.querySelectorAll(".ghTab").forEach(btn => {
      btn.addEventListener("click", () => this.setDockTab(btn.dataset.tab));
    });
    const launch = document.getElementById("wpLaunch");
    if (launch) launch.addEventListener("click", () => { input.closeMenu = true; });
    wp.list.addEventListener("click", (e) => {
      const btn = e.target.closest ? e.target.closest("button[data-act]") : null;
      if (!btn || btn.disabled) return;
      const s = this.state, sid = +btn.dataset.sid;
      if (btn.dataset.act === "jump") {
        this.warpJump(sid);   // commits the jump + shows the fullscreen tunnel; leaving the bay hides this panel
      } else if (btn.dataset.act === "mark") {
        if (!s.markedStations) s.markedStations = [];
        const idx = s.markedStations.indexOf(sid);
        if (idx >= 0) { s.markedStations.splice(idx, 1); toast("waypoint cleared"); sfx("drop"); }
        else { s.markedStations.push(sid); toast("◎ marked on galaxy map", "#ffd24a"); sfx("grab"); }
        this.saveGame();
        this.renderWarpPanel();
      }
    });
  },

  // ================= DOM FORTIFY PANEL (#fortifyPanel — build.py <body>) =========
  // Outpost-dock only tab: 4 module hardpoints (equip from cargo via the shared
  // item modal) + 3 stationed-drone berths (ASSIGN from the player fleet /
  // RECALL back), over the same dark-card DOM pattern as the other dock tabs.
  _foDOM() {
    if (HEADLESS || typeof document === "undefined") return null;
    if (this._fo) return this._fo;
    const $ = id => document.getElementById(id);
    const panel = $("fortifyPanel");
    if (!panel) return null;
    this._fo = { panel, cred: $("foCred"), name: $("foName"), slots: $("foSlots"),
                 stats: $("foStats"), drones: $("foDrones"), inv: $("foInv"), _shown: false };
    return this._fo;
  },
  syncFortifyDOM() {
    const fo = this._foDOM(); if (!fo) return;
    const s = this.state, show = !!(s.docked && s.dockTab === "fortify" && this.dockedOutpost());
    fo.panel.classList.toggle("show", show);
    if (show) this._syncDockTabs(fo.panel);
    if (!show) { fo._shown = false; if (this._foUI) { this._foUI.assign = false; this._foUI.swap = null; } return; }
    if (!fo._shown) { fo._shown = true; this.renderFortifyPanel(); }
  },
  renderFortifyPanel() {
    const fo = this._foDOM(); if (!fo) return;
    const s = this.state, o = this.dockedOutpost(); if (!o) return;
    const ui = this._foUI = this._foUI || { assign: false };
    fo.cred.textContent = Math.round(s.credits);
    if (fo.name) fo.name.textContent = "Outpost " + this.regionLabel(this.regionGet(o.regionId));

    // ---- 4 module hardpoints ----
    fo.slots.innerHTML = "";
    for (let i = 0; i < CONFIG.outpostModuleSlots; i++)
      this._loSlotEl(fo.slots, o.modules[i] || null, { fslot: String(i) }, "hardpoint " + (i + 1));

    // ---- defense readout ----
    fo.stats.innerHTML = "";
    const statLine = (lbl, v, col) => {
      const row = document.createElement("div"); row.className = "ghMStatRow";
      const l = document.createElement("span"); l.className = "ghMStatLbl"; l.textContent = lbl;
      const r = document.createElement("span"); r.className = "ghMStatVal"; r.textContent = v;
      if (col) r.style.color = col;
      row.appendChild(l); row.appendChild(r); fo.stats.appendChild(row);
    };
    statLine("Shield", Math.round(o.shield) + " / " + o.shieldMax, "#57d1c9");
    statLine("Armor", Math.round(o.armor) + " / " + o.armorMax, "#ffd24a");
    statLine("Hull", Math.round(o.hull) + " / " + o.hullMax, "#7bd88f");
    statLine("Shield Regen", o.shieldRegen + "/s", "#57d1c9");
    statLine("Turret", o.turretDmg + " dmg · " + o.turretRange + "u", "#ff8f6b");
    // ---- trade lanes (game/trade_routes.js): local owned neighbors = open routes ----
    const nbAll = (o.neighborIds || []).length, nbOwned = this.tradeNeighborsOwned(o).length;
    statLine("Trade Lanes", nbOwned + " open / " + nbAll + " local neighbors",
      nbOwned ? "#22cccc" : "#7f8ea6");
    statLine("Route Earnings", Math.round(s.tradeRouteEarnings || 0) + "cr lifetime", "#ffd27a");
    if (!nbOwned && nbAll) {
      const hint = document.createElement("div"); hint.className = "ghNote";
      hint.textContent = "capture a neighboring outpost, then berth drones here — they'll run trade loops automatically";
      fo.stats.appendChild(hint);
    }

    // ---- Network reinforce queue (this outpost's connected holds) ----
    if (this.networkReinforceState) {
      const st = this.networkReinforceState(o, "player");
      if (st) {
        const memN = this.outpostNetworkMembers(o, "player").length;
        const qn = st.queue.length, tn = st.transit.length;
        const gaps = this.networkFortificationGaps(o, "player");
        const openBerths = gaps.reduce((a, g) => a + g.open, 0);
        statLine("Network", memN + " outpost" + (memN > 1 ? "s" : "") + " linked", "#9ab8e0");
        statLine("Reinforce queue", qn + " waiting · " + tn + " flying · " + openBerths + " berths open", "#57e6ff");
        const hint = document.createElement("div"); hint.className = "ghNote";
        hint.textContent = "HANGAR tab → QUEUE adds drones to this network (frees hangar slots). "
          + "Edit them on LOADOUT while docked. On undock they fill empty fortify berths (3 max each). "
          + "No open berths? They wait in the queue until one frees.";
        fo.stats.appendChild(hint);
      }
    }
    // Battle control extras: rally + S&D
    if (typeof this.isBattleControl === "function" && this.isBattleControl()) {
      const rf = this._ensureBattleReinforce && this._ensureBattleReinforce();
      if (rf) {
        const sn = rf.snD.length;
        const rally = this.getBattleRally && this.getBattleRally();
        const isRally = !!(rally && o.id === rally.id);
        statLine("Rally", rally
          ? this.regionLabel(this.regionGet(rally.regionId)) + (isRally ? " · HERE" : "")
          : "— none —", isRally ? "#b06cff" : "#9ab8e0");
        statLine("S&D countdown", Math.ceil(Math.max(0, rf.snDCd || 0)) + "s · " + sn + " active", "#ff9a3c");
        const row = this._drEl("flBars", null, fo.stats);
        const rallyBtn = this._drEl("btn:ghBtn " + (isRally ? "go" : "flToHangar"),
          isRally ? "★ RALLY POINT" : "SET RALLY HERE", row);
        rallyBtn.dataset.rfact = "rally";
        rallyBtn.disabled = isRally;
      }
    }

    // ---- 3 stationed-drone berths — each a card with editable module slots ----
    fo.drones.innerHTML = "";
    for (let i = 0; i < CONFIG.outpostStationedMax; i++) {
      const d = o.stationedDrones[i];
      if (d) {
        const card = this._drEl("foBerth", null, fo.drones);
        const top = this._drEl("foBerthTop", null, card);
        this._drEl("drTag t" + d.tier, DRONES.tiers[d.tier].name, top);
        // trading freighters show their lane + per-trip pay; others their duty state
        let duty = (d.state || "stationed").toUpperCase();
        const recalling = d.state === "trade" && d.route && d.route.leg === "recall";
        if (recalling) duty = "⟲ RECALLED — DEFEND HOME";
        else if (d.state === "trade" && d.route) {
          const destO = this.outpostById(d.route.destId);
          duty = "⇄ " + (destO ? this.regionLabel(this.regionGet(destO.regionId)) : "route") + " · " + d.route.payout + "cr/trip";
        }
        const dutyEl = this._drEl("drRoute", duty, top);
        if (d.state === "trade") dutyEl.style.color = recalling ? "#ff9a3c" : "#22cccc";
        const out = this._drEl("drBarOut", null, top); out.style.flexShrink = 1; out.style.minWidth = "40px";   // the bar gives way, so RECALL fits a phone
        const fill = this._drEl("drBarFill flHp", null, out);
        fill.style.width = Math.round(clamp(d.hp / d.maxHp, 0, 1) * 100) + "%";
        const rc = this._drEl("btn:ghBtn flRemove", "RECALL", top);
        rc.dataset.recall = String(i);
        // fitted-module readout: DPS / repair / shield-regen only show once a module
        // actually contributes them, so this is the "modules are working" confirmation
        const { dps, repair, shield } = this._droneStats(d, o);
        const statParts = ["HP " + Math.round(d.hp) + "/" + d.maxHp, "Shield " + Math.round(d.shield) + "/" + Math.max(1, d.maxShield)];
        if (dps) statParts.push("DPS " + dps);
        if (repair) statParts.push("Repair +" + repair + "/s");
        if (shield) statParts.push("Shield Regen +" + shield + "/s");
        this._drEl("foBerthStats", statParts.join(" · "), card);
        // the drone's own 3 module slots — drag a cargo module on, tap to remove
        const grid = this._drEl("foBerthSlots", null, card);
        d.loadout = d.loadout || [];
        for (let sl = 0; sl < DRONES.slotCount; sl++) {
          const m = d.loadout[sl] || null;
          const label = m ? m.type.toUpperCase() : "SLOT " + (sl + 1);
          this._loSlotEl(grid, m && (m.srcItem || { name: m.name, tier: "normal", cat: m.type === "weapon" ? "weapons" : "utility" }),
            { berth: String(i), dslot: String(sl) }, label);
        }
      } else {
        const row = this._drEl("drDrone", null, fo.drones);
        const e = this._drEl("drRoute", "— berth " + (i + 1) + " empty —", row);
        e.style.color = "#5a6a82";
        const as = this._drEl("btn:ghBtn flToEscort", "ASSIGN", row);
        as.dataset.assignopen = "1";
      }
    }
    if (ui.assign) {   // inline picker over the player fleet (trade runs excluded)
      const picker = this._drEl("flDest", null, fo.drones);
      const eligible = s.playerFleet.map((d, fi) => ({ d, fi })).filter(x => x.d.role !== "trade");
      this._drEl("flDestHead", "Station a companion — it leaves your fleet and defends this outpost", picker);
      if (!eligible.length) this._drEl("ghNote", "No drones free — build companions at a station HANGAR.", picker);
      for (const { d, fi } of eligible) {
        const row = this._drEl("btn:flDestRow", null, picker);
        row.dataset.assignpick = String(fi);
        this._drEl("drTag t" + d.tier, DRONES.tiers[d.tier].name, row);
        this._drEl("flDestName", this.droneLabel(d) + " · HP " + Math.round(d.hp) + "/" + d.maxHp, row);
      }
      const cancel = this._drEl("btn:ghBtn flDestCancel", "cancel", picker);
      cancel.dataset.assigncancel = "1";
    }
    if (ui.swap != null) {   // hangar full — pick a drone to send to the berth in exchange
      const picker = this._drEl("flDest", null, fo.drones);
      const eligible = s.playerFleet.map((d, fi) => ({ d, fi })).filter(x => x.d.role !== "trade");
      this._drEl("flDestHead", "Hangar full — pick a drone to send to this berth in exchange for the recalled one", picker);
      if (!eligible.length) this._drEl("ghNote", "No swappable drones (all on trade runs).", picker);
      for (const { d, fi } of eligible) {
        const row = this._drEl("btn:flDestRow", null, picker);
        row.dataset.swappick = String(fi);
        this._drEl("drTag t" + d.tier, DRONES.tiers[d.tier].name, row);
        this._drEl("flDestName", this.droneLabel(d) + " · HP " + Math.round(d.hp) + "/" + d.maxHp, row);
      }
      const cancel = this._drEl("btn:ghBtn flDestCancel", "cancel", picker);
      cancel.dataset.swapcancel = "1";
    }

    // ---- cargo grid (items only — tap opens the shared fit/sell modal) ----
    fo.inv.innerHTML = "";
    if (!s.inventory.length) {
      const note = document.createElement("div"); note.className = "ghNote";
      note.style.gridColumn = "1 / -1";
      note.textContent = "cargo empty — buy or salvage modules to fortify";
      fo.inv.appendChild(note);
    }
    this._invSortedForDisplay().forEach(({ item, idx }) => {
      const tile = document.createElement("div"); tile.className = "ghTile"; tile.dataset.inv = String(idx);
      const badge = this._ghBadgeEl(item);
      badge.style.width = "30px"; badge.style.height = "30px"; badge.style.fontSize = "12px"; badge.style.borderRadius = "8px";
      badge.style.boxShadow = "0 0 6px " + (ghCol(item) || GH_RARITY.normal);
      tile.appendChild(badge);
      const nm = document.createElement("span"); nm.className = "ghTileName";
      nm.style.color = ghCol(item) || "#c7d2e0";
      nm.textContent = item.name;
      tile.appendChild(nm);
      tile.style.borderColor = ghCol(item) || "#223047";
      fo.inv.appendChild(tile);
    });
  },
  wireFortifyDOM() {
    const fo = this._foDOM(); if (!fo) return;
    fo.panel.querySelectorAll(".ghTab").forEach(btn => {
      btn.addEventListener("click", () => this.setDockTab(btn.dataset.tab));
    });
    const launch = document.getElementById("foLaunch");
    if (launch) launch.addEventListener("click", () => { input.closeMenu = true; });
    // hardpoint slots → module detail modal with UNEQUIP
    fo.slots.addEventListener("click", (e) => {
      const slotEl = e.target.closest ? e.target.closest(".loSlot") : null;
      if (!slotEl || slotEl.dataset.fslot == null) return;
      const o = this.dockedOutpost(); if (!o) return;
      const si = +slotEl.dataset.fslot, item = o.modules[si];
      if (!item) { toast("tap a cargo item to fit this hardpoint"); return; }
      this._ghOpenModal(item, { unfitFortify: { slotIdx: si } });
    });
    // reinforcement controls (battle control) live on fo.stats
    if (fo.stats) fo.stats.addEventListener("click", (e) => {
      const btn = e.target.closest ? e.target.closest("[data-rfact]") : null;
      if (!btn) return;
      const o = this.dockedOutpost();
      if (btn.dataset.rfact === "rally" && o && this.setBattleRally) {
        this.setBattleRally(o.id);
      } else if (btn.dataset.rfact === "buildq"
          && (this.buildDroneToNetworkReinforcement || this.buildDroneToReinforcement)) {
        const buildFn = (ti) => this.buildDroneToNetworkReinforcement
          ? this.buildDroneToNetworkReinforcement(ti)
          : this.buildDroneToReinforcement(ti);
        let ok = false;
        for (let ti = 0; ti < DRONES.tiers.length; ti++) {
          if (buildFn(ti).ok) { ok = true; break; }
        }
        if (!ok) toast("can't build — need credits/bars or queue space", "#ff6b6b");
      }
      this.renderFortifyPanel();
    });
    // drone berths → berth-slot module edit · assign · recall (with swap) · swap pick
    fo.drones.addEventListener("click", (e) => {
      const o = this.dockedOutpost(); if (!o) return;
      const ui = this._foUI = this._foUI || { assign: false };
      // a berthed drone's own module slot: filled → unequip modal; empty → hint
      const slotEl = e.target.closest ? e.target.closest(".loSlot[data-berth]") : null;
      if (slotEl) {
        const bi = +slotEl.dataset.berth, si = +slotEl.dataset.dslot;
        const d = o.stationedDrones[bi], mod = d && (d.loadout || [])[si];
        if (!mod) { toast("drag a cargo module here to fit this slot"); return; }
        const modalItem = mod.srcItem || { name: mod.name, tier: "normal", cat: mod.type === "weapon" ? "weapons" : "utility" };
        this._ghOpenModal(modalItem, { unfitOutpostDrone: { berthIdx: bi, slotIdx: si },
          moduleRows: [[mod.type, mod.type === "weapon" ? mod.dmg + " dmg @ " + mod.fireRate + "/s" : "+" + mod.amount + "/s"], ["fuel/tick", mod.fuelCost]] });
        return;
      }
      const btn = e.target.closest ? e.target.closest("[data-recall],[data-assignopen],[data-assignpick],[data-assigncancel],[data-swappick],[data-swapcancel]") : null;
      if (!btn) return;
      if (btn.dataset.recall != null) {
        const bi = +btn.dataset.recall;
        if (this.state.playerFleet.length < DRONES.ownedMax) this.recallDroneFromOutpost(o, bi);
        else { ui.swap = bi; ui.assign = false; }   // hangar full → open swap picker
      }
      else if (btn.dataset.assignopen) { ui.assign = true; ui.swap = null; }
      else if (btn.dataset.assigncancel) ui.assign = false;
      else if (btn.dataset.assignpick != null) { if (this.assignDroneToOutpost(o, +btn.dataset.assignpick).ok) ui.assign = false; }
      else if (btn.dataset.swapcancel) ui.swap = null;
      else if (btn.dataset.swappick != null) { if (this.recallDroneWithSwap(o, ui.swap, +btn.dataset.swappick).ok) ui.swap = null; }
      this.renderFortifyPanel();
    });
    // cargo tiles → shared item modal: FIT TO OUTPOST (platform) / FIT → each berth drone / SELL
    fo.inv.addEventListener("click", (e) => {
      const tile = e.target.closest ? e.target.closest(".ghTile") : null;
      if (!tile || tile.dataset.inv == null) return;
      const idx = +tile.dataset.inv, item = this.state.inventory[idx];
      if (!item) return;
      const o = this.dockedOutpost();
      const targets = !o ? [] : (o.stationedDrones || []).map((d, bi) => ({ d, bi }))
        .filter(x => (x.d.loadout || []).length < DRONES.slotCount)
        .map(x => ({ berthIdx: x.bi, label: DRONES.tiers[x.d.tier].name + " b" + (x.bi + 1) }));
      this._ghOpenModal(item, { fortifyEquip: true, fortifyDroneTargets: targets, sell: true, invIdx: idx });
    });
  },

  // ---- flight HUD taps (returns true if consumed) ----
  // TRACTOR + engine-mode buttons removed (v4.1 declutter): SPACE / tap-a-rock tow,
  // Q toggles engine mode, thrust direction is automatic.
  gameButtons() {
    const W = CONFIG.W, H = CONFIG.H;
    const k = Math.min(W / 390, H / 700);
    // ── TOP ship strip (under SHD/ARM/HULL/FUEL vitals) ─────────────────────
    // Engine icon + thrust pills share one row (no label over FUEL text).
    const shipY = 72 * k;
    const thrW = 28, thrG = 3, thrH = 20;
    const engW = 22;
    const thrX0 = 10 + engW + 4;   // after engine glyph chip
    // ── Station action row (DOCK / FUEL / WARP) when near a berth ──────────
    const stY = 96 * k;
    const cluster = (typeof ForgeHUD !== "undefined" && ForgeHUD.bottomCluster)
      ? ForgeHUD.bottomCluster() : null;
    // Mute below SEC (y ~170*k). Hail stays under mute. Popup sits left of mute.
    const mute = { x: W - 48 * k, y: 196 * k, w: 36 * k, h: 22 * k };
    const hail = { x: mute.x, y: mute.y + 26 * k, w: mute.w, h: mute.h };
    const menuW = 110 * k, rowH = 22 * k, pad = 4 * k, gap = 3 * k;
    const muteMenu = { x: mute.x - menuW - 6 * k, y: mute.y, w: menuW, h: pad * 2 + rowH * 2 + gap };
    const muteMusic = { x: muteMenu.x + pad, y: muteMenu.y + pad, w: menuW - pad * 2, h: rowH };
    const muteSfx = { x: muteMusic.x, y: muteMusic.y + rowH + gap, w: muteMusic.w, h: rowH };
    // ── Bottom: tools left · quest left · radio right ──────────────────────
    return {
      dock:    { x: 12,  y: stY, w: 72, h: 26 },
      fuel:    { x: 90,  y: stY, w: 68, h: 26 },
      warp:    { x: 164, y: stY, w: 68, h: 26 },
      // Engine icon + thrust % on one row
      thrustIcon: { x: 10, y: shipY, w: engW, h: thrH },
      thrust25:  { x: thrX0,                     y: shipY, w: thrW, h: thrH },
      thrust50:  { x: thrX0 + (thrW + thrG),     y: shipY, w: thrW, h: thrH },
      thrust75:  { x: thrX0 + (thrW + thrG) * 2, y: shipY, w: thrW, h: thrH },
      thrust100: { x: thrX0 + (thrW + thrG) * 3, y: shipY, w: thrW, h: thrH },
      find:    { x: 12, y: stY + 32, w: 150, h: 26 },   // one of three still to choose (sectors.js)
      mute, hail, muteMenu, muteMusic, muteSfx,
      // Bottom-left cluster from ForgeHUD: quest → 2×4 modules → SURVEY|SCAN
      survey:  cluster ? cluster.survey : { x: 12, y: H - 38, w: 84, h: 26 },
      scan:    cluster ? cluster.scan   : { x: 102, y: H - 38, w: 84, h: 26 },
      // MAP has no button of its own: the mini-map dish IS the button (it draws
      // a ◈ badge on its lower-right rim). Saves a slot in the tool row.
      map: (typeof ForgeHUD !== "undefined" && ForgeHUD.minimapRect)
        ? ForgeHUD.minimapRect()
        : { x: W - 102 * k, y: 74 * k, w: 88 * k, h: 88 * k },
      quest:   cluster ? cluster.quest : { x: 12, y: H - 180, w: 168, h: 40 },
      // Radio: x/w only — height is short/long from state (game/radio.js)
      radio:   { x: W - 186, w: 176 },
    };
  },
  // The LAND button takes DOCK + FUEL's place when a world is the nearer thing to act on.
  landButton() {
    const s = this.state, near = this.nearestStationInfo();
    if (!s.nearLandKey || s.atStation || s.docked) return null;
    if (s.stationUI && near.station && s._nearLandDist >= near.dist - 40) return null;
    const { dock, fuel } = this.gameButtons();
    return { x: dock.x, y: dock.y, w: fuel.x + fuel.w - dock.x, h: dock.h,
      label: "◈ LAND ON " + String(s.nearPlanetName).toUpperCase() };
  },
  setThrustPower(v) {
    this.state.thrustPower = v;
    const store = HEADLESS ? null : this._saveStore(); if (store) store.setItem("sh_thrustPower", String(v));
    toast("thrust " + Math.round(v * 100) + "%");
  },
  flightTap(x, y) {
    const s = this.state, gb = this.gameButtons();
    const hit = r => r && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    if (s.audioMenuOpen) {
      if (hit(gb.mute)) { this.toggleMute(); return true; }
      if (hit(gb.muteMusic)) { this.toggleMusicMute(); return true; }
      if (hit(gb.muteSfx)) { this.toggleSfxMute(); return true; }
      if (hit(gb.muteMenu)) return true;
      s.audioMenuOpen = false;
      if (gb.hail && hit(gb.hail) && this.toggleHail) { this.toggleHail(); return true; }
      return true;
    }
    if (hit(gb.map)) { input.mapToggle = true; return true; }
    if (hit(gb.mute)) { this.toggleMute(); return true; }
    if (gb.hail && hit(gb.hail) && this.toggleHail) { this.toggleHail(); return true; }
    if (this.hitHailTalk && this.hitHailTalk(x, y)) return true;
    if (this.hitRadioHUD && this.hitRadioHUD(x, y)) return true;
    // Contact queue first — select active target without moving
    if (this.hitScanList) {
      const cid = this.hitScanList(x, y);
      if (cid != null) { this.selectScanTarget(cid); return true; }
    }
    if (hit(gb.scan)) { this.scanNearestEnemy(); return true; }    // SCAN — orange pulse + fill contact queue
    if (hit(gb.survey)) { input.deepScan = true; return true; }    // SURVEY — region POI sweep + aggro
    // Rocket icon: toggle hold-thrust ↔ tap-to-fly (mobile-friendly)
    if (gb.thrustIcon && hit(gb.thrustIcon)) {
      if (this.toggleTapFly) this.toggleTapFly();
      return true;
    }
    if (hit(gb.thrust25))  { this.setThrustPower(0.25); return true; }
    if (hit(gb.thrust50))  { this.setThrustPower(0.50); return true; }
    if (hit(gb.thrust75))  { this.setThrustPower(0.75); return true; }
    if (hit(gb.thrust100)) { this.setThrustPower(1.00); return true; }
    if (hit(gb.find) && this.waitingChoice()) { this.openWaitingChoice(); return true; }
    if (hit(this.landButton())) { input.landEdge = true; input.closeMenu = true; return true; }
    if (s.stationUI || s.atStation || s.docked) {
      if (hit(gb.dock)) {
        if (s.atStation || s.docked) input.dock = true;
        else toast("Closer to the berth to dock", "#7fdfff", 1.6);
        return true;
      }
      if (hit(gb.fuel)) {
        if (s.atStation || s.docked) input.refuel = true;
        else toast("Dock to refuel", "#7fdfff", 1.6);
        return true;
      }
    } else if (s.atOutpost && hit(gb.dock)) { input.dock = true; return true; }
    if (ForgeHUD.skillTap(x, y) >= 0) return true;
    // Empty fitted cells swallow the tap; cells past this hull's rack do not.
    if (ForgeHUD.hitSkillPad && ForgeHUD.hitSkillPad(x, y)) return true;
    // WARP on the same stationUI row as DOCK/FUEL
    const near = this.nearestStationInfo();
    const actionR = (CONFIG.stationActionR != null) ? CONFIG.stationActionR : 200;
    if ((s.stationUI || s.atStation || s.docked || (near.station && near.station.discovered && near.dist <= actionR)) && (
      ForgeHUD.hitWarpButton(x, y) || (gb.warp && hit(gb.warp))
    )) { input.warpToggle = true; return true; }
    return false;
  },
  // route a click while a dock/warp overlay is up (gear/store/warp tabs are DOM — handle themselves)
  overlayClick(x, y) {
    const s = this.state;
    if (s.onPlanet) { OVERWORLD.tap(x, y, s); return true; }   // planet surface: tap-to-move
    if (s.galaxyMapOpen) { this.galaxyMapClick(x, y); return true; }   // Phase 6
    if (s.warpOverlay) {
      const r = ForgeWorld.handleWarpClick(x, y);
      if (r.action === "close") { this._closeWarpOverlay(); }
      else if (r.action === "jump" && r.result && r.result.ok) this._afterWarp();
      return true;
    }
    if (STATION_ROOM.here(s)) return STATION_ROOM.tap(x, y, s);
    // store + warp dock tabs are DOM panels now — canvas click is a no-op
    if (s.docked && (s.dockTab === "store" || s.dockTab === "warp")) return true;
    return false;
  },
  openWarpOverlay() {
    const s = this.state; if (s.warpOverlay) return;
    if ((s.scrambledT || 0) > 0) { toast("warp scrambled — kill the disruptor", "#ff6b6b", 1.8); sfx("warn"); return; }
    s.warpOverlay = true; s.vx = s.vy = 0;
    ForgeWorld.openWarpUI((station) => { toast("⌘ warped to " + station.name); this._afterWarp(); });
  },
  _closeWarpOverlay() { const s = this.state; s.warpOverlay = false; ForgeWorld.closeWarpUI(); },

  nearestStationInfo() {
    const s = this.state; let best = null, bd = 1e18;
    for (const st of ForgeWorld.getStations()) { const d = this.dist(s.x, s.y, st.pos.x, st.pos.y); if (d < bd) { bd = d; best = st; } }
    if (!best) return { dist: 1e9, rep: null, proximity: null, station: null };
    return { dist: bd, station: best, rep: best.discovered ? best.reputation : null,
      proximity: { name: best.name, discovered: best.discovered, angle: Math.atan2(best.pos.y - s.y, best.pos.x - s.x) } };
  },

  // ---- ForgeHUD state (drawn each flight frame) ----
  buildHudState() {
    const s = this.state, h = s.hp, d = s.derived;
    const sk = ForgeEquipment.getSkillState();
    const w = this.activeWeaponItem(), near = this.nearestStationInfo();
    const mods = s._nebMods || { inNebula: false, color: null };
    // One descriptor per fitted rack slot. HUD draws only hullEquipSlots cells.
    const skills = sk.map((x, i) => {
      const it = x.item;
      if (!it) return { item: null };
      if (it.weapon) {
        const total = ForgeCombat.weaponCooldownMs(it, { fireRate: d.fireRate });
        return { item: it, active: x.active, kind: "weapon",
                 cooldownRemaining: x.active ? (s.weaponCd || 0) : 0, cooldownTotal: total };
      }
      return { item: it, active: x.active, kind: "skill",
               cooldownRemaining: x.cooldownRemaining, cooldownTotal: x.cooldownTotal };
    });
    return {
      arena: s.playMode === "battle",   // neither a base nor a galaxy map
      hp: { shield: h.shield, shieldMax: h.shieldMax, armor: h.armor, armorMax: h.armorMax, hull: h.hull, hullMax: h.hullMax },
      fuel: s.fuel, fuelMax: s.fuelMax, solar: s.fuelOut,
      credits: s.credits, dist: Math.hypot(s.x - (GAME._oreCenter ? GAME._oreCenter.x : 0), s.y - (GAME._oreCenter ? GAME._oreCenter.y : 0)),
      coord: { x: Math.round(s.x), y: Math.round(s.y) },
      region: s.currentRegionId != null ? s.currentRegionId : null,
      reputation: near.rep,
      minimap: this.buildMinimap(),
      weapon: w ? { type: w.weapon.type, ammo: w.ammo } : null,
      proximity: near.station && near.dist < 1400 ? near.proximity : null,
      docked: !!(s.atStation || s.docked),
      stationDist: near.dist,
      stationUI: !!(s.stationUI || s.atStation || s.docked),
      skills: skills,
      skillSlots: this.hullEquipSlots ? this.hullEquipSlots() : (skills.length || 0),
      weaponSlots: this.hullWeaponSlots ? this.hullWeaponSlots() : 2,
      systemSlots: this.hullSystemSlots ? this.hullSystemSlots() : 1,
      buffs: s.buffs || null,
      brownout: !!(s.brownout || (this.isBrownout && this.isBrownout())),
      toasts: toasts,
      inNebula: mods.inNebula, nebulaColor: mods.color,
      flash: { hull: s.flash / CONFIG.flashT, shield: s.shieldFlash || 0 },
      gameOver: false, t: s.t,
    };
  },

  // SEC badge near the minimap — updates once per second to avoid per-frame atan2
  drawSecBadge(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (s._secT == null || s.t - s._secT >= 1) {
      s._secT = s.t;
      s._secLevel = getDangerLevel(s.x, s.y);
    }
    const dl = s._secLevel || 1;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const x = CONFIG.W - 14 * k, y = 170 * k;
    g.font = `bold ${Math.max(10, 12 * k) | 0}px monospace`;
    g.textAlign = "right";
    g.fillStyle = dangerColor(dl);
    g.fillText("SEC " + dl, x, y);
    g.textAlign = "left";
  },

  // draw the small game-owned action buttons ForgeHUD doesn't provide (dock/refuel only)
  drawControls(g) {
    if (HEADLESS) return;
    const s = this.state, gb = this.gameButtons();
    const btn = (r, label, on, fg) => {
      g.fillStyle = on ? "#57d1c9" : "rgba(20,29,43,0.9)"; g.strokeStyle = "#333f50"; g.lineWidth = 1;
      g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 8); g.fill(); g.stroke();
      g.fillStyle = on ? "#0d1017" : (fg || "#e8edf4"); g.font = "bold 10px monospace"; g.textAlign = "center";
      g.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 3.5); g.textAlign = "left";
    };
    // No MAP button — the mini-map dish is the map control (ForgeHUD draws its
    // ◈ badge; gameButtons().map is the dish's own rect).
    // SCAN — fills the contact queue (quiet). Orange while ready / pulsing.
    // Selecting a contact from the list sets the active target (not this button).
    const aq = this.activeQuest && this.activeQuest();
    const questMarkNear = !!(aq && aq.nearObj && (aq.action === "special_scout" || aq.action === "special_end")
      && aq.phase === "escort" && !aq.scanning);
    const questScanning = !!(aq && aq.scanning);
    const siteScan = this._siteScanHud && this._siteScanHud();
    const siteReady = !!(siteScan && siteScan.mode === "ready");
    const siteScanning = !!(siteScan && siteScan.mode === "scanning");
    const listN = (s.scanList && s.scanList.length) || 0;
    const outOfRange = (s._outOfRange || 0) > 0;
    const onCd = (s.scanPulseCd || 0) > 0 && !s.scanPulse && !questMarkNear && !questScanning
      && !siteReady && !siteScanning;
    // Always keep the word SCAN readable — never replace the label with a bare
    // contact count (that used to render as just "8" on the small button).
    let scanOn = false, scanCol = "#ff8a3c", scanLabel = "⊕ SCAN";
    if (outOfRange) {
      scanLabel = "TOO FAR"; scanCol = "#ff5050";
    } else if (questScanning) {
      scanOn = true; scanCol = "#0d1017";
      const hold = (aq && aq.scanHold) || 3;
      scanLabel = "SCAN " + Math.round(Math.min(1, (aq.scanT || 0) / hold) * 100) + "%";
    } else if (siteScanning) {
      scanOn = true; scanCol = "#0d1017";
      scanLabel = "SCAN " + Math.round((siteScan.frac || 0) * 100) + "%";
    } else if (siteReady) {
      scanOn = true; scanCol = "#0d1017"; scanLabel = siteScan.label;
    } else if (s.scanPulse) {
      scanOn = true; scanCol = "#0d1017";
      scanLabel = "SCAN " + Math.round((s.scanPulse.t / s.scanPulse.dur) * 100) + "%";
    } else if (onCd) {
      scanLabel = "SCAN " + Math.ceil(s.scanPulseCd) + "s"; scanCol = "#8a5a3a";
    } else if (questMarkNear) {
      scanOn = true; scanCol = "#0d1017"; scanLabel = "⊕ SCAN!";
    } else {
      // Ready: fixed label. Contact count lives on the TARGETS panel, not here.
      scanOn = false; scanCol = "#ff8a3c"; scanLabel = "⊕ SCAN";
    }
    btn(gb.scan, scanLabel, scanOn && !outOfRange, scanCol);
    // Small contact-count badge when the queue is populated (doesn't eat the label)
    if (listN > 0 && !outOfRange && !s.scanPulse && !questScanning && !siteScanning && !onCd) {
      const bx = gb.scan.x + gb.scan.w - 2, by = gb.scan.y + 2;
      g.fillStyle = "#ff8a3c";
      g.beginPath(); g.arc(bx, by, 7, 0, TAU); g.fill();
      g.fillStyle = "#0d1017";
      g.font = "bold 8px monospace"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(String(Math.min(99, listN)), bx, by + 0.5);
      g.textAlign = "left"; g.textBaseline = "alphabetic";
    }
    // SURVEY — region sensor sweep. Cyan and inviting in an unsurveyed sector,
    // dim once this region is known, filling while the 5s channel runs.
    const curReg = this.regionAt(s.x, s.y);
    const swept = this.regionScanned(curReg);
    if (s.scanCh) btn(gb.survey, "⊙ " + Math.round(s.scanCh.t / s.scanCh.dur * 100) + "%", true, "#0d1017");
    else btn(gb.survey, swept ? "⊙ SURVEYED" : "⊙ SURVEY", false, swept ? "#5a6a82" : "#57e6ff");
    // Out-of-range warning blink
    if (outOfRange && ((s.t * 4) | 0) % 2 === 0) {
      g.fillStyle = "rgba(255,80,80,0.12)";
      g.beginPath(); g.roundRect(gb.scan.x, gb.scan.y, gb.scan.w, gb.scan.h, 8); g.fill();
    }
    // Quest mark ready — soft orange glow on the SCAN button
    if ((questMarkNear || siteReady) && !outOfRange && ((s.t * 4) | 0) % 2 === 0) {
      g.fillStyle = "rgba(255,138,60,0.18)";
      g.beginPath(); g.roundRect(gb.scan.x, gb.scan.y, gb.scan.w, gb.scan.h, 8); g.fill();
    }
    // Speaker — sits under SEC badge (not overlapping SEC text). Popup is left of mute.
    const mu = gb.mute;
    const bothOff = !!(s.sfxMuted && s.musicMuted);
    const mixed = !bothOff && !!(s.sfxMuted || s.musicMuted);
    g.fillStyle = "rgba(20,29,43,0.9)";
    g.strokeStyle = s.audioMenuOpen ? "#57e6ff" : "#333f50";
    g.lineWidth = s.audioMenuOpen ? 1.6 : 1;
    g.beginPath(); g.roundRect(mu.x, mu.y, mu.w, mu.h, 6); g.fill(); g.stroke();
    g.font = `${Math.max(11, mu.h * 0.55) | 0}px monospace`; g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = bothOff ? "#7f8ea6" : mixed ? "#c8a96e" : "#8fd0ff";
    g.fillText(bothOff ? "🔇" : "🔊", mu.x + mu.w / 2, mu.y + mu.h / 2 + 1);
    const hu = gb.hail;
    if (hu) {
      g.fillStyle = "rgba(20,29,43,0.9)";
      g.strokeStyle = s.hailMode ? "#57e6ff" : "#333f50"; g.lineWidth = s.hailMode ? 1.6 : 1;
      g.beginPath(); g.roundRect(hu.x, hu.y, hu.w, hu.h, 6); g.fill(); g.stroke();
      g.font = `${Math.max(8, hu.h * 0.42) | 0}px monospace`; g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = s.hailMode ? "#57e6ff" : "#ff9a3c";
      g.fillText(s.hailMode ? "HAIL" : "ATK", hu.x + hu.w / 2, hu.y + hu.h / 2 + 1);
    }
    if (s.audioMenuOpen && gb.muteMenu) {
      const pan = gb.muteMenu;
      g.fillStyle = "rgba(12,18,28,0.96)"; g.strokeStyle = "#57e6ff"; g.lineWidth = 1;
      g.beginPath(); g.roundRect(pan.x, pan.y, pan.w, pan.h, 6); g.fill(); g.stroke();
      const row = (r, label, muted) => {
        g.fillStyle = muted ? "rgba(40,48,60,0.9)" : "rgba(20,29,43,0.9)";
        g.strokeStyle = muted ? "#333f50" : "#8fd0ff"; g.lineWidth = 1;
        g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 5); g.fill(); g.stroke();
        g.font = `bold ${Math.max(8, r.h * 0.42) | 0}px monospace`;
        g.textBaseline = "middle";
        g.textAlign = "left"; g.fillStyle = muted ? "#7f8ea6" : "#e8edf4";
        g.fillText(label, r.x + 6, r.y + r.h / 2 + 0.5);
        g.textAlign = "right"; g.fillStyle = muted ? "#7f8ea6" : "#8fd0ff";
        g.fillText(muted ? "OFF" : "ON", r.x + r.w - 6, r.y + r.h / 2 + 0.5);
      };
      row(gb.muteMusic, "MUSIC", !!s.musicMuted);
      row(gb.muteSfx, "SFX", !!s.sfxMuted);
    }
    g.textAlign = "left"; g.textBaseline = "alphabetic";
    // Station actions — DOCK / FUEL / WARP share stationUI (same range as warp).
    // DOCK only latches when inside dockR (atStation); button still shows with WARP.
    {
      const land = this.landButton();
      if (land) btn(land, land.label, true, "#0d1017");
      else if (s.stationUI || s.atStation || s.docked) {
        btn(gb.dock, "◈ DOCK", !!(s.atStation || s.docked), "#0d1017");
        btn(gb.fuel, "⛽ FUEL", false, "#7bd88f");
      } else if (s.atOutpost) btn(gb.dock, "◈ DOCK", true, "#0d1017");
    }
    if (this.waitingChoice()) btn(gb.find, "★ CHOOSE ONE OF 3", false, "#57d1c9");
    // Ship strip: engine glyph + thrust pills (hull name is not shown in flight)
    // Rocket = toggle hold-thrust ↔ tap-to-fly (lit when tap-fly is armed)
    const ic = gb.thrustIcon;
    if (ic) {
      const tapOn = !!s.tapFly;
      g.fillStyle = tapOn ? "#57d1c9" : "rgba(13,16,23,0.9)";
      g.strokeStyle = tapOn ? "#a8fff0" : "#57d1c9"; g.lineWidth = tapOn ? 1.5 : 1;
      g.beginPath(); g.roundRect(ic.x, ic.y, ic.w, ic.h, 5); g.fill(); g.stroke();
      g.font = `${Math.max(11, 12)}px monospace`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = tapOn ? "#0d1017" : "#7fdfff";
      g.fillText("🚀", ic.x + ic.w / 2, ic.y + ic.h / 2 + 1);
      g.textBaseline = "alphabetic"; g.textAlign = "left";
    }
    // Tap-fly destination marker (world → screen)
    if (s.tapFly && s.tapFlyDest && !s.docked && !s.onPlanet) {
      this.drawTapFlyDest(g);
    }
    const tp = s.thrustPower || 0.75;
    btn(gb.thrust25,  "25",  tp === 0.25, tp === 0.25 ? "#0d1017" : "#9aa7b8");
    btn(gb.thrust50,  "50",  tp === 0.50, tp === 0.50 ? "#0d1017" : "#9aa7b8");
    btn(gb.thrust75,  "75",  tp === 0.75, tp === 0.75 ? "#0d1017" : "#9aa7b8");
    btn(gb.thrust100, "100", tp === 1.00, tp === 1.00 ? "#0d1017" : "#9aa7b8");
    if ((s.scrambledT || 0) > 0) {
      g.fillStyle = "rgba(40,8,8,0.82)"; g.strokeStyle = "#ff6b6b"; g.lineWidth = 1.2;
      g.beginPath(); g.roundRect(12, 100, 148, 22, 6); g.fill(); g.stroke();
      g.fillStyle = "#ff8a8a"; g.font = "bold 10px monospace"; g.textAlign = "center";
      g.fillText("SCRAMBLED — NO WARP", 86, 115); g.textAlign = "left";
    }
    // Weapon range ring — drawn in world space so player can see their effective reach
    if (!s.atStation && !s.atOutpost && !s.docked) this.drawWeaponRangeRing(g);
    // Decay out-of-range indicator
    if (s._outOfRange > 0) s._outOfRange--;
  },

  // Waypoint reticle for tap-to-fly: soft cyan ring + cross at the world point.
  drawTapFlyDest(g) {
    if (HEADLESS) return;
    const s = this.state, dest = s.tapFlyDest;
    if (!dest) return;
    const p = this.S(dest.x, dest.y);
    const pad = 10;
    if (p.x < -pad || p.y < -pad || p.x > CONFIG.W + pad || p.y > CONFIG.H + pad) {
      // Edge chevron toward off-screen dest
      const cx = CONFIG.W / 2, cy = CONFIG.H / 2;
      const dx = p.x - cx, dy = p.y - cy;
      const ang = Math.atan2(dy, dx);
      const m = Math.min(
        (CONFIG.W / 2 - 18) / Math.max(0.01, Math.abs(Math.cos(ang))),
        (CONFIG.H / 2 - 18) / Math.max(0.01, Math.abs(Math.sin(ang)))
      );
      const ex = cx + Math.cos(ang) * m, ey = cy + Math.sin(ang) * m;
      g.fillStyle = "rgba(87,209,201,0.9)";
      g.save(); g.translate(ex, ey); g.rotate(ang);
      g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, 5); g.lineTo(-5, -5); g.closePath(); g.fill();
      g.restore();
      return;
    }
    const pulse = 0.55 + 0.45 * Math.sin((s.t || 0) * 3.5);
    const z = (s.cam && s.cam.zoom) || 1;
    const rr = Math.max(10, 14 * z);
    g.strokeStyle = `rgba(87,209,201,${0.55 + 0.35 * pulse})`;
    g.lineWidth = 1.8;
    g.beginPath(); g.arc(p.x, p.y, rr, 0, TAU); g.stroke();
    g.beginPath(); g.arc(p.x, p.y, rr * 0.45, 0, TAU); g.stroke();
    g.beginPath();
    g.moveTo(p.x - rr - 3, p.y); g.lineTo(p.x - rr * 0.35, p.y);
    g.moveTo(p.x + rr * 0.35, p.y); g.lineTo(p.x + rr + 3, p.y);
    g.moveTo(p.x, p.y - rr - 3); g.lineTo(p.x, p.y - rr * 0.35);
    g.moveTo(p.x, p.y + rr * 0.35); g.lineTo(p.x, p.y + rr + 3);
    g.stroke();
    g.fillStyle = "rgba(87,209,201,0.85)";
    g.font = "bold 9px monospace"; g.textAlign = "center";
    g.fillText("NAV", p.x, p.y - rr - 6);
    g.textAlign = "left"; g.lineWidth = 1;
  },

  drawWeaponRangeRing(g) {
    const s = this.state;
    const w = this.activeWeaponItem(); if (!w) return;
    const sk = ForgeEquipment.getSkillState();
    const eq = ForgeEquipment.getEquipped();
    const slotIdx = eq.slots.indexOf(w); if (slotIdx < 0 || !sk[slotIdx] || !sk[slotIdx].active) return;
    const range = this.gunReach(w, this.findCombatTarget(ForgeCombat.getLock().targetId));
    const cam = s.cam, W = CONFIG.W, H = CONFIG.H;
    const cx = W / 2 + (s.x - cam.x), cy = H / 2 + (s.y - cam.y);
    const screenR = range * cam.zoom;
    const outOfRange = (s._outOfRange || 0) > 0;
    g.save();
    g.strokeStyle = outOfRange ? "rgba(255,80,80,0.35)" : "rgba(255,138,60,0.25)";
    g.lineWidth = outOfRange ? 2 : 1;
    g.setLineDash([6, 6]);
    g.beginPath(); g.arc(cx, cy, screenR, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.restore();
  },
});
