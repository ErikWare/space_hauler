// Loot (SH-103, backlog/v1.1.0-loot.md): what the game drops today and what is proposed, side by side, on the game's own ships, places, items and prices.
// What the game does not have yet is here and only here, in PLAN and KNACKS; once it is built it is read from the game and leaves this file.
//   run.js loot [runs=300] [seed=0]    finds and gold of a run by kind of place and danger, gold an hour, time to the next ship, runs to a better ship's gear
//   run.js finds [runs=300]            fights with and without the named finds (scenarios.js): what they give the hand, and that they give an idle ship nothing
const LOOT = (() => {
  const TIERS = ['normal', 'rare', 'unique', 'elite'], I = ForgeItemSystem, B = I.DB.bases, SELL = 0.7, pick = (a, r) => a[(r() * a.length) | 0];
  const PLAN = {
    // An enemy ship leaves at most one module: a leader always, a ship with a trick of its own (web, bomb, repair) now and then, the others seldom.
    chance: { leader: 1, trick: 0.2, crew: 0.1 },
    // In % by danger 1 to 9. Plain gear ends at danger 5.
    tiers: [[60, 35, 5, 0], [50, 40, 10, 0], [38, 46, 14, 2], [25, 51, 20, 4], [10, 52, 30, 8], [0, 50, 37, 13], [0, 38, 42, 20], [0, 28, 44, 28], [0, 20, 44, 36]],
    gold: [1.7, 1.5, 2, 2.4, 2.8, 2.8, 3, 2.8, 2.7],   // so many times today's bounty for a ship of that danger
    box: 1,                                             // finds in the strongbox of an outpost, never plain
    crate: [90, 110, 200],                              // gold for each find fewer in a crate or a wreck, danger 1-3, 4-6, 7-9
    named: { squad: 0, outpost: 0.002, OPEN: 0.02, HELD: 0.05, STRONGHOLD: 0.12, CITADEL: 0.3, site: 0.03, fortress: 0.15, quiet: 0.01 },   // chance of a named find at the end of a place
    luck: 0.5, steps: 4,                                // so much more chance of a named find for each place taken since the last docking, at most so many
    price: 60,                                          // of a named find, times the price of its plain module (elite: 6)
  };
  // The named finds: modules as they are, elite, with a knack: what happens if they are tapped at the right moment. s: the game's state, ship: what the skill works on.
  const foes = s => s.aliens.filter(a => a.state === 'COMBAT' && a.hp.hull > 0 && a.weapon && Math.hypot(a.x - s.x, a.y - s.y) < a.weapon.weapon.range);
  const KNACKS = {
    shield_regen_module: { name: 'Last Candle', knack: 'tapped under 25 % shield it gives a third more', when: (s, ship) => ship.shield < ship.shieldMax * 0.25, does: (it, ship, n) => { ship.shield = Math.min(ship.shieldMax, ship.shield + n.gave / 3); } },
    combat_hardener: { name: 'The Door', knack: 'tapped with three or more ships firing at you it costs no fuel and holds 2 s longer', when: s => foes(s).length >= 3, does: (it, ship, n) => { ship.fuel += n.paid; ship.buffs.hardener.t += 2; } },
    emp_bomb: { name: 'Quiet Bell', knack: 'thrown at three or more ships close together it keeps its charge', when: (s, ship) => ship.lockTarget && foes(s).filter(a => Math.hypot(a.x - ship.lockTarget.x, a.y - ship.lockTarget.y) < 260).length >= 3, does: it => { it.charges++; } },
    overload_pulse: { name: 'Harvest Song', knack: 'tapped on a ship under half its strength it holds 2 s longer and costs no fuel', when: (s, ship) => { const h = ship.lockTarget && ship.lockTarget.hp; return !!h && h.shield + h.armor + h.hull < 0.5 * (h.shieldMax + h.armorMax + h.hullMax); }, does: (it, ship, n) => { ship.fuel += n.paid; ship.buffs.overload.t += 2; } },
    energy_neut: { name: 'Old Debt', knack: 'used on a ship that is firing at you it gives back twice the fuel it cost', when: (s, ship) => foes(s).some(a => a.id === (ship.lockTarget || {}).id), does: (it, ship, n) => { ship.fuel += 2 * n.paid; } },
  };
  // The knacks at work, round the game's own skills: only for items marked by a scenario (sc.named).
  let knacked = 0; const real = ForgeEquipment.tickSkills;
  ForgeEquipment.tickSkills = function (ms, ship) {
    const at = ForgeEquipment.getSkillState().map(k => k.item), was = { shield: ship.shield, fuel: ship.fuel }, ok = at.map(it => !!it && it.knack && KNACKS[it.base].when(GAME.state, ship)), fired = real(ms, ship);
    for (const i of fired) if (ok[i]) { knacked++; KNACKS[at[i].base].does(at[i], ship, { gave: Math.min(at[i].skill.regen_amount * (ship.size || 1), ship.shield - was.shield), paid: (at[i].skill.fuel_cost || 0) * ship.fuelCostK }); ship.fuel = Math.min(ship.fuelMax, ship.fuel); }
    return fired;
  };
  const mark = it => { if (KNACKS[it.base]) it.knack = true; return it; };

  // ── what a place leaves behind: { gold, finds: [item] } ──
  const price = it => SELL * (it.named ? B[it.base].base_value * PLAN.price : I.getItemValue(it)), make = (base, tier, ilvl, r) => I.generateItem(base, tier, { ilvl, rng: r });
  const planTier = (d, r, plain) => { const w = PLAN.tiers[d - 1].slice(); if (!plain) w[0] = 0; let x = r() * w.reduce((a, b) => a + b); for (let i = 0; i < 4; i++) if ((x -= w[i]) < 0) return TIERS[i]; return 'elite'; };
  const bounty = (a, d) => Math.round((DANGER.bounty[a.tier] || DANGER.bounty.normal) * dangerEnemyMult(d).reward);
  const crate = r => I.rollTier('junk_crate', { rng: r }).baseType, any = r => pick(Object.keys(B), r);
  const named = (kind, luck, r, out) => { if (r() < PLAN.named[kind] * (1 + PLAN.luck * Math.min(PLAN.steps, luck))) out.finds.push({ ...make(pick(Object.keys(KNACKS), r), 'elite', 9, r), named: true }); };
  function ship(a, d, r, plan, out) {
    if (!plan) { out.gold += bounty(a, d); for (const f of ForgeFaction.getDrops(a, { rng: r })) out.finds.push(make(f.base, rollDangerTier(d, r), a.ilvl || 1, r)); return; }
    out.gold += bounty(a, d) * PLAN.gold[d - 1]; const its = a.items.filter(Boolean); if (its.length && r() < PLAN.chance[a.isLeader ? 'leader' : a.signatureBase ? 'trick' : 'crew']) out.finds.push(make(!a.isLeader && a.signatureBase || pick(its, r).base, planTier(d, r, true), a.ilvl || 1, r));
  }
  function squad(d, r, plan, out, n = CONFIG.spawn.ships[d - 1], faction = pick(['pirate', 'vex', 'krag', 'nox'], r)) { const g = ForgeFaction.generateGroup(faction, { x: 0, y: 0 }, { rng: r, followerCount: n - 1, danger: d }); for (const a of [g.leader, ...g.followers].slice(0, n)) ship(a, d, r, plan, out); }
  const box = (d, r, plan, out) => { out.gold += Math.round(120 * dangerLootMult(d).credits); for (let k = plan ? PLAN.box : 2; k > 0; k--) out.finds.push(make(crate(r), plan ? planTier(d, r) : rollDangerTier(d, r), d, r)); };
  // By kind of place, d: its danger, docks: how often the pilot was home on the way.
  const PLACES = {
    squad: (d, r, plan, out) => squad(d, r, plan, out),
    outpost: (d, r, plan, out) => { squad(d, r, plan, out, 3 + (d >= 4) + (d >= 7)); box(d, r, plan, out); if (plan) named('outpost', 0, r, out); },
    site: (d, r, plan, out) => { squad(d, r, plan, out); out.gold += 600 * dangerLootMult(d).credits; for (let k = plan ? 1 : 2 + (r() * 2 | 0); k > 0; k--) out.finds.push(make(any(r), plan ? planTier(d, r) : rollDangerTier(d, r), 1, r)); if (plan) named(d >= 7 ? 'fortress' : 'site', 0, r, out); },
    quiet: (d, r, plan, out) => { squad(d, r, plan, out); out.gold += 230 * dangerLootMult(d).credits; out.finds.push(make(any(r), plan ? planTier(d, r) : rollDangerTier(d, r), 1, r)); if (plan) named('quiet', 0, r, out); },
  };
  // A crate towed home from a site, and a wreck met on the way: only rare and better today; in the plan two finds and gold.
  const crated = (d, tier, n, r, plan, out, ilvl) => { for (let k = plan ? 2 : n; k > 0; k--) out.finds.push(make(crate(r), tier(), ilvl, r)); if (plan) out.gold += (n - 2) * PLAN.crate[d <= 3 ? 0 : d <= 6 ? 1 : 2]; };
  PLACES.crate = (d, r, plan, out) => { const c = GAME._siteChestRollSpec(d); crated(d, () => r() < c.eliteP ? 'elite' : r() < c.uniqueP ? 'unique' : 'rare', c.nMin + (r() * (c.nMax - c.nMin + 1) | 0), r, plan, out, c.ilvl); };
  PLACES.wreck = (d, r, plan, out) => crated(d, () => r() < 0.35 ? 'unique' : 'rare', 4 + (r() * 4 | 0), r, plan, out, 6);
  function sector(kind, seed, r, plan, out, docks) {
    const list = GAME.state.sectors.filter(q => q.kind.name === kind), sec = list[seed % list.length], places = [...sec.outer, sec.main]; let luck = 0;
    places.forEach((o, i) => {
      for (const a of GAME._guardShips(o)) ship(a, GAME.guardDanger(o), r, plan, out); box(o.dangerLevel, r, plan, out);
      if (Math.floor((i + 1) * docks / places.length) > Math.floor(i * docks / places.length)) luck = 0; else luck++;
    });
    out.gold += sec.kind.credits; const d = sec.main.dangerLevel;
    // Cleared: today a set of finds; in the plan one of three to choose, the others are paid out.
    if (!plan) for (const [tier] of sec.kind.finds) out.finds.push(make(crate(r), tier, d, r));
    else { const best = sec.kind.finds[sec.kind.finds.length - 1][0], three = [0, 1, 2].map(() => make(any(r), best, d, r)).sort((a, b) => price(b) - price(a)); out.finds.push(three[0]); out.gold += price(three[1]) + price(three[2]); named(kind, luck, r, out); }
  }
  function run(kind, d, seed, plan, docks = 0) { const r = I.seedRng(seed * 7919 + d * 101 + kind.length * 13 + 7), out = { gold: 0, finds: [] }; setSeed(seed * 31 + d); if (PLACES[kind]) PLACES[kind](d, r, plan, out); else sector(kind, seed, r, plan, out, docks); return out; }
  return { PLAN, KNACKS, TIERS, run, price, mark, get knacked() { return knacked; } };
})();
globalThis.LOOT = LOOT;
