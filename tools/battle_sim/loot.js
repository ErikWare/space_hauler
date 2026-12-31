// Loot (backlog/v1.1.0-loot.md): what the game leaves behind, by its own functions and numbers (CONFIG.loot), and what the document wants on top.
// What the game does not have yet is here and only here, in KNACKS; once it is built it is read from the game and leaves this file.
//   run.js loot [runs=300] [seed=0]    finds and gold of a run by kind of place and danger, gold an hour, time to the next ship, runs to a better ship's gear; exit 1 if they left the document
//   run.js finds [runs=300]            fights with and without the named finds (scenarios.js): what they give the hand, and that they give an idle ship nothing
const LOOT = (() => {
  const TIERS = ['normal', 'rare', 'unique', 'elite'], I = ForgeItemSystem, B = I.DB.bases, SELL = 0.7, pick = a => a[(rnd() * a.length) | 0];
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

  // ── what a place leaves behind: { gold, finds: [item] }; dice: the game's own ──
  const price = it => SELL * I.getItemValue(it), any = () => pick(Object.keys(B)), add = (out, l) => { out.gold += l.gold; out.finds.push(...l.finds); };
  const cache = (C, d, more) => ({ gold: Math.round(C.gold * dangerLootMult(d).credits), finds: Array.from({ length: C.finds }, () => GAME.rollFind(d, { good: true, ...more() })) });
  const box = (d, out) => add(out, cache(CONFIG.loot.outpost, d, () => ({ ilvl: d })));
  function squad(d, out, n = CONFIG.spawn.ships[d - 1]) { const g = ForgeFaction.generateGroup(pick(['pirate', 'vex', 'krag', 'nox']), { x: 0, y: 0 }, { rng: rnd, followerCount: n - 1, danger: d }); for (const a of [g.leader, ...g.followers].slice(0, n)) add(out, GAME.shipLoot(applyDangerToShip(a, d))); }
  // By kind of place, d: its danger.
  const PLACES = {
    squad, crate: (d, out) => add(out, GAME.crateLoot('crate', d)), wreck: (d, out) => add(out, GAME.crateLoot('wreck', d, GAME._encSkillBase())),
    outpost: (d, out) => { squad(d, out, 3 + (d >= 4) + (d >= 7)); box(d, out); },
    site: (d, out) => { squad(d, out); add(out, cache(CONFIG.loot.site, d, () => ({ base: any() }))); },
    quiet: (d, out) => { squad(d, out); add(out, cache({ gold: SITE_PAY.find + SITE_PAY.thing, finds: 1 }, d, () => ({ base: any() }))); },
  };
  function sector(kind, seed, out) {
    const list = GAME.state.sectors.filter(q => q.kind.name === kind), sec = list[seed % list.length];
    for (const o of [...sec.outer, sec.main]) { for (const a of GAME._guardShips(o)) add(out, GAME.shipLoot(a)); box(o.dangerLevel, out); }
    out.gold += sec.kind.credits; const d = sec.main.dangerLevel; for (const [tier] of sec.kind.finds) out.finds.push(GAME.rollFind(d, { tier, ilvl: d }));
  }
  function run(kind, d, seed) { const out = { gold: 0, finds: [] }; setSeed(seed * 7919 + d * 101 + kind.length * 13 + 7); if (PLACES[kind]) PLACES[kind](d, out); else sector(kind, seed, out); return out; }
  return { KNACKS, TIERS, run, price, mark, get knacked() { return knacked; } };
})();
globalThis.LOOT = LOOT;
