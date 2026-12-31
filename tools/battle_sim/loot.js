// Loot (backlog/v1.1.0-loot.md): what the game leaves behind, by its own functions and numbers (CONFIG.loot).
//   run.js loot [runs=300] [seed=0]    finds and gold of a run by kind of place and danger, gold an hour, time to the next ship, runs to a better ship's gear; exit 1 if they left the document
//   run.js finds [runs=300]            fights with and without the named finds (scenarios.js): what they give the hand, and that they give an idle ship nothing
const LOOT = (() => {
  const TIERS = ['normal', 'rare', 'unique', 'elite'], I = ForgeItemSystem, B = I.DB.bases, SELL = 0.7, pick = a => a[(rnd() * a.length) | 0];
  // ── what a place leaves behind: { gold, finds: [item] }; dice: the game's own ──
  const price = it => SELL * I.getItemValue(it), any = () => pick(Object.keys(B)), add = (out, l) => { out.gold += l.gold; out.finds.push(...l.finds); };
  const cache = (C, d, more) => ({ gold: Math.round(C.gold * dangerLootMult(d).credits), finds: Array.from({ length: C.finds }, () => GAME.rollFind(d, { good: true, ...more() })) });
  // The end of a place, as placeTaken: perhaps a named find, and a lamp more.
  const taken = (kind, out) => { const N = CONFIG.loot.named, it = GAME.rollNamed(N.chance[kind]); if (it) out.finds.push(it); GAME.state.lamps = Math.min(N.lamps, GAME.state.lamps + 1); };
  const box = (d, out) => add(out, cache(CONFIG.loot.outpost, d, () => ({ ilvl: d })));
  function squad(d, out, n = CONFIG.spawn.ships[d - 1]) { const g = ForgeFaction.generateGroup(pick(['pirate', 'vex', 'krag', 'nox']), { x: 0, y: 0 }, { rng: rnd, followerCount: n - 1, danger: d }); for (const a of [g.leader, ...g.followers].slice(0, n)) add(out, GAME.shipLoot(applyDangerToShip(a, d))); }
  // By kind of place, d: its danger.
  const PLACES = {
    squad, crate: (d, out) => add(out, GAME.crateLoot('crate', d)), wreck: (d, out) => add(out, GAME.crateLoot('wreck', d, GAME._encSkillBase())),
    outpost: (d, out) => { squad(d, out, 3 + (d >= 4) + (d >= 7)); box(d, out); taken('outpost', out); },
    site: (d, out) => { squad(d, out); add(out, cache(CONFIG.loot.site, d, () => ({ base: any() }))); taken(d >= 7 ? 'fortress' : 'site', out); },
    quiet: (d, out) => { squad(d, out); add(out, cache({ gold: SITE_PAY.find + SITE_PAY.thing, finds: 1 }, d, () => ({ base: any() }))); taken('quiet', out); },
  };
  // docks: how often the pilot was home on the way; the lamps went out there.
  function sector(kind, seed, out, docks) {
    const list = GAME.state.sectors.filter(q => q.kind.name === kind), sec = list[seed % list.length], places = [...sec.outer, sec.main], home = i => Math.floor(i * docks / places.length);
    places.forEach((o, i) => { for (const a of GAME._guardShips(o)) add(out, GAME.shipLoot(a)); box(o.dangerLevel, out); taken('outpost', out); if (i < places.length - 1 && home(i + 1) > home(i)) GAME.state.lamps = 0; });
    out.gold += sec.kind.credits; const d = sec.main.dangerLevel; const three = GAME.rollThree(sec.kind.find, d).sort((a, b) => price(b) - price(a)); out.finds.push(three[0]); out.gold += price(three[1]) + price(three[2]);   // the dearest is chosen
    const it = GAME.rollNamed(sec.kind.named); if (it) out.finds.push(it);
  }
  function run(kind, d, seed, docks = 0) { GAME.state.lamps = 0; const out = { gold: 0, finds: [] }; setSeed(seed * 7919 + d * 101 + kind.length * 13 + 7); if (PLACES[kind]) PLACES[kind](d, out); else sector(kind, seed, out, docks); return out; }
  return { TIERS, run, price };
})();
globalThis.LOOT = LOOT;
