/*=== HARNESS:POLITICAL_REGIONS ==============================================*/
// Faction politics — NAMED territories grown as organic blobs around the
// 10 stations (Voronoi + claim radius), not sun-to-rim pie wedges.
// Each REGIONS entry seeds at seedStationIdx; cells whose nearest station
// is that hub AND within CONFIG.factionClaimR belong to it. Beyond the
// claim radius is pirate void (no named region, no outposts).
// getOutpostsInRegion() filters the live outpost array by politicalRegionAt;
// a region's controller is whichever side owns the most outposts inside it.
//
// DANGER LEVELS (EVE-style sec rating, 1 safest → 9 deadliest).
// LIVE danger (getDangerLevel) is distance-to-nearest-station.
// REGIONS[].dangerLevel is a LORE / frontier index for home picks only.
const REGIONS = [
  { id: "vex_crucible", name: "The Crucible", faction: "vex", controller: "vex",
    seedStationIdx: 1, dangerLevel: 8, neighbors: [],
    lore: "Where the Vex Dominion tempers its officers in live-fire trials under the star's naked glare. The wrecks of the unworthy still orbit the proving grounds as instruction.",
    lastContestT: -1e9, contestFrom: null },
  { id: "vex_ironwall", name: "Iron Wall", faction: "vex", controller: "vex",
    seedStationIdx: 2, dangerLevel: 6, neighbors: [],
    lore: "A lattice of gun-fortresses older than the Dominion itself, welded hull to hull from the sun-lanes to the rim. Nothing has breached the Wall in living memory; the Vex intend to keep the count at zero.",
    lastContestT: -1e9, contestFrom: null },
  { id: "vex_embergate", name: "Ember Gate", faction: "vex", controller: "vex",
    seedStationIdx: 3, dangerLevel: 4, neighbors: [],
    lore: "The Dominion's eastern gate, scorched black by a century of border wars with the Krag. Every scar on its bulkheads is logged, numbered, and owed.",
    lastContestT: -1e9, contestFrom: null },
  { id: "krag_frontier", name: "The Frontier", faction: "krag", controller: "krag",
    seedStationIdx: 4, dangerLevel: 3, neighbors: [],
    lore: "Boomtown rigs and claim-jumper fleets pressed hard against the Vex border. Everything here is bolted down twice — the Krag learned long ago that the Dominion takes what isn't.",
    lastContestT: -1e9, contestFrom: null },
  { id: "krag_depths", name: "Krag Depths", faction: "krag", controller: "krag",
    seedStationIdx: 0, dangerLevel: 1,
    neighbors: [],
    lore: "Strip-mined moons and hollowed planetoids, worked by crews who haven't seen an open sky in generations. The Depths feed the Krag machine, and the machine is always hungry.",
    lastContestT: -1e9, contestFrom: null },
  { id: "krag_ashfield", name: "Ashfield", faction: "krag", controller: "krag",
    seedStationIdx: 8, dangerLevel: 2, neighbors: [],
    lore: "A graveyard of slag-tips and burnt-out refinery hulks from the first expansion, now picked over by third-generation wreckers. The Krag waste nothing — least of all their own ruins.",
    lastContestT: -1e9, contestFrom: null },
  { id: "krag_wardens", name: "Warden's Reach", faction: "krag", controller: "krag",
    seedStationIdx: 5, dangerLevel: 4, neighbors: [],
    lore: "The watchtower line facing the Nox dark, crewed by Krag who volunteer once and never quite leave. They say the Wardens don't watch for the Nox — they watch for the moment the Nox stop pretending to be quiet.",
    lastContestT: -1e9, contestFrom: null },
  { id: "nox_voidrim", name: "The Void Rim", faction: "nox", controller: "nox",
    seedStationIdx: 6, dangerLevel: 5, neighbors: [],
    lore: "Where the silence begins. Nox tithe-ships drift the Rim in patterns older than any charted war, and every Krag signal that crosses the line is answered — eventually, and on Nox terms.",
    lastContestT: -1e9, contestFrom: null },
  { id: "nox_shadowbasin", name: "Shadow Basin", faction: "nox", controller: "nox",
    seedStationIdx: 7, dangerLevel: 7, neighbors: [],
    lore: "A depression in the dark where even starlight arrives thin. The Nox keep their oldest vaults here, and no salvager who went in after them has ever filed a claim.",
    lastContestT: -1e9, contestFrom: null },
  { id: "nox_palemarch", name: "Pale March", faction: "nox", controller: "nox",
    seedStationIdx: 9, dangerLevel: 9, neighbors: [],
    lore: "The long cold road to the Vex frontier, marked by shrine-beacons that transmit nothing and miss nothing. The Nox call it a pilgrimage route. The Vex across the seam call it a siege line that has never once moved.",
    lastContestT: -1e9, contestFrom: null },
];

function polAngleDeg(x, y) {
  let a = Math.atan2(y, x) * 180 / Math.PI;
  if (a < 0) a += 360;
  return a;
}
function getRegion(id) { return REGIONS.find(r => r.id === id) || null; }
function getRegionController(id) { const r = getRegion(id); return r ? r.controller : null; }
function setRegionController(id, faction) { const r = getRegion(id); if (r) r.controller = faction; return r; }
function factionClaimRadius() {
  try { if (typeof CONFIG !== "undefined" && CONFIG.factionClaimR) return CONFIG.factionClaimR; }
  catch (e) {}
  return 30000;
}
function outpostClaimRadius() {
  try { if (typeof CONFIG !== "undefined" && CONFIG.outpostClaimR) return CONFIG.outpostClaimR; }
  catch (e) {}
  return 11000;
}
function nearestStationHit(x, y) {
  let best = null, bestD = Infinity;
  try {
    const sts = (typeof ForgeWorld !== "undefined" && ForgeWorld.getStations)
      ? ForgeWorld.getStations() : null;
    if (!sts || !sts.length) return { station: null, dist: Infinity };
    for (let i = 0; i < sts.length; i++) {
      const st = sts[i], p = st && st.pos;
      if (!p) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) { bestD = d; best = st; }
    }
  } catch (e) { /* pre-init */ }
  return { station: best, dist: bestD };
}
function stampStationTerritories() {
  let sts = [];
  try { sts = (typeof ForgeWorld !== "undefined" && ForgeWorld.getStations) ? ForgeWorld.getStations() : []; }
  catch (e) { sts = []; }
  const byId = new Map();
  for (let i = 0; i < sts.length; i++) byId.set(sts[i].id, sts[i]);
  for (const r of REGIONS) {
    r.neighbors = [];
    r.sectorIds = [];
    const st = byId.get(r.seedStationIdx);
    if (!st) continue;
    st.faction = r.faction;
    st._regionId = r.id;
    r.seedX = st.pos.x; r.seedY = st.pos.y;
  }
}
function nearestInfluenceHit(x, y) {
  const stHit = nearestStationHit(x, y);
  const stR = factionClaimRadius();
  let best = null, bestD = Infinity, bestR = 0;
  if (stHit.station && stHit.dist <= stR) {
    let fac = stHit.station.faction || "pirate";
    try {
      const rid = stHit.station._regionId;
      const reg = rid && getRegion(rid);
      if (reg && reg.controller) fac = reg.controller;
    } catch (e) {}
    best = { kind: "station", faction: fac, station: stHit.station };
    bestD = stHit.dist; bestR = stR;
  }
  let ops = [];
  try {
    if (typeof GAME !== "undefined" && GAME.state && GAME.state.outposts)
      ops = GAME.state.outposts;
  } catch (e) { ops = []; }
  const opR = outpostClaimRadius();
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (!o || o.owner === "pirate" || !o.owner) continue;
    const d = Math.hypot(x - o.x, y - o.y);
    if (d <= opR && d < bestD) {
      best = { kind: "outpost", faction: o.owner, outpost: o };
      bestD = d; bestR = opR;
    }
  }
  return { node: best, dist: bestD, r: bestR };
}
function regionForFactionNear(faction, x, y) {
  let best = null, bestD = Infinity;
  const fac = faction === "player" ? null : faction;
  for (let i = 0; i < REGIONS.length; i++) {
    const r = REGIONS[i];
    if (fac && r.faction !== fac) continue;
    const sx = r.seedX, sy = r.seedY;
    if (sx == null || sy == null) continue;
    const d = Math.hypot(x - sx, y - sy);
    if (d < bestD) { bestD = d; best = r; }
  }
  if (best) return best;
  const st = nearestStationHit(x, y).station;
  return st && st._regionId ? getRegion(st._regionId) : null;
}
function claimFactionAt(x, y) {
  const hit = nearestInfluenceHit(x, y);
  if (!hit.node) return "pirate";
  return hit.node.faction || "pirate";
}
function spawnFactionAt(x, y) {
  const f = claimFactionAt(x, y);
  if (f && f !== "pirate" && f !== "player") return f;
  const hit = nearestStationHit(x, y);
  if (hit.station && hit.station.faction) return hit.station.faction;
  return "nox";
}
function getContestableRegions(faction) {
  return REGIONS.filter(r => r.controller !== faction &&
    r.neighbors.some(nid => { const n = getRegion(nid); return n && n.controller === faction; }));
}
function getOutpostsInRegion(regionId, outposts) {
  const r = getRegion(regionId);
  if (!r || !outposts) return [];
  const ids = r.sectorIds && r.sectorIds.length ? new Set(r.sectorIds) : null;
  return outposts.filter(o => {
    if (o.owner === "pirate") return false;
    if (ids) return ids.has(o.regionId);
    const pr = politicalRegionAt(o.x, o.y);
    return pr && pr.id === r.id;
  });
}
function politicalRegionAt(x, y) {
  const inf = nearestInfluenceHit(x, y);
  if (!inf.node || inf.node.faction === "pirate") return null;
  // Named territory is the nearest hub — land stays put when a rival paints it.
  const st = nearestStationHit(x, y).station;
  if (st && st._regionId) return getRegion(st._regionId);
  return regionForFactionNear(null, x, y);
}
function rebuildPoliticalNeighbors(gridRegions, byColRow) {
  try { if (typeof LINEAGE !== "undefined") LINEAGE.cache = null; } catch (e) {}
  for (const r of REGIONS) { r.neighbors = []; r.sectorIds = []; }
  if (!gridRegions || !gridRegions.length) return;
  for (const cell of gridRegions) {
    const inf = nearestInfluenceHit(cell.cx, cell.cy);
    const fac = inf.node ? inf.node.faction : "pirate";
    const pr = (fac && fac !== "pirate") ? politicalRegionAt(cell.cx, cell.cy) : null;
    cell.politicalId = pr ? pr.id : null;
    cell.faction = fac || "pirate";
    cell.claimFalloff = (inf.node && inf.r) ? Math.max(0, 1 - inf.dist / inf.r) : 0;
    if (pr) pr.sectorIds.push(cell.id);
  }
  const adj = new Set();
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (const cell of gridRegions) {
    const a = cell.politicalId;
    if (!a) continue;
    for (let d = 0; d < dirs.length; d++) {
      const n = byColRow ? byColRow(cell.col + dirs[d][0], cell.row + dirs[d][1]) : null;
      if (!n || !n.politicalId || n.politicalId === a) continue;
      const key = a < n.politicalId ? a + "~" + n.politicalId : n.politicalId + "~" + a;
      adj.add(key);
    }
  }
  for (const key of adj) {
    const parts = key.split("~");
    const A = getRegion(parts[0]), B = getRegion(parts[1]);
    if (!A || !B) continue;
    if (!A.neighbors.includes(B.id)) A.neighbors.push(B.id);
    if (!B.neighbors.includes(A.id)) B.neighbors.push(A.id);
  }
}

// ---- DANGER SYSTEM (EVE-style sec rating) -----------------------------------
// One table drives everything danger touches: item-tier odds on any drop,
// ore/credit yield multipliers, enemy hp/damage/reward scaling, and encounter
// squad sizes. getDangerLevel(x,y) is distance-to-nearest-station (bands in
// CONFIG.dangerDistBands); every consumer (drops, spawns, turrets, HUD) goes
// through it so danger is always a property of WHERE, never of what.
const DANGER = {
  // item tier odds (percent) per danger level
  tiers: {
    1: { normal: 80, rare: 18, unique:  2, elite:  0 },
    2: { normal: 70, rare: 25, unique:  5, elite:  0 },
    3: { normal: 60, rare: 30, unique:  9, elite:  1 },
    4: { normal: 50, rare: 35, unique: 12, elite:  3 },
    5: { normal: 40, rare: 35, unique: 20, elite:  5 },
    6: { normal: 30, rare: 35, unique: 25, elite: 10 },
    7: { normal: 20, rare: 30, unique: 30, elite: 20 },
    8: { normal: 10, rare: 25, unique: 35, elite: 30 },
    9: { normal:  5, rare: 20, unique: 35, elite: 40 },
  },
  // enemy stat scaling per danger level (hp × / damage × / credit bounty ×)
  // Steep high end: starter hulls should not casually tank SEC 7–9 packs.
  enemy: {
    1: { hp: 0.55, dmg: 0.55, reward: 1.0 },
    2: { hp: 0.70, dmg: 0.70, reward: 1.2 },
    3: { hp: 0.90, dmg: 0.85, reward: 1.5 },
    4: { hp: 1.10, dmg: 1.05, reward: 1.8 },
    5: { hp: 1.45, dmg: 1.30, reward: 2.2 },
    6: { hp: 1.90, dmg: 1.65, reward: 2.8 },
    7: { hp: 2.50, dmg: 2.15, reward: 3.5 },
    8: { hp: 3.30, dmg: 2.70, reward: 4.5 },
    9: { hp: 4.40, dmg: 3.50, reward: 6.0 },
  },
  // Extra item level on NPC modules at this SEC (stacked on tier baseline).
  ilvlBonus: { 1: 0, 2: 0, 3: 1, 4: 2, 5: 3, 6: 5, 7: 7, 8: 9, 9: 11 },
  // base credit bounty an enemy kill spills (× the reward mult above)
  bounty: { normal: 15, rare: 40, unique: 70, elite: 120 },
};
function dangerColor(level) {   // 1-2 green · 3-4 yellow · 5-6 orange · 7-8 red · 9 crimson
  return level <= 2 ? "#22cc44" : level <= 4 ? "#cccc22" : level <= 6 ? "#cc7722"
       : level <= 8 ? "#cc2222" : "#880011";
}
function nearestStationDist(x, y) {
  let best = Infinity;
  try {
    const sts = (typeof ForgeWorld !== "undefined" && ForgeWorld.getStations)
      ? ForgeWorld.getStations() : null;
    if (!sts || !sts.length) return best;
    for (let i = 0; i < sts.length; i++) {
      const st = sts[i], p = st && st.pos;
      if (!p) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < best) best = d;
    }
  } catch (e) { /* headless / pre-init */ }
  return best;
}
function getDangerLevel(x, y) {
  const dist = nearestStationDist(x, y);
  if (!isFinite(dist)) {
    const r = politicalRegionAt(x, y);
    return r ? r.dangerLevel : 1;   // pre-station fallback: lore wedge index
  }
  const bands = (typeof CONFIG !== "undefined" && CONFIG.dangerDistBands)
    || [
      { maxDist: 4000, level: 1 }, { maxDist: 8000, level: 2 },
      { maxDist: 14000, level: 3 }, { maxDist: 22000, level: 4 },
      { maxDist: 32000, level: 5 }, { maxDist: 42000, level: 6 },
      { maxDist: 52000, level: 7 }, { maxDist: 65000, level: 8 },
      { maxDist: 1e12, level: 9 },
    ];
  for (let i = 0; i < bands.length; i++) {
    if (dist <= bands[i].maxDist) return bands[i].level;
  }
  return 9;
}
function rollDangerTier(level, rng) {
  const w = DANGER.tiers[clamp(Math.round(level) || 1, 1, 9)];
  let roll = ((rng || rnd)()) * 100;
  for (const t of ["normal", "rare", "unique", "elite"]) { roll -= w[t]; if (roll < 0) return t; }
  return "elite";
}
function dangerEnemyMult(level) { return DANGER.enemy[clamp(Math.round(level) || 1, 1, 9)]; }
// ore/credit yield bands: low-sec hauls at par, mid-sec ×1.5/×1.3, null-sec ×2.5/×1.6
function dangerLootMult(level) {
  return level <= 3 ? { credits: 1.0, ore: 1.0 }
       : level <= 6 ? { credits: 1.5, ore: 1.3 }
       :              { credits: 2.5, ore: 1.6 };
}
function dangerGroupBounds(level) { return level <= 3 ? [1, 2] : level <= 6 ? [2, 4] : [3, 6]; }
function dangerGroupSize(level, rng) {
  const b = dangerGroupBounds(level);
  return b[0] + ((((rng || rnd)()) * (b[1] - b[0] + 1)) | 0);
}
// scale a freshly generated ship (hp layers + weapon damage) to its spawn
// danger and stamp the level/reward so kill rewards read the SPAWN danger.
// Applies to ALL NPCs (including hullKey ships) — high SEC must out-tank starters.
function applyDangerToShip(ship, level) {
  const m = dangerEnemyMult(level), hp = ship.hp;
  if (hp) {
    for (const k of ["shield", "shieldMax", "armor", "armorMax", "hull", "hullMax"]) {
      if (hp[k] != null) hp[k] *= m.hp;
    }
    if (hp.shieldRegen) hp.shieldRegen *= (0.85 + 0.15 * m.hp);
    if (hp.armorRepair) hp.armorRepair *= (0.85 + 0.15 * m.hp);
  }
  ship.weaponDmg *= m.dmg;
  if (ship._hullRegenAmt) ship._hullRegenAmt *= (0.85 + 0.15 * m.hp);
  // Capitals: scale hardpoint pools the same way so SEC still matters after lock breaks.
  if (ship.subsystems) {
    for (const sub of ship.subsystems) {
      if (!sub || !sub.hp) continue;
      sub.hp *= m.hp;
      if (sub.hpMax != null) sub.hpMax *= m.hp;
    }
  }
  ship._dangerLevel = level;
  ship._rewardMult = m.reward;
  return ship;
}
function dangerIlvlBonus(level) {
  const t = DANGER.ilvlBonus || {};
  return t[clamp(Math.round(level) || 1, 1, 9)] || 0;
}
