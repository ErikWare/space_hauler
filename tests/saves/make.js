// Makes the old-save fixtures by PLAYING an old build:  node tests/saves/make.js <commit>
// The build comes out of git history; every change to the run goes through that build's own game
// functions. The only liberties: the ship is moved by setting x/y, and it cannot be shot down.
// Random and the clock are fixed, so a rerun writes the same file. No fixture is ever edited by hand,
// and none is remade with a newer build: that would test today's code against itself.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const git = (...a) => execFileSync("git", a, { cwd: __dirname, encoding: "utf8", maxBuffer: 1 << 28 });
const commit = process.argv[2];
const date = git("log", "-1", "--format=%cI", commit).trim();

let seed = 1234567;
Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
Date.now = () => Date.parse(date);
globalThis.__HARNESS_HEADLESS__ = true;
let src = git("show", commit + ":game.html").match(/<script>([\s\S]*?)<\/script>/)[1];
// a window into the two planet closures, so their own functions can be called; nothing else is touched
for (const mark of ["\n  return {\n\n    // Read-only accessor", "\n  return {\n\n    // Locked clay diorama engine", "\n  return {\n    T, G, SEEDS, GOODS"])
  src = src.replace(mark, m => m.replace("return {", "return { _in: c => eval(c),"));
(0, eval)(src + "\n;globalThis.__api = { ForgeWorld, PLANET: typeof PLANET === 'undefined' ? null : PLANET, OW: typeof OVERWORLD === 'undefined' ? null : OVERWORLD };");
const G = globalThis.GAME, api = globalThis.__api;
G.init();
const s = G.state, log = [], did = (what, ok = true) => { log.push(what); if (!ok) throw new Error("the old build refused: " + what); };
const stations = api.ForgeWorld.getStations();

const tick = n => { for (let i = 0; i < n; i++) { s.invuln = 9; s.fuel = s.fuelMax; if (commit === "ed8c94d") for (const l of ["shield", "armor", "hull"]) s.hp[l] = s.hp[l + "Max"]; G.update(1 / 20); } };
const go = (x, y, n = 3) => { if (s.docked) G.closeDock(); s.x = x; s.y = y; s.vx = s.vy = 0; tick(n); };
const dock = id => { const st = stations.find(q => q.id === id); go(st.pos.x, st.pos.y + 40, 0); G.openDock(id); };   // no tick: in July a tow could turn into another rock on the way

const P = {
  begin(faction) { G._beginRun(faction, 1); did("_beginRun " + faction); },
  visit(ids) { for (const id of ids) { const st = stations.find(q => q.id === id); go(st.pos.x, st.pos.y + 60, 5); did("fly to station " + id, st.discovered); } },
  // tow rocks of one ore type home, field after field
  mine(type, want) {
    const home = s.homeStationId; let got = 0;
    const near = s.fields.map(f => [f, Math.hypot(f.x - stations[home].pos.x, f.y - stations[home].pos.y)]).sort((a, b) => a[1] - b[1]);
    for (const [f, d] of near) {
      if (got >= want) break;
      if (d < 1500) continue;
      go(f.x, f.y);
      while (got < want) {
        const i = s.rocks.findIndex((r, k) => r.active && r.fieldId === f.id && r.type === type && !G.isTowed("rocks", k));
        if (i < 0) break;
        for (let k = 0; k < s.rocks.length && s.tows.length < s.towsCap; k++)
          if (s.rocks[k].active && s.rocks[k].fieldId === f.id && s.rocks[k].type === type && !G.isTowed("rocks", k)) G.grabTow("rocks", k);
        if (!s.tows.length) break;
        got += s.tows.length;
        dock(home); G.depositTows();
        go(f.x, f.y);
      }
    }
    did("grabTow + depositTows: " + got + " " + type, got >= want);
  },
  salvage(want) {   // tow wrecks home until `want` modules are in the bag
    const home = s.homeStationId, near = s.fields.slice().sort((a, b) => Math.hypot(a.x - stations[home].pos.x, a.y - stations[home].pos.y) - Math.hypot(b.x - stations[home].pos.x, b.y - stations[home].pos.y));
    for (const f of near) {
      if (s.inventory.length >= want) break;
      go(f.x, f.y);
      s.junk.forEach((j, k) => { if (j.active && s.tows.length < s.towsCap && !G.isTowed("junk", k)) G.grabTow("junk", k); });
      if (s.tows.length) { dock(home); G.depositTows(); }
    }
    did("grabTow + depositTows: salvage, " + s.inventory.length + " modules", s.inventory.length >= want);
  },
  refine() { dock(s.homeStationId); did("refineAllOre", G.refineAllOre() > 0); },
  sell(type) { dock(s.homeStationId); did("sellOre " + type, !!s.ore[type]); G.sellOre(type); },
  capture(ids) { for (const id of ids) { G.captureOutpost(G.outpostById(id)); did("captureOutpost " + id, G.outpostById(id).owner === "player"); } },
  hit(id) {   // shoot up a hostile platform and leave it damaged
    const o = G.outpostById(id), gun = globalThis.ForgeEquipment.getEquipped().slots.find(i => i && i.weapon); go(o.x + 300, o.y, 1);
    for (let k = 0; k < 60 && o.shield > 100; k++) { G.fireAtOutpost(o, gun); tick(2); }
    did("fireAtOutpost " + id + ", shield " + Math.round(o.shield), o.shield < o.shieldMax && o.owner !== "player");
  },
  fortify(id, n) { const o = G.outpostById(id); for (let k = 0; k < n; k++) did("fortifyEquipModule " + id, G.fortifyEquipModule(o, 0)); },
  drones(tier, n) { for (let k = 0; k < n; k++) did("buildDrone " + tier, G.buildDrone(tier).ok); },
  station(id) { did("assignDroneToOutpost " + id, G.assignDroneToOutpost(G.outpostById(id), 0).ok); },
  ship(key) { dock(s.homeStationId); did("buyShip " + key, G.buyShip(key).ok); },
  skill(key) { did("allocSkill " + key, G.allocSkill(key) !== false && s.skills[key] > 0); },
  contract(n) {   // take open jobs at the board and fly them until n are turned in and one is left running
    let done = 0;
    for (const st of stations) {
      if (!st.discovered) continue;
      dock(st.id);
      for (let guard = 0; guard < 6; guard++) {
        const q = (s.stationQuests[st.id] || []).find(o => (done >= n ? G.questProvider(o) === "open" : o.kind === "chain") && G.canAcceptQuestProvider(o, s).ok);
        if (!q || !G.acceptQuest(q)) break;
        if (done >= n) { did("acceptQuest " + (q.action || q.kind) + " (left running)"); return; }
        for (let k = 0; k < 400 && !G.questObjectiveDone(q); k++) { const p = G._questObjectivePoint(q); go(p.x, p.y, 5); }
        dock(st.id);
        did("acceptQuest + turnInQuest " + (q.action || q.kind), G.turnInQuest(q)); done++;
      }
    }
    did("quests: " + done, false);
  },
  // the planet surface of July: seeds from the market, three beds, a night, one harvest loaded aboard
  oldFarm() {
    const L = api.PLANET; if (s.docked) G.closeDock();
    L.land(s, "Mira"); globalThis.__s = s;
    const r = L._in(`(() => { const s = globalThis.__s, prog = getProgress(s, 'mira'), at = [];
      const world = _worldCache = { seed: prog.worldSeed, ...genWorld(prog.worldSeed, planetDef('mira')) };   // as in a browser; one build stubs it headless
      for (let y = 0; y < MAP_H && at.length < 3; y++) for (let x = 0; x < MAP_W && at.length < 3; x++) if (tileFree(prog, world, x, y)) at.push([x, y]);
      marketTransact(s, prog, 'mira', { tab: 'seeds', key: 'carrot', price: 5 });
      marketTransact(s, prog, 'mira', { tab: 'seeds', key: 'grain', price: 4 });
      for (const [x, y] of at) for (const act of ['till', 'plant', 'water']) { prog.selSeed = 'carrot'; doToolAction(prog, world, act, x, y, s); }
      advanceSleep(prog, s);
      prog.fadeAlpha = 0; prog.fadeDir = 0; prog.px = at[0][0]; prog.py = at[0][1]; input.dock = true; PLANET.tick(1 / 60, s);
      const got = prog.inv.carrot | 0; shelterTransact(s, prog, 'mira', { kind: 'crop', key: 'carrot' });
      genQuestOffers(s, 'mira'); hallTransact(s, prog, 'mira', { kind: 'offer', q: s.questState.offers.mira[0] });
      return { got, crops: Object.keys(prog.crops).length, hold: s.planetCargo.carrot, jobs: s.questState.active.length }; })()`);
    did("PLANET: marketTransact, doToolAction till/plant/water x3, advanceSleep, harvest, shelterTransact, hallTransact " + JSON.stringify(r), r.got > 0 && r.crops === 2 && r.hold > 0 && r.jobs === 1);
    s.onPlanet = false;
  },
  // A large farm on turned land: every field plot cleared and bought, every bed dug, four of five sown, a sprinkler in every block of nine.
  bigFarm(world) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s; O._in("Object.assign(RoomRig, { available: () => true }); Object.assign(LandRig, { prepareStep: () => 0, ready: () => null, forget() {} })"); O.land(s, world); const w = globalThis.__w = O._world(), sv = w.sv, act = a => O._doAction(w, s, a), run = c => O._in("(() => { const w = globalThis.__w, s = globalThis.__s; " + c + " })()"), MW = O.size()[0], T = O.T; s.credits += 90000; s.tools = { hoe: 3, can: 3, axe: 3, pick: 3 }; for (const k of w.def.crops) s.seedBag[k] = 200;
    const plots = w.plots.filter(p => p.kind !== 'homestead'); for (const pl of plots) { globalThis.__p = pl; for (let n = 0; n < 200; n++) { const e = run("return plotBlockers(w, globalThis.__p)[0]"); if (!e) break; if (e.kind !== 'node') { sv.flags[e.id] = 1; O._in("removeEntity(globalThis.__w, globalThis.__w.byId['" + e.id + "'])"); continue; } act({ type: 'node', ent: e, x: e.x, y: e.y }); } run("openPlotDialog(w, s, globalThis.__p.id); const c = w.dlg.choices[0]; w.dlg = null; if (c[1]) c[1]();"); }
    did(world + ": field plots cleared and bought: " + plots.map(p => p.id), plots.every(p => sv.plots[p.id]));
    const beds = []; w.farmable.forEach((v, i) => { if (v && !w.solid[i]) beds.push({ i, x: (i % MW + 0.5) * T, y: (Math.floor(i / MW) + 0.5) * T }); }); beds.forEach((b, k) => { act({ type: 'till', ...b }); });
    sv.inv.sprinkler = 99; let n = 0; for (const b of beds) { const x = b.i % MW, y = Math.floor(b.i / MW); if (x % 3 === 1 && y % 3 === 1 && sv.tilled.includes(b.i) && !sv.crops[b.i]) { sv.sprinklers[b.i] = 1; sv.inv.sprinkler--; n++; } } run("rebuildSolid(w)");
    beds.forEach((b, k) => { if (k % 5 && !sv.sprinklers[b.i]) { w.seedSel = k % 3; act({ type: 'plant', ...b }); } }); for (let d = 0; d < 2; d++) O._newDay(w, true);
    did(world + ": " + sv.tilled.length + " beds dug, " + Object.keys(sv.crops).length + " sown, " + n + " sprinklers set", sv.tilled.length > 80); s.onPlanet = false; w.launching = false;
  },
  // An orchard at home: the three saplings of the world bought and set, the two quick ones picked, the steady one moved, the rare one still growing.
  orchard(world) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s; O.land(s, world); const w = globalThis.__w = O._world(), sv = w.sv, run = c => O._in("(() => { const w = globalThis.__w, s = globalThis.__s; " + c + " })()"), W = O.size()[0], [fx, fy] = w.farm; s.credits += 9000; s.tools.can = 3;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) O._doAction(w, s, { type: 'till', i: (fy + y) * W + fx + x, x: (fx + x + 0.5) * O.T, y: (fy + y + 0.5) * O.T }); sv.crops = {};
    run("openShop(w, s, 'buy'); for (const r of w.dlg.rows.filter(r => r.pic)) { w.hush = 0; shopTap(w, s, r, 'buy'); } w.dlg = null;"); const ids = Object.keys(s.seedBag).filter(k => /_/.test(k) && s.seedBag[k] > 0), at = [0, 2, 4].map(x => (fy + 2) * W + fx + x); ids.forEach((k, n) => run("putTree(w, '" + k + "', " + at[n] + ")"));
    for (let d = 0; d < 9; d++) { sv.can = 20; for (const i of at) O._doAction(w, s, { type: 'water', i }); O._newDay(w, true); w.dlg = null; for (const i of at) { const e = w.byId['tree_' + i], a = O._actionFor(w, s, e.x + 9, e.y + 9); if (a && a.type === 'fruit') O._doAction(w, s, a); } } run("putTree(w, '" + ids[1] + "', " + (fy * W * 1 + 4 * W + fx + 1) + ", " + at[1] + ")");
    did(world + ": trees " + Object.values(sv.trees).map(t => t.id + " " + t.prog) + "; picked " + Object.keys(s.picked), ids.length === 3 && Object.keys(sv.trees).length === 3); s.onPlanet = false; w.launching = false;
  },
  // the walkable planets: till, plant, water, chop, harvest, buy a plot, town job, all by doAction
  farm(world, days, extra) {
    const O = api.OW; if (s.docked) G.closeDock();
    O.land(s, world); const w = O._world(), sv = w.sv, act = a => O._doAction(w, s, a); globalThis.__w = w; globalThis.__s = s;
    const [fx, fy] = w.farm, MW = O.size()[0], T = O.T, tile = (x, y) => ({ i: y * MW + x, x: (x + 0.5) * T, y: (y + 0.5) * T });
    const beds = [0, 1, 2, 3, 4, 5].map(k => tile(fx + 1 + k, fy + 1)), standing = () => beds.filter(b => sv.crops[b.i]);
    const plant = () => { for (const b of beds.slice(0, 5)) if (!sv.crops[b.i]) { w.seedSel = b === beds[4] ? 1 : 0; act({ type: "plant", ...b }); } };
    for (let k = 0; k < 6; k++) O._in("openShop(globalThis.__w, globalThis.__s); shopTap(globalThis.__w, globalThis.__s, globalThis.__w.dlg.rows[0]); globalThis.__w.dlg = null");
    for (const b of beds) act({ type: "till", ...b });
    plant();
    did(world + ": shopTap seed x6, doAction till x6, plant x5", standing().length === 5);
    const strike = (kind, n) => { let c = 0; for (const e of w.E.slice()) { if (c >= n) break; if (e.kind !== "node" || e.node !== kind || sv.gone[e.id]) continue; for (let k = 0; k < 20 && !sv.gone[e.id]; k++) act({ type: "node", ent: e, x: e.x, y: e.y }); c++; } return c; };
    did(world + ": doAction node: trees, rocks, berries", strike("tree", extra) + strike("rock", extra) + strike("berry", 3) > 3);
    const water = () => { act({ type: "refill", x: 0, y: 0 }); for (const b of standing()) act({ type: "water", ...b }); };
    for (let d = 0; d < days; d++) { water(); O._newDay(w, true); }
    water();
    let ripe = 0; for (const b of standing()) if (sv.crops[b.i].prog >= O.SEEDS[sv.crops[b.i].sp].days) { act({ type: "harvest", ...b }); ripe++; }
    plant();
    did(world + ": doAction water + newDay x" + days + ", harvest x" + ripe + ", plant again", standing().length > 0);
    s.onPlanet = false;
  },
  townJobs(world, n) {   // hand in the first jobs of the town, with goods the player really holds
    const O = api.OW; O.land(s, world); const w = O._world(), sv = w.sv; globalThis.__w = w; globalThis.__s = s;
    let done = 0;
    for (let k = 0; k < 60 && done < n; k++) for (const npc of w.npcs) {
      O._in("openTalk(globalThis.__w, globalThis.__s, globalThis.__w.npcs[" + w.npcs.indexOf(npc) + "])");
      for (let g = 0; g < 12 && w.dlg; g++) { const c = w.dlg.choices && w.dlg.choices[0]; w.dlg.choices ? (w.dlg = null, c && c[1] && c[1]()) : O._in("advanceDialog(globalThis.__w, globalThis.__s)"); }
      done = Object.values(sv.quests).filter(q => q === 2).length;
      if (done >= n) break;
    }
    did(world + ": openTalk, town jobs done " + done, done >= n);
    s.onPlanet = false;
  },
  // down with half the ship gone, the dock hand's line, a word with everybody; then a ship lost, and down again
  noticed(world) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s;
    const land = () => { O.land(s, world); for (let k = 0; k < 200; k++) O.tick(0.05, s); globalThis.__w = O._world(); }, talk = () => globalThis.__w.npcs.forEach((n, i) => { O._in("openTalk(globalThis.__w, globalThis.__s, globalThis.__w.npcs[" + i + "])"); globalThis.__w.dlg = null; }), up = () => { const w = O._world(); w.launching = true; w.fadeDir = 1; for (let k = 0; k < 40 && s.onPlanet; k++) O.tick(0.05, s); };
    s.hp.hull = s.hp.hullMax * 0.4; s.hp.armor = 0; land(); talk(); up(); G.onShipDestroyed(); land(); up(); const { told, news } = s.overworld[world];
    did(world + ": landed badly hurt and after a lost ship; talked about with " + Object.keys(told).length + ", news " + news.map(q => q.k).join(), Object.keys(told).length > 3 && s.shipsLost === 1);
  },
  // twelve days of a word with everybody, the first answer to whatever they ask
  befriended(world) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s; O.land(s, world); const w = globalThis.__w = O._world(), run = c => O._in(c);
    for (let d = 0; d < 12; d++) { w.npcs.forEach((n, i) => { for (let k = 0; k < 3; k++) { run("openTalk(globalThis.__w, globalThis.__s, globalThis.__w.npcs[" + i + "])"); for (let g = 0; g < 12 && w.dlg; g++) { const c = w.dlg.choices && w.dlg.choices[0]; if (w.dlg.choices) { w.dlg = null; if (c[1]) c[1](); } else run("advanceDialog(globalThis.__w, globalThis.__s)"); } w.dlg = null; } }); run("newDay(globalThis.__w, true)"); w.dlg = null; }
    w.launching = true; w.fadeDir = 1; for (let k = 0; k < 40 && s.onPlanet; k++) O.tick(0.05, s); const { bond } = s.overworld[world];
    did(world + ": twelve days of talk, " + Object.keys(bond).length + " friends, " + Object.values(bond).filter(b => b.ans != null).length + " answers", Object.values(bond).filter(b => b.ans != null).length > 3);
  },
  // the house on a world furnished: two things that came with it put by, three bought, a floor and a front door, all at the chest
  furnished(world) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s; O._in("Object.assign(RoomRig, { available: () => true }); Object.assign(LandRig, { prepareStep: () => 0, ready: () => null, forget() {} })"); O.land(s, world); globalThis.__w = O._world(); globalThis.__w.sv.inv.plank = 30; s.credits += 5000;
    O._in(`(() => { const s = globalThis.__s, top = globalThis.__w, size = [MW, MH]; w = buildInterior(top, top.byId.farmhouse); const tap = (mode, f = () => true) => { w.hush = 0; shopTap(w, s, w.dlg.rows.find(r => r.acts.some(a => a[0] === mode) && f(r)), mode); };
      for (const tab of ['small', 'wall']) { openHome(w, s, tab); tap('h_take'); } for (const [tab, id] of [['small', 'cat'], ['large', 'armchair'], ['wall', 'clock']]) { openHome(w, s, tab); tap('h_place', r => r.id === id && r.cost); } for (const part of ['floor', 'door']) { openHome(w, s, 'dyes', null, part); tap('h_lay'); } w = top; [MW, MH] = size; w.dlg = null; })()`);
    const w = O._world(); w.launching = true; w.fadeDir = 1; for (let k = 0; k < 40 && s.onPlanet; k++) O.tick(0.05, s); const { at, box } = s.overworld[world].home;
    did(world + ": the house furnished, " + Object.entries(at).map(([k, q]) => k + "=" + q[0]).join() + "; put by " + box.map(q => q[0]), Object.values(at).filter(q => q[1]).length === 5);
  },
  // the house on a world built up to a level with goods from the shed, and a thing the world sells on every place of it that takes one
  housed(world, level) {
    const O = api.OW; if (s.docked) G.closeDock(); globalThis.__s = s; O._in("Object.assign(RoomRig, { available: () => true }); Object.assign(LandRig, { prepareStep: () => 0, ready: () => null, forget() {} })"); O.land(s, world); globalThis.__w = O._world(); Object.assign(globalThis.__w.sv.inv, { plank: 400, brick: 60, wood: 200, stone: 200 }); s.credits += 60000;
    const n = O._in(`(() => { const s = globalThis.__s, top = globalThis.__w, size = [MW, MH]; const tap = (mode, f = () => true) => { w.hush = 0; const r = w.dlg.rows.find(r => r.acts.some(a => a[0] === mode) && f(r)); if (r) shopTap(w, s, r, mode); return !!r; };
      while (top.sv.house < ${level}) { openHouse(w, s); tap('build'); w.fade = w.fadeDir = 0; w.afterFade = null; } w = buildInterior(top, top.byId.farmhouse); const P = placesOf(w), T = FURNISHING.THINGS; let k = 0;
      for (const id in P.places) for (const kind of [P.places[id].kind, 'small']) { if (((top.sv.home || {}).at || {})[id]) continue; const l = FURNISHING.SOLD['${world}'].filter(t => T[t].kind === kind && InsideRig.fits(P, homeOf(w, P).at, id, t)); if (l.length && (kind === 'wall') === (P.places[id].kind === 'wall')) { openHome(w, s, kind, id); const t = l[k++ % l.length]; tap('h_place', r => r.id === t && r.cost); } }
      w = top; [MW, MH] = size; w.dlg = null; return Object.keys(P.places).length; })()`);
    const w = O._world(); w.launching = true; w.fadeDir = 1; for (let k = 0; k < 40 && s.onPlanet; k++) O.tick(0.05, s); const { house, home } = s.overworld[world];
    did(world + ": house level " + house + ", " + Object.keys(home.at).length + " of " + n + " places taken: " + Object.entries(home.at).map(([k, q]) => k + "=" + q[0]).join(), house === level && Object.keys(home.at).length >= n - 1);
  },
  // heavy body sites by id: found; guards shot down; the cache scanned, its crate left there; the crate towed home and the site back with its
  // first wave; an armed one with one part broken and one hurt; an armed one won; an armed one won, scanned and its crate banked, and back with its first wave
  sites({ found, cleared, scanned, towed, hurt, won, again = [] }) {
    const FC = globalThis.ForgeCombat, at = id => { const t = G.siteById(id); go(t.x, t.y + t.r + 200, 4); did("find " + id, t.discovered); return t; };
    const shoot = t => { for (let k = 0; k < 40 && (t._ships.some(a => a.hp.hull > 0) || !G.siteRegionEmpty(t)); k++) { for (const a of s.aliens) FC.applyDamage(a, 1e6, 1e6, 1e6); tick(2); } };
    const scan = t => { shoot(t); did("trySiteScan " + t.id, G.trySiteScan()); for (let k = 0; k < 40 && !t.lootScanned; k++) { shoot(t); tick(5); } did("scanned " + t.id, t.lootScanned); };
    const none = { found: [], cleared: [], scanned: [], towed: [], hurt: [], won: [] }; if (again.length) { this.sites({ ...none, won: again }); this.sites({ ...none, towed: again }); }   // first: the others would come back in that time
    for (const id of found) at(id);
    for (const id of scanned) scan(at(id));
    for (const id of towed) { const t = at(id); scan(t); G.grabTow("junk", s.junk.findIndex(j => j.active && j.siteChest && j.siteId === id)); dock(s.homeStationId); G.depositTows(); did("crate of " + id + " banked", t.chestClaimed); if (s.docked) G.closeDock(); go(t.x + 9000, t.y, 1); tick(20 * 200); did(id + " wave " + t.clearWave, t.clearWave === 1); }
    for (const id of cleared) { const t = at(id); shoot(t); did("guards of " + id + " shot down", t._ships.every(a => a.hp.hull <= 0)); }
    for (const id of hurt) { const t = at(id), [a, b] = t.fight.parts.filter(q => !q.guarded); t.fight.hurt(a.id, 1e6); t.fight.hurt(b.id, b.armourMax + 50); tick(1); did(id + ": " + a.id + " broken, " + b.id + " hurt", a.dead && !b.dead); }
    for (const id of won) { const t = at(id); shoot(t); for (let k = 0; k < 3; k++) for (const q of t.fight.parts) t.fight.hurt(q.id, 1e6); tick(200); did(id + " won", !G.siteStands(t)); }
  },
  // the guards of outposts, n of each shot down while the player is 3000 off, and left like that
  guards(want) { for (const [id, n] of Object.entries(want)) { const o = G.outpostById(id); go(o.x + 3000, o.y, 5); o._ships.slice(0, n).forEach(a => { a.hp.hull = 0; }); tick(3); did(n + " guards of " + id + " shot down", o.guardRecs.filter(r => !r.alive).length === n); go(o.x + 9000, o.y, 2); } },
  // a bounty from the board of a station: one guard shot down, the target hurt and moved, and left like that
  bounty(id) {
    let c = null; for (let k = 0; k < 400 && !c; k++) { if (s.docked) G.closeDock(); dock(id); c = s.stationContracts[id].find(c => c.type === "bounty" && c.difficulty === 3); }
    const n = s.aliens.length; did("acceptContract " + (c || {}).title, !!c && G.acceptContract(c)); const [lead, guard] = s.aliens.slice(n);
    go(guard.x + 900, guard.y, 1); guard.hp.hull = 0; tick(1); lead.hp.shield = 0; lead.hp.armor *= 0.5; did("a guard shot down, the target hurt", lead.hp.hull > 0 && c.status === "active");
  },
  // what saveGame does, minus the browser store it needs: berth, then snapshot
  save(at) {
    if (typeof at === "string") { const o = G.outpostById(at); go(o.x, o.y + 40, 2); G.openOutpostDock(o.id); } else dock(at);
    if (G.saveBerth) { s.savePoint = G.saveBerth(); did("saveBerth " + s.savePoint.kind, !!s.savePoint); }
    did("serializeGame");
    const data = JSON.parse(JSON.stringify(G.serializeGame()));
    const file = path.join(__dirname, date.slice(0, 10) + "-" + commit + ".json");
    fs.writeFileSync(file, JSON.stringify({ madeBy: { commit, date, steps: log }, save: data }) + "\n");
    console.log(path.basename(file), fs.statSync(file).size, "bytes", log.length, "steps");
  },
};

const RECIPES = {
  // 2026-07-16, first build: 8 stations, 253 outposts, no quests yet
  "48c36fa": () => {
    P.visit([1, 2, 3]); P.mine("platinum", 100); P.mine("copper", 26); P.mine("silver", 14); P.mine("gold", 8);
    P.sell("platinum"); P.refine(); P.salvage(6); P.ship("atlas");
    P.capture(["op2", "op29", "op250", "op253"]); P.hit("op30"); P.skill("shield_cap"); P.drones(0, 3); P.drones(1, 1);
    P.fortify("op2", 1); P.fortify("op250", 2); P.station("op2"); P.station("op250");
    P.oldFarm(); P.mine("copper", 5); P.save(0);
  },
  // 2026-07-28, app launch: 10 stations, fields run dry for good, save points
  "9126dae": () => {
    P.begin("vex"); P.visit([0, 1, 2, 3, 4]); P.mine("platinum", 20); P.mine("copper", 26); P.mine("silver", 14); P.mine("gold", 8);
    P.sell("platinum"); P.refine(); P.salvage(7); P.capture(["op5", "op40", "op255"]); P.hit("op30"); P.skill("tractor_range");
    P.drones(0, 3); P.drones(1, 1); P.fortify("op5", 1); P.fortify("op255", 2); P.station("op5"); P.station("op255");
    P.contract(1); P.oldFarm(); P.save("op255");
  },
  // 2026-09-01, today's world layout for the first time; an early run
  "69c2d92": () => { P.begin("krag"); P.mine("copper", 6); P.salvage(1); P.visit([8]); P.save(0); },
  // 2026-09-09, first walkable planets
  "d9f9b92": () => {
    P.begin("krag"); P.visit([4, 8]); P.mine("copper", 9); P.refine(); P.drones(0, 1); P.salvage(5);
    P.capture(["op19"]); P.fortify("op19", 1); P.farm("mira", 3, 3); P.farm("dusk", 1, 3); P.save(8);
  },
  // 2026-12-29 19:55, the last build before the 1.1.0 work
  "65d78e1": () => {
    P.begin("nox"); P.visit([6, 7, 9, 0, 1]); P.mine("platinum", 100); P.mine("copper", 26); P.mine("silver", 14); P.mine("gold", 10);
    P.sell("platinum"); P.refine(); P.salvage(8); P.ship("atlas"); P.capture(["op1", "op12", "op20", "op247"]);
    P.hit("op30"); P.skill("armor_hp"); P.skill("shield_cap"); P.drones(0, 4); P.drones(1, 1); P.fortify("op12", 2); P.fortify("op247", 1);
    P.station("op12"); P.station("op247"); P.contract(1);
    P.farm("mira", 3, 12); P.townJobs("mira", 1); P.farm("sorn", 2, 4); P.save("op1");
  },
  // 2026-12-30, the last build with 50 armed sites and flat pictures for the rest
  "69ae39e": () => { P.begin("krag"); P.visit([4]); P.sites({ found: ["site267"], cleared: ["site247"], scanned: ["site252"], towed: ["site203"], hurt: ["site282", "site292"], won: ["site255"] }); P.save(0); },
  // 2026-12-30, the last build in which only the first armed sites of danger 7 and up are fortresses; the rest there has two turrets
  "ed8c94d": () => { P.begin("vex"); P.visit([1]); P.sites({ found: ["site22", "site263"], cleared: ["site253"], scanned: ["site61"], towed: ["site285"], hurt: ["site44", "site32", "site249"], won: ["site289", "site43"], again: ["site262"] }); P.save(0); },
  // 2026-12-30, the last build without sectors: all outposts of two of today's sectors held (op53 and op120 with their outer places), one but for
  // its main base (op56), one but for an outer place (op85, a citadel), a single one (op36); guards missing at a main base and at an outer place
  "d294b7d": () => {
    P.begin("krag"); P.visit([4, 8]); P.capture(["op152", "op193", "op244", "op53", "op120", "op81", "op57", "op202", "op104", "op211", "op199", "op77", "op157", "op85", "op88", "op172", "op212", "op36"]);
    P.guards({ op215: 2, op64: 4, op56: 1 }); P.hit("op30"); P.sites({ found: ["site267", "site4"], cleared: ["site247", "site8", "site1"], scanned: [], towed: [], hurt: [], won: [] }); P.save("op53");
  },
  // 2026-12-30, the first build that saves a running combat contract
  "b55c803": () => { P.begin("krag"); P.visit([4, 8]); P.capture(["op19"]); P.bounty(4); P.save(8); },
  // 2026-12-31, the first build in which the people of a world know what they have seen of the player (sv.last, sv.news, sv.told, shipsLost)
  "fa6357f": () => { P.begin("krag"); P.visit([4, 8]); P.capture(["op19"]); P.farm("mira", 3, 3); P.townJobs("mira", 1); P.noticed("mira"); P.farm("dusk", 1, 3); P.save(8); },
  // 2026-12-31, the first build in which friends give something at every heart and remember what the player told them (sv.bond, sv.swapped)
  "dd811d7": () => { P.begin("krag"); P.visit([4, 8]); P.farm("mira", 3, 3); P.townJobs("mira", 1); P.noticed("mira"); P.befriended("mira"); P.farm("cinder", 1, 3); P.save(8); },
  // 2026-12-31, the first build in which the house can be furnished (sv.home)
  "70b0081": () => { P.begin("krag"); P.visit([4, 8]); P.farm("mira", 3, 3); P.furnished("mira"); P.farm("cinder", 1, 3); P.save(8); },
  // 2026-12-31, the last build in which the house outside grew on Mira only: full houses of levels 2 and 3 on the other worlds
  "1102ce8": () => { P.begin("krag"); P.visit([4, 8]); P.housed("sorn", 3); P.housed("selene", 3); P.housed("cinder", 3); P.housed("vesper", 3); P.housed("dusk", 2); P.save(8); },
  // 2026-12-31, the last build with fenced fields: every field bought, dug and sown, on all six worlds
  "3746672": () => { P.begin("krag"); P.visit([4, 8]); for (const world of ["mira", "cinder", "sorn", "dusk", "vesper", "selene"]) P.bigFarm(world); P.save(8); },
  // 2026-12-31, the first build with fruit trees (sv.trees, picked): three on each world
  "55d41df": () => { P.begin("krag"); P.visit([4, 8]); for (const world of ["mira", "cinder", "sorn", "dusk", "vesper", "selene"]) P.orchard(world); P.save(8); },
};
RECIPES[commit]();
