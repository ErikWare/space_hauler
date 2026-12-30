// Does every module, passive and affix do what it says? Each is measured in the game's own frames, with and without it:
//   KEYS    every attribute (base stat or affix) of the catalog: [how to measure, least gain as a factor]
//   SKILLS  every skill function                                 the same
// A catalog entry without a row here is a failure too, so a new module cannot arrive untested.
const MODULES = (() => {
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), cat = SPACE_HAULER_CATALOG;
  // A starter ship and quiet foes: they stand still and do not shoot unless the measure lets them.
  function stage(o = {}) {
    FIGHT.start({ ship: o.ship || 'vulture', tier: 'normal', danger: o.danger || 2, guns: o.guns || ['laser'], systems: [], enemies: o.enemies || [{ faction: 'pirate', danger: 2, count: 1, lead: 'rare', at: [o.far || 400, 0], asleep: true }] }, 'none', 5);
    const s = GAME.state, foe = s.aliens[0]; for (const a of s.aliens) { Object.assign(a.hp, { shield: 1e4, shieldMax: 1e4, armor: 1e4, armorMax: 1e4, hull: 1e4, hullMax: 1e4, shieldRegen: 0, armorRepair: 0 }); a.packRole = 'fighter'; a.scramble = false; a.r = 20; }
    if (o.item) { ForgeEquipment.equip(4, o.item); GAME._syncActiveShipSlots(); GAME.recomputeDerived(); for (const l of ['shield', 'armor', 'hull']) s.hp[l] = s.hp[l + 'Max']; s.fuel = s.fuelMax; }
    return { s, foe, on: () => { if (o.item && o.item.skill) ForgeEquipment.activateSkill(4); }, lock: () => { GAME.lockAlien(foe); s.aliens.forEach(a => a.state = 'IDLE'); run(0.6); } };
  }
  const run = (sec, each) => { for (let t = 0; t < sec; t += 1 / 60) { input.ax = input.ay = 0; if (each) each(); GAME.update(1 / 60); } };
  const hold = (s, sec, x, y) => run(sec, () => { input.ax = x; input.ay = y; });
  const dealt = foe => 3e4 - foe.hp.shield - foe.hp.armor - foe.hp.hull;
  // What the lock's gun does in a while; and the enemy's guns to us.
  const shoot = (st, sec = 20) => { st.lock(); ForgeEquipment.activateSkill(0); st.on(); run(sec, () => { st.s.vx = st.s.vy = 0; if (st.item && st.item.skill) st.on(); }); return st; };
  const hurt = (st, sec = 6, layer) => { const s = st.s; st.foe.state = 'COMBAT'; st.foe._fireCdMax = 300; if (layer !== 'shield') s.hp.shield = 0; if (layer === 'hull') s.hp.armor = 0; const h0 = s.hp.shield + s.hp.armor + s.hp.hull; st.lock(); st.foe.state = 'COMBAT'; run(sec, () => { s.hp._sinceHit = 0; st.on(); }); return h0 - s.hp.shield - s.hp.armor - s.hp.hull; };
  const D = f => i => f(stage({ item: i }).s);   // from the ship's numbers, where the game reads that number directly each frame

  const KEYS = {
    shield_cap_pct: [D(s => s.hp.shield), 1.05], armor_hp: [D(s => s.hp.armor), 1.01], armor_hp_pct: [D(s => s.hp.armor), 1.05], hull_hp: [D(s => s.hp.hull), 1.01], hull_hp_pct: [D(s => s.hp.hull), 1.05],
    shield_regen: [i => { const { s } = stage({ item: i }); s.hp.shield = 100; run(5); return s.hp.shield - 100; }, 1.02], shield_regen_pct: [i => { const { s } = stage({ item: i }); s.hp.shield = 100; run(5); return s.hp.shield - 100; }, 1.05],
    shield_delay_pct: [i => { const { s } = stage({ item: i }); s.hp.shield = 100; s.hp._sinceHit = 0; let t = 0; run(6, () => { if (s.hp.shield <= 100) t += 1 / 60; }); return 1 / t; }, 1.05],
    armor_repair: [i => { const { s } = stage({ item: i }); s.hp.armor = 100; run(5); return s.hp.armor; }, 1.02],
    shield_resist: [i => 1 / hurt(stage({ item: i }), 6, 'shield'), 1.03], armor_resist: [i => 1 / hurt(stage({ item: i }), 6, 'armor'), 1.03], hull_resist: [i => 1 / hurt(stage({ item: i }), 3, 'hull'), 1.03],
    damage_pct: [i => dealt(shoot(stage({ item: i })).foe), 1.05], rof_pct: [i => dealt(shoot(stage({ item: i, guns: ['cannon'] }), 90).foe), 1.05],
    // The farthest foe the gun still hits: a cannon outreaches the starter's scanner, a short gun does not.
    weapon_range_pct: [i => { let far = 0; for (let d = 500; d < 700; d += 10) if (dealt(shoot(stage({ item: i, far: d, guns: ['vex_disruptor'] }), 12).foe) > 0) far = d; return far; }, 1.05],
    scan_range_pct: [i => { let far = 0; for (let d = 800; d < 1300; d += 10) { const st = stage({ item: i, far: d }); st.lock(); if (ForgeCombat.isLocked()) far = d; } return far; }, 1.05],
    aoe_radius_pct: [i => { const st = stage({ guns: ['missile'], enemies: [0, 1, 2, 3, 4, 5].map(k => ({ faction: 'pirate', danger: 2, count: 1, lead: 'rare', at: [400, k * 45], asleep: true })) }); if (i) ForgeEquipment.getEquipped().slots[0].specials.push(...i.specials); shoot(st, 25); return st.s.aliens.filter(a => dealt(a) > 0).length; }, 1.1],
    fuel_eff_pct: [i => { const st = shoot(stage({ item: i })); return 1 / (st.s.fuelMax - st.s.fuel); }, 1.05], fuel_cap_pct: [D(s => s.fuel), 1.05],
    solar_regen: [i => { const { s } = stage({ item: i }); s.fuel = 0; let t = 0; run(20, () => { if (s.fuelOut || !t) t += 1 / 60; }); return 1 / t; }, 1.3],
    thrust_pct: [i => { const { s } = stage({ item: i }); hold(s, 2, -1, 0); return Math.hypot(s.vx, s.vy); }, 1.05],
    turn_pct: [i => { const { s } = stage({ item: i }); hold(s, 2, 0, 1); let t = 0; const v = s.vy; s.vy = v || 100; run(6, () => { if (s.vy > 0) { input.ay = -1; t += 1 / 60; } }); return 1 / t; }, 1.03],
    tractor_range_pct: [i => { const { s } = stage({ item: i }); let far = 0; for (let d = 400; d < 900; d += 10) { s.junk = [{ active: true, x: s.x + d, y: s.y, r: 10, vx: 0, vy: 0 }]; if (GAME.nearestGrabbable(s.derived.tractorRange)) far = d; } s.junk = []; return far; }, 1.05],
    tractor_str_pct: [i => { const { s } = stage({ item: i }); s.junk = [0, 1].map(k => ({ active: true, x: s.x + 60, y: s.y + 40 * k, r: 10, vx: 0, vy: 0, key: 'junk_can' })); s.tows = [{ arr: 'junk', i: 0 }, { arr: 'junk', i: 1 }]; const f = s.fuel; hold(s, 2, -1, 0); return 1 / (f - s.fuel); }, 1.005],
    tractor_slots_flat: [D(s => s.towsCap), 1.1], radio_range_pct: [D(s => s.derived.radioRange), 1.05],
    skill_amount_pct: [i => { const st = stage({ item: module('shield_regen_module', i) }); st.s.hp.shield = 10; st.s.hp._sinceHit = 0; st.on(); run(0.1); return st.s.hp.shield; }, 1.05],
    skill_cooldown_pct: [i => { const st = stage({ item: module('shield_regen_module', i) }); let n = 0, last = 0; st.on(); run(30, () => { const st = ForgeEquipment.getSkillState()[4]; if (st.cooldownRemaining > last) n++; last = st.cooldownRemaining; }); return n; }, 1.05],
    cargo_cap_pct: null,   // the hold is a number of the worlds (overworld.js CARGO): reported, not mended here
    skill_power: null, skill_duration: null,   // the skills below
  };

  const lost = (s, l) => s.hp[l + 'Max'] - s.hp[l];
  const SKILLS = {
    shield_regen: [i => { const st = stage({ item: i }); st.s.hp.shield = 200; st.s.hp._sinceHit = 0; st.on(); run(2); return st.s.hp.shield; }, 1.5],
    armor_repair: [i => { const st = stage({ item: i }); st.s.hp.armor = 200; st.on(); run(2); return st.s.hp.armor; }, 1.4],
    hull_repair: [i => { const st = stage({ item: i }); st.s.hp.hull = 200; st.on(); run(2); return st.s.hp.hull; }, 1.1],
    fuel_cell: [i => { const st = stage({ item: i }); st.s.fuel = 300; st.on(); run(1); st.on(); run(20); return st.s.fuel; }, 1.5],
    reactive_hardener: [i => 1 / hurt(stage({ item: i }), 4, 'shield'), 1.15],
    evade_boost: [i => 1 / hurt(stage({ item: i }), 3, 'shield'), 1.15],
    damage_control: [i => 1 / hurt(stage({ item: i }), 3, 'hull'), 1.3],
    afterburner: [i => { const st = stage({ item: i }); st.on(); hold(st.s, 2, -1, 0); return Math.hypot(st.s.vx, st.s.vy); }, 1.3],
    // An enemy that comes for us: how far it gets in the web's time.
    stasis_web: [i => { const st = stage({ item: i, far: 800 }); st.lock(); st.foe.state = 'APPROACH'; run(1); const x = st.foe.x, y = st.foe.y; st.on(); run(3); return 1 / near(st.foe, { x, y }); }, 1.3],
    emp_bomb: [i => 1 / hurt(stage({ item: i }), 5, 'shield'), 1.5],
    energy_neut: [i => 1 / hurt(stage({ item: i }), 5, 'shield'), 1.2],
    heavy_torpedo: [i => { const st = stage({ item: i }); st.lock(); st.on(); run(4); return 1 + dealt(st.foe); }, 100],
    cluster_bomb: [i => { const st = stage({ item: i, enemies: [0, 1, 2].map(k => ({ faction: 'pirate', danger: 2, count: 1, lead: 'rare', at: [400, k * 100], asleep: true })) }); st.lock(); st.on(); run(4); return 1 + st.s.aliens.filter(a => dealt(a) > 0).length; }, 4],
    target_painter: [i => { let n = 0; for (const d of [300, 500, 700]) { const st = stage({ item: i, far: d, guns: ['cannon', 'cannon'] }); st.lock(); ForgeEquipment.activateSkill(0); ForgeEquipment.activateSkill(1); run(80, () => { st.s.vx = st.s.vy = 0; st.foe.vy = 260; st.on(); }); n += dealt(st.foe); } return n; }, 1.05],
    overload_pulse: [i => { const st = stage({ item: i }); st.lock(); ForgeEquipment.activateSkill(0); st.on(); run(3.4); return dealt(st.foe); }, 1.2],
    shield_vamp: [i => { const st = stage({ item: i }); st.s.hp.shield = 200; st.s.hp._sinceHit = 0; st.lock(); st.on(); run(1); return st.s.hp.shield + dealt(st.foe); }, 2],
    armor_vamp: [i => { const st = stage({ item: i }); st.s.hp.armor = 200; st.lock(); st.on(); run(1); return st.s.hp.armor + dealt(st.foe); }, 1.8],
    // Five enemy torpedoes and a missile boat: what still arrives.
    point_defense: [i => { const st = stage({ item: i }); st.on(); let k = 0, t = 0; run(16, () => { t += 1 / 60; if (k < 5 && t > k * 3) { k++; st.s.skillShots.push({ kind: 'heavy_torpedo', hostile: true, x: st.s.x + 900, y: st.s.y, target: st.s, targetId: 'player', speed: 340, dmgShield: 180, dmgArmor: 180, dmgHull: 180 }); } st.s.hp._sinceHit = 0; }); return 1 / (1 + lost(st.s, 'shield')); }, 5],
  };
  const module = (base, extra) => { const it = ForgeItemSystem.generateItem(base, 'normal', { ilvl: 1, rng: ForgeItemSystem.seedRng(3) }); if (extra) it.specials = extra.specials; return it; };

  function check(say) {
    const gain = (f, item) => { const a = f(null), b = f(item); return b / a; };
    // An item of an older save: the numbers of its day, its own rolls. In the rack it works by today's catalog and keeps the rolls.
    const old = ForgeItemSystem.generateItem('shield_vampire', 'elite', { ilvl: 9, rng: ForgeItemSystem.seedRng(8) }), rolls = JSON.stringify([old.id, old.name, old.tier, old.specials, old.quality.map(q => q.pct)]), now = JSON.stringify([old.skill, old.base_stats]);
    old.skill = { skill_fn: 'shield_vamp', cooldown_ms: 7000, drain_pct: 40, fuel_cost: 40, once: true, needs_lock: true }; old.base_stats = { skill_power: 40 }; stage({ item: old }); ForgeEquipment.equip(4, old);
    say(JSON.stringify([old.skill, old.base_stats]) === now && JSON.stringify([old.id, old.name, old.tier, old.specials, old.quality.map(q => q.pct)]) === rolls, 'an item of an older save is mended in the rack and keeps its rolls');
    for (const key in cat.attributes) {
      if (!(key in KEYS)) { say(false, 'affix ' + key + ': no measure'); continue; } if (!KEYS[key]) continue;
      const [f, want] = KEYS[key], r = cat.attributes[key].range.unique, item = { id: 't', base: 'test', cat: 'utility', tier: 'unique', name: 'Test', base_stats: {}, specials: [{ key, val: r[1] }] }, g = gain(f, item);
      say(g >= want, 'affix ' + key + ' ' + r[1] + ': x' + g.toFixed(2) + (g >= want ? '' : ', wanted x' + want));
    }
    for (const base in cat.bases) {
      const b = cat.bases[base];
      for (const key of Object.keys(b.stats || {})) if (!(key in KEYS)) say(false, base + ': no measure for ' + key);
      if (b.weapon) { const st = shoot(stage({ far: 400, guns: [base] })); say(dealt(st.foe) > 0, base + ': ' + dealt(st.foe).toFixed(0) + ' damage in 20 s, fuel ' + (st.s.fuelMax - st.s.fuel).toFixed(0)); }
      if (!b.skill) continue; const row = SKILLS[b.skill.skill_fn]; if (!row) { say(false, base + ': skill ' + b.skill.skill_fn + ' has no measure'); continue; }
      const g = gain(row[0], module(base)); say(g >= row[1], base + ': x' + g.toFixed(2) + (g >= row[1] ? '' : ', wanted x' + row[1]));
    }
  }
  return { check };
})();
globalThis.MODULES = MODULES;
