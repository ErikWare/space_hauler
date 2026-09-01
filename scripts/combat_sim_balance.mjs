#!/usr/bin/env node
/**
 * Open-world combat balance + fun feel harness.
 * Loads built game.html headlessly; measures flight, orbits, hit rates, TTK by class.
 *
 *   python3 build.py && node scripts/combat_sim_balance.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const HTML = path.join(ROOT, "game.html");
const OUT = path.join(__dirname, "combat_sim_balance_report.json");

globalThis.__HARNESS_HEADLESS__ = true;

function loadGame() {
  const html = fs.readFileSync(HTML, "utf8");
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("no script in game.html — run build.py first");
  (0, eval)(m[1]);
  return globalThis.GAME;
}

function ehp(hp) {
  if (!hp) return 0;
  return (hp.shield || 0) + (hp.armor || 0) + (hp.hull || 0);
}

function alive(aliens) {
  return (aliens || []).filter(a => a && a.state !== "DEAD" && a.hp && a.hp.hull > 0);
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.floor(p * (s.length - 1)));
  return s[i];
}

function resetPlayer(G, opts = {}) {
  G.init();
  const s = G.state;
  s.aliens = [];
  s.encounters = [];
  s.patrols = [];
  s.rocks = []; // isolate from belt flings during AI measures
  s.junk = [];
  s.docked = false;
  s.atStation = false;
  s.x = opts.x ?? 5000;
  s.y = opts.y ?? 5000;
  s.vx = 0; s.vy = 0;
  s.buffs = {};
  s.brownout = false;
  s.fuel = s.fuelMax;
  s.hp = G.freshHp();
  s.invuln = 0;
  if (typeof ForgeCombat !== "undefined" && ForgeCombat.initCombat)
    ForgeCombat.initCombat({ rng: Math.random });
  return s;
}

/** Sample velocity jerk (Δv magnitude) — low = smooth thruster flight. */
function measureFlightSmoothness(G, alien, seconds = 8, dt = 1 / 30) {
  const s = G.state;
  const player = { x: s.x, y: s.y, vx: 0, vy: 0, hp: s.hp, fuel: s.fuel, fleet: [], scrambled: false };
  alien.state = "COMBAT";
  alien.aggro = true;
  const jerks = [];
  let prevSpd = Math.hypot(alien.vx || 0, alien.vy || 0);
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const pvx = alien.vx || 0, pvy = alien.vy || 0;
    ForgeFaction.updateAlienAI(alien, player, [alien], dt);
    const dv = Math.hypot((alien.vx || 0) - pvx, (alien.vy || 0) - pvy);
    jerks.push(dv / dt); // accel magnitude
    const spd = Math.hypot(alien.vx || 0, alien.vy || 0);
    // Instant snap would look like spd jumping to cruise every frame from arbitrary dir
    prevSpd = spd;
  }
  return {
    meanAccel: mean(jerks),
    p95Accel: percentile(jerks, 0.95),
    maxAccel: Math.max(...jerks),
    finalSpeed: Math.hypot(alien.vx || 0, alien.vy || 0),
    finalDist: Math.hypot(alien.x - s.x, alien.y - s.y),
  };
}

/** Average orbit distance while in COMBAT. */
function measureOrbit(G, alien, seconds = 20, dt = 1 / 30) {
  const s = G.state;
  const player = { x: s.x, y: s.y, vx: 0, vy: 0, hp: s.hp, fuel: s.fuel, fleet: [], scrambled: false };
  alien.state = "COMBAT";
  alien.aggro = true;
  // Place at preferred orbit so we sample hold, not approach
  // Match live AI band (roleOrbitRadius logic), not faction preferredRange alone.
  const want = (alien.packRole === "tackle") ? 230
    : (alien.packRole === "carrier") ? 780
    : (alien.packRole === "officer") ? 620
    : (alien.packRole === "fighter" || alien.packRole === "swarm") ? 280
    : (alien.orbitRadius > 0 ? alien.orbitRadius : 400);
  alien.orbitRadius = want;
  alien.x = s.x + want;
  alien.y = s.y;
  alien.vx = 0; alien.vy = 0;
  const dists = [];
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    player.x = s.x; player.y = s.y;
    ForgeFaction.updateAlienAI(alien, player, [alien], dt);
    dists.push(Math.hypot(alien.x - s.x, alien.y - s.y));
  }
  return {
    want,
    meanDist: mean(dists),
    p10: percentile(dists, 0.1),
    p90: percentile(dists, 0.9),
    class: alien.shipClass,
    role: alien.packRole,
  };
}

/** Pack vs stationary player — TTK and hit rate. */
function measurePackThreat(G, packSpec, seconds = 45, dt = 1 / 30) {
  const s = resetPlayer(G);
  const rng = ForgeItemSystem.seedRng(packSpec.seed || 42);
  const grp = ForgeFaction.generateGroup(packSpec.faction || "vex", { x: s.x + 500, y: s.y }, {
    rng,
    packRole: packSpec.kind || "swarm",
    followerCount: packSpec.followers ?? 3,
    leaderTier: packSpec.leaderTier || "rare",
  });
  const squad = [grp.leader, ...grp.followers];
  for (const a of squad) {
    a.state = "COMBAT";
    a.aggro = true;
    if (typeof applyDangerToShip === "function") applyDangerToShip(a, packSpec.danger || 3);
  }
  s.aliens = squad;
  ForgeFaction.activateGroup(grp.leader, squad);
  for (const a of squad) a.state = "COMBAT";

  let hits = 0;
  const ehp0 = ehp(s.hp);
  const steps = Math.ceil(seconds / dt);
  let deadAt = null;
  let ehpAtStop = ehp0;
  const orbitSamples = [];

  for (let i = 0; i < steps; i++) {
    s.docked = false;
    s.dead = false;
    s.invuln = 0; // allow continuous intake for balance measure
    const before = ehp(s.hp);
    const px = s.x, py = s.y;
    G.updateAliens(dt);
    if (typeof ForgeCombat !== "undefined" && ForgeCombat.updateProjectiles)
      ForgeCombat.updateProjectiles(dt);
    G.tickHealth(dt);
    if (s.dead || s.hp.hull <= 0 || Math.hypot(s.x - px, s.y - py) > 2000) {
      deadAt = i * dt;
      ehpAtStop = 0;
      break;
    }
    const after = ehp(s.hp);
    if (after < before - 0.01) hits++;
    ehpAtStop = after;
    if (i % 10 === 0) {
      orbitSamples.push(mean(alive(s.aliens).map(a => Math.hypot(a.x - s.x, a.y - s.y))));
    }
  }

  const elapsed = deadAt != null ? deadAt : seconds;
  const dps = (ehp0 - ehpAtStop) / Math.max(0.1, elapsed);
  return {
    label: packSpec.label,
    kind: packSpec.kind,
    n: squad.length,
    classes: squad.map(a => a.shipClass),
    roles: squad.map(a => a.packRole),
    ehp0: Math.round(ehp0),
    ehp1: Math.round(Math.max(0, ehpAtStop)),
    dps: Math.round(dps * 10) / 10,
    deadAt: deadAt != null ? Math.round(deadAt * 10) / 10 : null,
    shieldEnd: Math.round(s.hp.shield),
    armorEnd: Math.round(s.hp.armor),
    hullEnd: Math.round(s.hp.hull),
    hitTicks: hits,
    meanOrbit: Math.round(mean(orbitSamples.length ? orbitSamples : [0])),
  };
}

/** Single-class DPS on a fresh player (isolated). */
function measureClassDps(G, clsRole, seconds = 30, dt = 1 / 30) {
  const s = resetPlayer(G);
  const rng = ForgeItemSystem.seedRng(99);
  const role = clsRole.role;
  const tier = clsRole.tier || "normal";
  const al = ForgeFaction.generateAlienShip(clsRole.faction || "krag", tier, {
    rng, role, packRole: role, isLeader: !!clsRole.leader,
    x: s.x + (clsRole.orbit || 400), y: s.y,
  });
  al.state = "COMBAT";
  al.aggro = true;
  al.orbitRadius = clsRole.orbit || al.orbitRadius;
  s.aliens = [al];

  const ehp0 = ehp(s.hp);
  let hitTicks = 0;
  const steps = Math.ceil(seconds / dt);
  let deadAt = null;
  let ehpAtStop = ehp0;
  const dists = [];
  for (let i = 0; i < steps; i++) {
    s.invuln = 0;
    s.dead = false;
    const before = ehp(s.hp);
    const px = s.x, py = s.y;
    G.updateAliens(dt);
    if (ForgeCombat.updateProjectiles) ForgeCombat.updateProjectiles(dt);
    G.tickHealth(dt);
    // Respawn warps the player — treat as kill and stop (don't read post-respawn EHP).
    if (s.dead || s.hp.hull <= 0 || Math.hypot(s.x - px, s.y - py) > 2000) {
      deadAt = i * dt;
      ehpAtStop = 0;
      break;
    }
    if (ehp(s.hp) < before - 0.01) hitTicks++;
    ehpAtStop = ehp(s.hp);
    dists.push(Math.hypot(al.x - s.x, al.y - s.y));
  }
  const elapsed = deadAt != null ? deadAt : seconds;
  const dealt = ehp0 - ehpAtStop;
  return {
    label: clsRole.label,
    class: al.shipClass,
    role: al.packRole,
    r: al.r,
    mass: al.mass,
    weaponDmg: Math.round(al.weaponDmg * 10) / 10,
    ehpAlien: Math.round(ehp(al.hp)),
    dpsOnPlayer: Math.round((dealt / Math.max(0.1, elapsed)) * 10) / 10,
    dealt: Math.round(dealt),
    hitTicks,
    deadAt: deadAt != null ? Math.round(deadAt * 10) / 10 : null,
    meanDist: Math.round(mean(dists.length ? dists : [Math.hypot(al.x - s.x, al.y - s.y)])),
  };
}

function scoreFun(report) {
  const notes = [];
  let score = 70; // start neutral-good

  // Flight smoothness: p95 accel should be finite and not insane snap (>2000)
  for (const f of report.flight || []) {
    if (f.p95Accel > 800) { score -= 8; notes.push(`jerky flight on ${f.label}: p95Accel=${f.p95Accel.toFixed(0)}`); }
    else if (f.p95Accel < 400) { score += 3; notes.push(`smooth flight on ${f.label}`); }
  }

  // Orbit separation: carrier should sit farther than fighter
  const orb = report.orbits || [];
  const figO = orb.find(o => o.class === "fighter");
  const carO = orb.find(o => o.class === "carrier");
  if (figO && carO) {
    if (carO.meanDist > figO.meanDist + 200) {
      score += 8;
      notes.push(`orbit ladder ok: fighter~${Math.round(figO.meanDist)} carrier~${Math.round(carO.meanDist)}`);
    } else {
      score -= 10;
      notes.push(`orbit ladder weak: fighter~${Math.round(figO.meanDist)} carrier~${Math.round(carO.meanDist)}`);
    }
  }

  // Class DPS: fighter < gunship/carrier
  const classes = report.classDps || [];
  const fD = classes.find(c => c.label.includes("fighter"));
  const gD = classes.find(c => c.label.includes("gunship") || c.label.includes("carrier"));
  if (fD && gD) {
    // Capitals may show high DPS via kill; compare dealt/time or kill speed.
    const fThreat = fD.deadAt != null ? (fD.ehp0 || 2700) / fD.deadAt : fD.dpsOnPlayer;
    const gThreat = gD.deadAt != null ? 2700 / gD.deadAt : gD.dpsOnPlayer;
    if (gThreat >= fThreat * 1.1 || (gD.deadAt && (!fD.deadAt || gD.deadAt < fD.deadAt))) {
      score += 6;
      notes.push(`threat ladder ok: fighter dps=${fD.dpsOnPlayer} TTK=${fD.deadAt ?? "—"} vs heavy dps=${gD.dpsOnPlayer} TTK=${gD.deadAt ?? "—"}`);
    } else {
      score -= 8;
      notes.push(`threat ladder flat: fighter ${fD.dpsOnPlayer}/s vs heavy ${gD.dpsOnPlayer}/s`);
    }
  }

  // Pack TTK: swarm shouldn't instant-melt (<8s); capitals may kill in 15–40s; wet noodle = no pressure
  for (const p of report.packs || []) {
    if (p.deadAt != null && p.deadAt < 8) {
      score -= 12;
      notes.push(`${p.label} melts player in ${p.deadAt}s — too spike`);
    } else if (p.dps < 5 && p.deadAt == null) {
      score -= 10;
      notes.push(`${p.label} wet noodle DPS ${p.dps}/s`);
    } else if (p.deadAt != null && p.deadAt >= 12 && p.deadAt <= 50) {
      score += 6;
      notes.push(`${p.label} kill threat ok TTK ${p.deadAt}s DPS ${p.dps}/s`);
    } else if (p.dps >= 15 && p.dps <= 90 && (p.deadAt == null || p.deadAt >= 12)) {
      score += 5;
      notes.push(`${p.label} pressure ok DPS ${p.dps}/s TTK ${p.deadAt ?? "alive"}`);
    } else {
      notes.push(`${p.label} DPS ${p.dps}/s TTK ${p.deadAt ?? "alive"}`);
    }
  }

  // Size presence
  const sizes = report.sizes || {};
  if (sizes.carrierR >= 70 && sizes.carrierR > (sizes.fighterR || 0) * 4) {
    score += 5;
    notes.push(`capital presence: carrier r=${sizes.carrierR} vs fighter r=${sizes.fighterR}`);
  } else {
    score -= 5;
    notes.push(`capital still small: carrier r=${sizes.carrierR}`);
  }

  score = Math.max(0, Math.min(100, score));
  let verdict = "needs work";
  if (score >= 80) verdict = "fun — ship it and play-tune";
  else if (score >= 65) verdict = "promising — minor tune";
  else if (score >= 50) verdict = "mixed — adjust DPS/orbits";
  return { score, verdict, notes };
}

function main() {
  console.log("Building combat sim…");
  const G = loadGame();
  const report = {
    at: new Date().toISOString(),
    flight: [],
    orbits: [],
    classDps: [],
    packs: [],
    sizes: {},
    rockBump: null,
  };

  // ── Sizes ──
  {
    const s = resetPlayer(G);
    const fig = ForgeFaction.generateAlienShip("vex", "normal", { role: "fighter", packRole: "fighter", rng: ForgeItemSystem.seedRng(1) });
    const car = ForgeFaction.generateAlienShip("nox", "elite", { role: "carrier", packRole: "carrier", isLeader: true, rng: ForgeItemSystem.seedRng(2) });
    report.sizes = {
      fighterR: fig.r, fighterMass: fig.mass, fighterEhp: Math.round(ehp(fig.hp)),
      carrierR: car.r, carrierMass: car.mass, carrierEhp: Math.round(ehp(car.hp)),
      spriteW: {
        fighter: G.enemySpriteW("fighter"),
        carrier: G.enemySpriteW("carrier"),
      },
    };
    console.log("\n══ Sizes ══");
    console.log(`  fighter r=${fig.r} mass=${fig.mass} ehp=${report.sizes.fighterEhp}`);
    console.log(`  carrier r=${car.r} mass=${car.mass} ehp=${report.sizes.carrierEhp}`);
  }

  // ── Flight smoothness ──
  console.log("\n══ Flight smoothness ══");
  for (const spec of [
    { label: "fighter", role: "fighter", tier: "normal", faction: "vex" },
    { label: "gunship", role: "officer", tier: "unique", faction: "krag", leader: true },
    { label: "carrier", role: "carrier", tier: "elite", faction: "nox", leader: true },
  ]) {
    const s = resetPlayer(G);
    const al = ForgeFaction.generateAlienShip(spec.faction, spec.tier, {
      rng: ForgeItemSystem.seedRng(3), role: spec.role, packRole: spec.role,
      isLeader: !!spec.leader, x: s.x + 600, y: s.y,
    });
    s.aliens = [al];
    const m = measureFlightSmoothness(G, al, 10);
    m.label = spec.label;
    m.class = al.shipClass;
    report.flight.push(m);
    console.log(`  ${spec.label} (${al.shipClass}): p95Accel=${m.p95Accel.toFixed(0)} meanAccel=${m.meanAccel.toFixed(0)} dist=${m.finalDist.toFixed(0)}`);
  }

  // ── Orbits ──
  console.log("\n══ Orbit bands ══");
  for (const spec of [
    { role: "tackle", tier: "normal", faction: "vex", leader: false },
    { role: "fighter", tier: "normal", faction: "vex", leader: false },
    { role: "officer", tier: "unique", faction: "krag", leader: true },
    { role: "carrier", tier: "elite", faction: "nox", leader: true },
  ]) {
    const s = resetPlayer(G);
    const al = ForgeFaction.generateAlienShip(spec.faction, spec.tier, {
      rng: ForgeItemSystem.seedRng(5), role: spec.role, packRole: spec.role,
      isLeader: !!spec.leader, x: s.x + 400, y: s.y,
    });
    const m = measureOrbit(G, al, 18);
    report.orbits.push(m);
    console.log(`  ${al.shipClass}/${al.packRole}: want=${m.want} mean=${m.meanDist.toFixed(0)} [${m.p10.toFixed(0)}–${m.p90.toFixed(0)}]`);
  }

  // ── Class DPS ──
  console.log("\n══ Class DPS on player (30s) ══");
  for (const spec of [
    { label: "fighter", role: "fighter", tier: "normal", faction: "vex", orbit: 280 },
    { label: "tackle", role: "tackle", tier: "normal", faction: "vex", orbit: 230 },
    { label: "gunship-leader", role: "officer", tier: "unique", faction: "krag", leader: true, orbit: 600 },
    { label: "carrier", role: "carrier", tier: "elite", faction: "nox", leader: true, orbit: 900 },
  ]) {
    const m = measureClassDps(G, spec, 30);
    report.classDps.push(m);
    console.log(`  ${m.label}: dps=${m.dpsOnPlayer}/s dealt=${m.dealt} hits=${m.hitTicks} dist~${m.meanDist} alienEHP=${m.ehpAlien}`);
  }

  // ── Pack threat ──
  console.log("\n══ Pack threat (45s) ══");
  for (const spec of [
    { label: "swarm-low", kind: "swarm", faction: "vex", followers: 3, leaderTier: "rare", danger: 2, seed: 11 },
    { label: "tackle-pack", kind: "tackle", faction: "vex", followers: 3, leaderTier: "rare", danger: 4, seed: 12 },
    { label: "carrier-group", kind: "carrier", faction: "nox", followers: 3, leaderTier: "elite", danger: 6, seed: 13 },
    { label: "krag-brawl", kind: "swarm", faction: "krag", followers: 4, leaderTier: "unique", danger: 5, seed: 14 },
  ]) {
    const m = measurePackThreat(G, spec, 45);
    report.packs.push(m);
    console.log(`  ${m.label}: DPS=${m.dps}/s TTK=${m.deadAt ?? "alive"} EHP ${m.ehp0}→${m.ehp1} orbit~${m.meanOrbit} classes=${m.classes.join(",")}`);
  }

  // ── Rock bump smoke ──
  console.log("\n══ Rock bump ══");
  {
    const s = resetPlayer(G, { x: 8000, y: 8000 });
    // Place a rock and a carrier overlapping enough to collide
    const rock = { x: s.x + 100, y: s.y, vx: 0, vy: 0, size: 1.2, mass: 2.5, active: true };
    s.rocks = [rock];
    const car = ForgeFaction.generateAlienShip("nox", "elite", {
      rng: ForgeItemSystem.seedRng(7), role: "carrier", packRole: "carrier", isLeader: true,
      x: s.x + 100, y: s.y,
    });
    car.state = "COMBAT";
    car.vx = 40; car.vy = 0;
    s.aliens = [car];
    const rx0 = rock.x, ry0 = rock.y;
    for (let i = 0; i < 90; i++) G.updateAliens(1 / 30);
    const moved = Math.hypot(rock.x - rx0, rock.y - ry0);
    report.rockBump = { moved: Math.round(moved * 10) / 10, carrierMass: car.mass, rockMass: rock.mass };
    console.log(`  carrier shove moved rock ${report.rockBump.moved}u (mass ${car.mass})`);
  }

  report.fun = scoreFun(report);
  console.log("\n══ Fun score ══");
  console.log(`  ${report.fun.score}/100 — ${report.fun.verdict}`);
  for (const n of report.fun.notes) console.log(`  · ${n}`);

  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(`\nWrote ${path.relative(ROOT, OUT)}`);
  if (report.fun.score < 50) process.exit(2);
}

main();
