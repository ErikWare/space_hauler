// Old saves still load:  node tests/check_saves.js [game.html]
// Every file in tests/saves/ was written by an older build (tests/saves/make.js plays them). Each is
// put into the save slot, loaded by the shipped game.html, compared with what the OLD file says,
// saved, loaded and compared again. Exit 1 names the save and the field.
"use strict";
const fs = require("fs"), path = require("path");
globalThis.__HARNESS_HEADLESS__ = true;
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "game.html"), "utf8");
(0, eval)(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
const G = globalThis.GAME, OW = globalThis.OVERWORLD, stations = () => globalThis.ForgeWorld.getStations();

// Differences that are meant to be there, each with its reason. One that no longer differs fails too.
const REFILLED = "that world had 1782 ore fields, today's has 1819 in other places (layout of 2026-09-01), so the amounts "
  + "cannot be matched by position; all fields start full, which only gives the player ore";
const EXPECTED = {
  "2026-07-28-9126dae.json": { "field stock": REFILLED, "field salvage": REFILLED },
};
// The world of 2026-07 had up to 258 outposts, today's has 247. Records of op248 and up that nobody
// held have no platform to go to: 6 of them x 7 values were the 42 differences of the July save.
// They carry nothing of the player's. One the PLAYER held moves to a free platform (save.js), so the
// held ones are compared by what is in them, and by id where the platform still exists.

const names = list => (list || []).filter(Boolean).map(i => [i.base, i.tier || i.rarity, i.name].join("/")).sort();
const drones = list => (list || []).map(d => [d.tier, d.role === "tank" ? "escort" : d.role, d.maxHp, Math.round(d.hp)].join("/")).sort();
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const some = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v));
const held = o => ({ modules: names(o.modules), drones: drones(o.stationedDrones), guards: drones(o.droneGuards), shield: o.shield, armor: o.armor, hull: o.hull });
const ore = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v.count).map(([k, v]) => [k, v.count]));
const job = q => pick(q, ["id", "kind", "action", "stationId", "title", "reward", "status", "regionId", "siteId", "outpostId", "need", "have", "scanT", "holdT", "collected", "tiers", "nodes"]);
const farm = f => ({ day: f.day, tilled: [...new Set(f.tilled)].sort(), crops: Object.fromEntries(Object.entries(f.crops).map(([k, c]) => [k, [c.sp, c.prog]])),
  store: some(f.inv), jobs: some(f.quests), friends: some(f.friend), plots: some(f.plots), felled: Object.keys(f.gone).sort() });
const each = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, f(v)]));
const NUMBERS = ["credits", "xp", "level", "skillPoints", "capturedOutpostCount", "maxDangerReached", "creditsEarned", "timePlayed", "tradeRouteEarnings", "refineBonus"];

// The same list of fields, read from an old file (x = the file) or from the running game (x = GAME.state).
// `ids` are the outposts that both the old world and today's have.
function view(x, live, ids) {
  const mine = x.outposts.filter(o => o.owner === "player");
  return {
    ...pick(x, NUMBERS),
    faction: x.playerFaction || null, face: x.playerPortraitId || null, "home station": x.homeStationId,
    ore: ore(x.ore), bars: some(x.refinedBars), skills: some(x.skills),
    "discovered stations": (live ? stations() : x.stations).filter(st => st.discovered).map(st => st.id),
    ships: x.ships.map(sh => sh.hullKey), "active ship": x.activeShipId,
    "modules (ships and hold)": names([...x.ships.flatMap(sh => sh.slots), ...x.inventory]),
    "fleet drones": drones(live ? x.playerFleet : x.fleet),
    "outposts held": mine.map(o => JSON.stringify(held(o))).sort(),
    "outposts held, by id": Object.fromEntries(mine.filter(o => ids.kept.has(o.id)).map(o => [o.id, held(o)])),
    "other outposts": Object.fromEntries(x.outposts.filter(o => ids.others.has(o.id)).map(o => [o.id, [o.owner, o.faction, !!o.discovered, o.shield, o.armor, o.hull]])),
    "running quests": (x.quests || []).map(job), "tracked quest": x.activeQuestId == null ? null : x.activeQuestId,
    "finished contracts": x.mercCompleted || [], "story seen": some((x.vn || {}).seen), "story flags": some((x.vn || {}).flags),
    "city hall jobs": x.questState || null, "July farms": x.planetProgress || {},
    farms: each(x.overworld, farm), "ship's hold": some(x.planetCargo), "seed bag": some(x.seedBag),
    "field stock": live ? x.fields.map(f => Math.round(f.stock)) : x.fieldStock,
    "field salvage": live ? x.fields.map(f => Math.round(f.junkStock || 0)) : x.fieldJunk,
  };
}
const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.01
  : a && b && typeof a === "object" && typeof b === "object"
    ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k]))
    : a === b || (a == null && b == null);
const short = v => { const t = JSON.stringify(v); return t === undefined ? "nothing" : t.length > 160 ? t.slice(0, 160) + "..." : t; };
function firstDiff(a, b, at) {   // the smallest part that differs, for the message
  if (a && b && typeof a === "object" && typeof b === "object")
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) return firstDiff(a[k], b[k], at + "." + k);
  return at + ": saved " + short(a) + ", loaded " + short(b);
}

function checkSave(file) {
  const bad = [], old = JSON.parse(fs.readFileSync(path.join(__dirname, "saves", file), "utf8")).save;
  const fail = (when, msg) => bad.push(file + ", " + when + ", " + msg), expected = EXPECTED[file] || {};
  const box = new Map(), slots = "fieldStock" in old;   // the July 16 build knew one save, not three slots
  G._storeOverride = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  box.set(slots ? "space_hauler_save_1" : "space_hauler_save", JSON.stringify(old));
  if (!slots && !G.migrateLegacySave()) fail("load", "the single save of July did not move to slot 1");

  let ids;
  const load = () => { G.init(); const ok = G.applySaveData(G.readSlot(1)); if (!ok) throw new Error("refused by applySaveData"); };
  const compare = when => {
    const s = G.state, was = view(old, false, ids), now = view(s, true, ids);
    for (const f of Object.keys(was)) {
      // a build that did not know the field yet has no opinion on it, except where it had an empty default
      if (was[f] === undefined) continue;
      const eq = same(was[f], now[f]);
      if (!eq && !expected[f]) fail(when, firstDiff(was[f], now[f], f));
      if (eq && expected[f]) fail(when, f + ": no longer differs, remove it from EXPECTED");
    }
    for (const f of ["field stock", "field salvage"]) if (expected[f] && s.fields.some(q => !q.active && f === "field stock" && q.stock < q.cap)) fail(when, f + ": must start full");
    const seen = old.exploredTiles.filter(t => !s.exploredTiles.has(t)).length;
    if (seen) fail(when, "explored map: " + seen + " tiles lost");
    // the ship starts at the berth it was saved at, wherever that berth is in today's world
    const sp = old.savePoint, home = stations().find(st => st.id === (sp && sp.kind === "station" ? sp.id : old.homeStationId)).pos;
    const at = sp && sp.kind === "outpost" ? G.outpostById(ids.kept.has(sp.id) ? sp.id : s.savePoint.id) : home;
    if (!at) return fail(when, "save point: no berth " + s.savePoint.id + " in today's world");
    if (at.owner && at.owner !== "player") fail(when, "save point: " + at.id + " is not the player's");
    if (Math.hypot(s.x - at.x, s.y - at.y) > 200) fail(when, "save point: the ship starts " + Math.round(Math.hypot(s.x - at.x, s.y - at.y)) + " units from its berth " + (sp ? sp.name : "at home"));
  };

  load();
  const mineOld = new Set(old.outposts.filter(o => o.owner === "player").map(o => o.id));
  const mineNow = new Set(G.state.outposts.filter(o => o.owner === "player").map(o => o.id));
  const exist = old.outposts.map(o => o.id).filter(id => G.outpostById(id));
  ids = { kept: new Set(exist.filter(id => mineOld.has(id))), others: new Set(exist.filter(id => !mineOld.has(id) && !mineNow.has(id))) };
  compare("first load");
  for (const world of Object.keys(old.overworld || {})) { OW.land(G.state, world); G.state.onPlanet = false; }   // landing migrates the farm
  compare("after landing");
  G.writeSlot(1, JSON.parse(JSON.stringify(G.serializeGame())));
  const kept = G.readSlot(1);
  for (const k of Object.keys(old)) if (!(k in kept)) fail("save again", k + ": no longer written to the save");
  load();
  compare("second load");
  delete G._storeOverride;
  return bad;
}

let failed = 0;
for (const file of fs.readdirSync(path.join(__dirname, "saves")).filter(f => f.endsWith(".json")).sort()) {
  let bad;
  try { bad = checkSave(file); } catch (e) { bad = [file + ": " + e.stack.split("\n").slice(0, 3).join(" ")]; }
  console.log((bad.length ? "FAIL   " : "GREEN  ") + "old save " + file);
  for (const b of bad) console.log("       " + b);
  failed += bad.length;
}
process.exit(failed ? 1 : 0);
