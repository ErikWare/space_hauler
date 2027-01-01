// Old saves still load:  node tests/check_saves.js [game.html]
// Every file in tests/saves/ was written by an older build (tests/saves/make.js plays them). Each is
// put into the save slot, loaded by the shipped game.html, compared with what the OLD file says,
// saved, loaded and compared again. Exit 1 names the save and the field.
// First the world itself: saves keep fields, rocks and outposts by number, so a new game must lay out the same world as ever.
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

// Sectors came after these saves: they are worked out from who holds the outposts. By the id of the main outpost; a save not named here has none cleared.
const SECTORS = { "2026-12-30-d294b7d.json": { cleared: "op120,op53", contested: "op56,op85" } };

const names = list => (list || []).filter(Boolean).map(i => [i.base, i.tier || i.rarity, i.name].join("/")).sort();
const drones = list => (list || []).map(d => [d.tier, d.role === "tank" ? "escort" : d.role, d.maxHp, Math.round(d.hp)].join("/")).sort();
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
const some = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v));
const held = o => ({ modules: names(o.modules), drones: drones(o.stationedDrones), guards: drones(o.droneGuards), shield: o.shield, armor: o.armor, hull: o.hull });
const ore = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v.count).map(([k, v]) => [k, v.count]));
const job = q => pick(q, ["id", "kind", "action", "stationId", "title", "reward", "status", "regionId", "siteId", "outpostId", "need", "have", "scanT", "holdT", "collected", "tiers", "nodes"]);
const combat = c => ({ ...pick(c, ["type", "title", "reward", "stationId", "difficulty", "killsNeeded", "killsDone", "amountNeeded", "amountDone", "targetKilled", "raidWave", "raidDone", "raidNeeded", "status"]), ships: c.left });
const farm = f => ({ day: f.day, tilled: [...new Set(f.tilled)].sort(), crops: Object.fromEntries(Object.entries(f.crops).map(([k, c]) => [k, [c.sp, c.prog]])),
  store: some(f.inv), jobs: some(f.quests), friends: some(f.friend), plots: some(f.plots), felled: Object.keys(f.gone).sort(), "talked about": some(f.told), "what friends gave and asked": some(f.bond), "his house": f.home || null, trees: each(f.trees, q => [q.id, q.prog, q.wet]) });
const each = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, f(v)]));
// Heavy body sites. broken and hurt: parts by id, where the old build knew parts; what a site has lost since long ago (fallen) is not the player's doing.
const guardsLeft = old => { const now = G.siteById(old.id); return now.fight.armed && !old.emp || G._siteEarly(now) ? Math.min(now.guardRecs.length, old.guardRecs.length) : old.guardRecs.length; };   // a site in an early sector has fewer since 1.1
const site = (t, live, old) => ({ found: !!t.discovered, scanned: !!t.lootScanned, claimed: !!t.chestClaimed, wave: t.clearWave | 0, guards: t.guardRecs.slice(0, guardsLeft(old)).map(r => [!!r.alive, r.frac]),   // July had fewer of them
  ...(!old.emp || !old.emp.broken ? {} : live ? { over: !G.siteStands(t), broken: t.fight.saved().broken.filter(id => !t.fight.plan.parts.find(p => p.id === id).fallen).sort(), hurt: t.fight.saved().hurt } : { over: t.emp.destroyed, broken: t.emp.broken.filter(id => !/^ruin/.test(id)).sort(), hurt: t.emp.hurt }) });
const NUMBERS = ["credits", "xp", "level", "skillPoints", "capturedOutpostCount", "maxDangerReached", "shipsLost", "creditsEarned", "timePlayed", "tradeRouteEarnings", "refineBonus"];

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
    "running contract": live ? G.serializeContracts().map(combat) : x.contracts && x.contracts.map(combat),
    "finished contracts": x.mercCompleted || [], "story seen": some((x.vn || {}).seen), "story flags": some((x.vn || {}).flags),
    "city hall jobs": x.questState || null, "July farms": x.planetProgress || {},
    farms: each(x.overworld, farm), "ship's hold": some(x.planetCargo), "land zoom": x.landZoom || (live ? "missing" : 1), "hall zoom": x.hallZoom || (live ? "missing" : 1), "seed bag": some(x.seedBag), "fruits picked": some(x.picked),
    sites: Object.fromEntries((x.sites || []).filter(t => ids.sites.has(t.id)).map(t => [t.id, site(t, live, ids.sites.get(t.id))])),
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
    // a site taken before it had guns never gets them
    for (const t of old.sites || []) if (!t.emp && ids.sites.has(t.id) && G.siteById(t.id).fight.armed && (t.lootScanned || t.chestClaimed || t.clearWave > 0 || !t.guardRecs.some(r => r.alive))) fail(when, "site " + t.id + ": it was cleared, now it has guns");
    // danger 7 and up holds fortresses since 1.1, but where a player had hurt the two turrets that stood there, those stay
    for (const t of old.sites || []) { const now = t.emp && t.emp.broken && G.siteById(t.id); if (!now || now.dangerLevel < 7) continue; const touched = t.clearWave > 0 || t.emp.destroyed || Object.keys(t.emp.hurt).length > 0 || t.emp.broken.some(id => !id.startsWith("ruin"));
      if (!touched && !G.siteIsFortress(now)) fail(when, "site " + t.id + ": nobody had touched it, it should be a fortress"); }
    const taken = state => s.sectors.filter(q => G.sectorState(q) === state).map(q => q.id).sort().join(), want = SECTORS[file] || { cleared: "" };
    for (const k in want) if (taken(k) !== want[k]) fail(when, "sectors " + k + ": saved " + want[k] + ", loaded " + taken(k));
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
  ids = { kept: new Set(exist.filter(id => mineOld.has(id))), others: new Set(exist.filter(id => !mineOld.has(id) && !mineNow.has(id))), sites: new Map((old.sites || []).filter(t => G.siteById(t.id)).map(t => [t.id, t])) };
  compare("first load");
  for (const world of Object.keys(old.overworld || {})) { OW.land(G.state, world); G.state.onPlanet = false; }   // landing migrates the farm
  compare("after landing");
  G.writeSlot(1, JSON.parse(JSON.stringify(G.serializeGame())));
  const kept = G.readSlot(1);
  for (const k of Object.keys(old)) if (!(k in kept)) fail("save again", k + ": no longer written to the save");
  load();
  compare("second load");
  Object.assign(G.state, { landZoom: 0.7, hallZoom: 0.9 }); if (!G.applySaveData(JSON.parse(JSON.stringify(G.serializeGame()))) || G.state.landZoom !== 0.7 || G.state.hallZoom !== 0.9) fail("a set zoom of land and halls", "is not kept");
  delete G._storeOverride;
  return bad;
}

// The world of a new game: the stations in words, the rest as "how many, fingerprint". A line that differs means that players'
// worlds move: an rnd() call more or less in world setup, or changed data. Paste the new line only if that is wanted.
const WORLD = {
  "station 0": "Homeport Mira | krag | krag_depths | -27477 | 49597 | store 17, b9033798b6 | bars ecb6f95f5c",
  "station 1": "Vesper Station | vex | vex_crucible | 13177 | -6513 | store 19, dc922f180e | bars ee4022c2e0",
  "station 2": "Cinder Station | vex | vex_ironwall | 16547 | 16498 | store 16, f14f3aaf68 | bars b9913a5aaa",
  "station 3": "Arix Station | vex | vex_embergate | 58048 | -159 | store 16, 18d34909fd | bars b31fe13216",
  "station 4": "Dusk Station | krag | krag_frontier | 2675 | 29919 | store 14, c42622029b | bars c73b15b8e0",
  "station 5": "Sorn Station | krag | krag_wardens | -62117 | 26891 | store 22, 593df535f1 | bars 7fb3f928b8",
  "station 6": "Halveth Station | nox | nox_voidrim | -28933 | -51101 | store 16, 6708d80fec | bars 5f0f362655",
  "station 7": "Nox Prime Station | nox | nox_shadowbasin | -7640 | -72266 | store 17, 5ce05c108e | bars d72431eeb3",
  "station 8": "Wrecker's Anchorage | krag | krag_ashfield | -21796 | 31128 | store 18, 89ba207139 | bars 081ebea3b2",
  "station 9": "Shrine Terminus | nox | nox_palemarch | -54378 | -25357 | store 22, bf25858f75 | bars f734ede2c2",
  "planets": "8, 8ffec6ddff",
  "fields": "1819, 67a0f23677",
  "rocks": "300, 9edcdad2d2",
  "junk": "425, 889c90a977",
  "regions": "1425, 28773c8f8f",
  "outposts": "247, cc55e5522f",
  "sites": "315, 0b47ea8eaf",
  "obstacles": "170, adf346d897",
  "enemy bases": "2, ae7a1b9d24",
};
function world() {
  G.init();
  const s = G.state, print = v => require("crypto").createHash("sha1").update(JSON.stringify(v, (k, x) => typeof x === "number" ? +x.toFixed(1) : x)).digest("hex").slice(0, 10);
  const list = (rows, f) => rows.length + ", " + print(rows.map(f)), at = o => [o.id, o.x, o.y];
  return {
    ...Object.fromEntries(stations().map(st => ["station " + st.id, [st.name, st.faction, st._regionId, Math.round(st.pos.x), Math.round(st.pos.y),
      "store " + list(st.stock, i => [i.base, i.tier, i.name, i.ilvl, i.value]), "bars " + print(st.barStock)].join(" | ")])),
    planets: list(s.planets, p => [p.name, p.type, p.x, p.y, p.r, p.stationIdx, p.faction, p.moons.map(m => [m.name, m.x, m.y, m.landKey])]),
    fields: list(s.fields, f => [...at(f), f.kind, f.oreType, f.cap, f.junkStock, f.regionId]),
    rocks: list(s.rocks, r => [...at(r), r.type, r.zone]), junk: list(s.junk, j => [j.key, j.x, j.y, j.zone]),
    regions: list(s.regions, r => [r.id, r.cx, r.cy, r.faction, r.politicalId, r.event && r.event.id]),
    outposts: list(s.outposts, o => [...at(o), o.regionId, o.faction, o.owner, o.dangerLevel]),
    sites: list(s.sites, t => [...at(t), t.type, t.regionId]), obstacles: list(s.obstacles, o => [...at(o), o.r]),
    "enemy bases": list(s.enemyBases, b => [...at(b), b.faction]),
  };
}

// Docking saves by itself: dock at a station and at a held outpost, reload without SAVE, and the run is as docked.
// (Headless saveGame refuses, so a stand-in writes; the gates of the real one are held by the selfTest.)
function docking() {
  const bad = [], box = new Map(), real = G.saveGame;
  G._storeOverride = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  G.saveGame = () => { const at = G.saveBerth(); if (!at) return false; G.state.savePoint = at; return G.writeSlot(1, G.serializeGame()); };
  G.init(); G.state.titleOpen = false;
  const outpost = G.state.outposts.find(o => o.owner !== "player");
  G.captureOutpost(outpost);
  const dock = (what, open) => {
    box.clear(); G.state.docked = false; G.state.credits = 6500; G.state.ore = { iron: { count: 7 } }; open();
    const s = G.state, as = [s.credits, JSON.stringify(s.ore), s.ships.length, s.outposts.filter(o => o.owner === "player").length];
    const data = G.readSlot(1);
    if (!data) return bad.push(what + ": nothing saved");
    G.init(); G.applySaveData(data);
    const now = [G.state.credits, JSON.stringify(G.state.ore), G.state.ships.length, G.state.outposts.filter(o => o.owner === "player").length];
    if (JSON.stringify(now) !== JSON.stringify(as)) bad.push(what + ": docked with " + as + ", loaded " + now);
    G.state.titleOpen = false;
  };
  dock("station", () => G.openDock(G.state.homeStationId));
  dock("outpost", () => G.openOutpostDock(outpost.id));
  G.saveGame = real; delete G._storeOverride;
  return bad;
}

// A jump saves once, on arrival: loaded again, the ship is over the new world, the gates are fixed, nothing else has changed. Old saves have no gate fixed.
function gates() {
  const bad = [], box = new Map(), real = G.saveGame; let writes = 0;
  G._storeOverride = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) };
  G.saveGame = () => { const at = G.saveBerth(); if (!at) return false; writes++; G.state.savePoint = at; return G.writeSlot(1, G.serializeGame()); };
  G.init(); G.state.titleOpen = false; if (JSON.stringify(G.state.gates) !== "{}") bad.push("a new game starts with gates " + JSON.stringify(G.state.gates));
  const bodies = Object.fromEntries(G.state.planets.flatMap(p => [[p.name.toLowerCase(), p], ...p.moons.map(m => [m.landKey, m])]));
  OW.land(G.state, "mira");
  for (const to of ["selene", "dusk", "sorn", "cinder", "vesper", "mira"]) {
    const s = G.state; s.gates[to] = 1; s.credits = 4321; writes = 0; box.clear();
    Object.assign(OW._world(), { jumping: to, fade: 0, fadeDir: 1 }); for (let i = 0; i < 60 && OW._world().key !== to; i++) OW.tick(1 / 20, s);
    if (OW._world().key !== to || !s.onPlanet || writes !== 1) { bad.push("jump to " + to + ": on " + OW._world().key + ", saved " + writes + " times"); continue; }
    const held = JSON.stringify(s.gates), data = G.readSlot(1); G.init(); G.applySaveData(data); G.state.titleOpen = false;
    const n = G.state, b = bodies[to], d = Math.hypot(n.x - b.x, n.y - b.y);
    if (d > b.r * 2.2) bad.push("jump to " + to + ": loaded, the ship is " + Math.round(d) + " units from it"); if (JSON.stringify(n.gates) !== held || n.credits !== 4321) bad.push("jump to " + to + ": loaded with gates " + JSON.stringify(n.gates) + ", " + n.credits + " gold");
    OW.land(n, to);
  }
  const old = G.serializeGame(); delete old.gates; G.applySaveData(JSON.parse(JSON.stringify(old))); if (JSON.stringify(G.state.gates) !== "{}") bad.push("a save without gates loads with " + JSON.stringify(G.state.gates));
  G.state.onPlanet = false; G.saveGame = real; delete G._storeOverride;
  return bad;
}

let failed = 0;
{
  const bad = gates();
  console.log((bad.length ? "FAIL   " : "GREEN  ") + "jump gates");
  for (const b of bad) console.log("       " + b);
  failed += bad.length;
}
{
  const bad = docking();
  console.log((bad.length ? "FAIL   " : "GREEN  ") + "docking saves");
  for (const b of bad) console.log("       " + b);
  failed += bad.length;
}
{
  const now = world(), bad = [...new Set([...Object.keys(WORLD), ...Object.keys(now)])].filter(k => WORLD[k] !== now[k]);
  console.log((bad.length ? "FAIL   " : "GREEN  ") + "world of a new game");
  for (const k of bad) console.log("       " + k + ": was " + WORLD[k] + ", is " + now[k]);
  failed += bad.length;
}
for (const file of fs.readdirSync(path.join(__dirname, "saves")).filter(f => f.endsWith(".json")).sort()) {
  let bad;
  try { bad = checkSave(file); } catch (e) { bad = [file + ": " + e.stack.split("\n").slice(0, 3).join(" ")]; }
  console.log((bad.length ? "FAIL   " : "GREEN  ") + "old save " + file);
  for (const b of bad) console.log("       " + b);
  failed += bad.length;
}
process.exit(failed ? 1 : 0);
