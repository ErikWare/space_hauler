/*=== HARNESS:NPC_TRADERS ====================================================*/
// Civilian traffic: traders / haulers / miners / tugs on one-way legs between
// stations and outposts. Arriving at the destination docks them out of the
// sim (no U-turn). A fleet undocks every ~30s while under the cap. Pirates
// near a route may raid; the player can pirate them too. Flat hp/shield.
const NPC_TRADERS = {
  // Thousands of GHOSTS (progress on a leg). Full hulls/escorts/HP hydrate
  // only inside streamR of the player — that is the on-screen superhighway.
  countMin: 480, countMax: 720,
  spawnEvery: 12,
  fleetMin: 2, fleetMax: 5,
  streamR: 8000,
  streamExitR: 11000,
  hydrateMax: 40,
  hydratePerFrame: 6,
  speed: 60,
  hp: 60, shield: 40,
  creditsMin: 50, creditsMax: 200,
  cargoTypes: ["copper", "silver", "gold", "platinum", "titanium", "hematite"],
  pirateRange: 400,
  pirateChance: 0.05,
  raidRange: 500, raidEvery: 1.2,
  alertRange: 1200,
  saveBonus: 80,
  saveBonusTug: 180,
  saveBonusElite: 280,
  repPenalty: -10,
  hpBarRange: 800,
  flashT: 0.5,
  raidNear: 1800,
};
const NPC_KINDS = {
  trader: { art: "npc_trader", hp: 70,  shield: 40,  speed: 72, credits: [40, 140], cargoN: [1, 2], size: 26, heat: 0.7, w: 0.34 },
  hauler: { art: "npc_hauler", hp: 150, shield: 70,  speed: 48, credits: [90, 240], cargoN: [2, 4], size: 36, heat: 1.1, w: 0.30 },
  miner:  { art: "npc_miner",  hp: 100, shield: 35,  speed: 54, credits: [30, 110], cargoN: [2, 4], size: 30, heat: 0.6, w: 0.24 },
  tug:    { art: "npc_tug",    hp: 280, shield: 170, speed: 40, credits: [220, 520], cargoN: [2, 3], size: 46, heat: 1.7, w: 0.12, escorts: 2, eliteEscorts: 6, eliteChance: 0.22 },
};
// How far from a station or an outpost, in units, a ship leaves its line for the landing pad. Half the model's width and the
// 60 units PLACES looks beyond the screen: whoever is that near and on screen has the model there too, so nothing jumps.
const PAD_R = { station: 340, outpost: 145 };
const AT = { x: 0.5, y: 0.5, a: 0.5 }, LEG = { x: 0.5, y: 0.5, R: 0.5, left: 0.5, way: 1, dx: 0.5, dy: 0.5 };   // what traderAt and _padLeg give, one object each
const ESCORT_KIT = ["laser", "laser"];   // what the tugs' escort drones carry on their mounts
const PIRACY = {
  maxStars: 5,
  decayDelay: 14,
  decayPerSec: 0.07,
  finePerStar: 160,
  maxFine: 1100,
  waveEvery: 16,
  maxResponse: 8,
};

Object.assign(GAME, {
  _npcRand(rng) { return rng ? rng() : rnd(); },
  _pickNpcKind(rng) {
    let r = this._npcRand(rng), acc = 0;
    for (const k of Object.keys(NPC_KINDS)) {
      acc += NPC_KINDS[k].w;
      if (r < acc) return k;
    }
    return "trader";
  },
  _npcRouteCatalog() {
    if (this._npcRoutesCached && this._npcRoutesCached.length) return this._npcRoutesCached;
    const stations = ForgeWorld.getStations();
    const posts = (this.state.outposts || []).filter(o => o && o.owner !== "pirate");
    const stPt = (st) => ({ id: "st" + st.id, x: st.pos.x, y: st.pos.y, kind: "station" });
    const opPt = (o) => ({ id: o.id, x: o.x, y: o.y, kind: "outpost" });
    const routes = [];
    for (let i = 0; i < stations.length; i++) {
      const a = stations[i];
      const others = stations.filter(b => b !== a)
        .map(b => ({ b, d: Math.hypot(b.pos.x - a.pos.x, b.pos.y - a.pos.y) }))
        .sort((p, q) => p.d - q.d);
      const n = Math.min(5, others.length);
      for (let k = 0; k < n; k++)
        routes.push({ from: stPt(a), to: stPt(others[k].b), w: k === 0 ? 2.4 : k === 1 ? 1.8 : 1.1 });
    }
    for (let i = 0; i < posts.length; i++) {
      const o = posts[i];
      let nearest = stations[0], nd = Infinity;
      for (let s = 0; s < stations.length; s++) {
        const st = stations[s];
        const d = Math.hypot(st.pos.x - o.x, st.pos.y - o.y);
        if (d < nd) { nd = d; nearest = st; }
      }
      if (!nearest) continue;
      routes.push({ from: opPt(o), to: stPt(nearest), w: 0.22 });
      routes.push({ from: stPt(nearest), to: opPt(o), w: 0.22 });
    }
    this._npcRoutesCached = routes;
    return routes;
  },
  _npcRoutePair(rng) {
    const routes = this._npcRouteCatalog();
    if (!routes.length) {
      const stations = ForgeWorld.getStations();
      const a = stations[0], b = stations[1] || stations[0];
      const stPt = (st) => ({ id: "st" + st.id, x: st.pos.x, y: st.pos.y, kind: "station" });
      return { from: stPt(a), to: stPt(b) };
    }
    let total = 0;
    for (let i = 0; i < routes.length; i++) total += routes[i].w;
    let r = this._npcRand(rng) * total;
    for (let i = 0; i < routes.length; i++) {
      r -= routes[i].w;
      if (r <= 0) return { from: routes[i].from, to: routes[i].to };
    }
    const last = routes[routes.length - 1];
    return { from: last.from, to: last.to };
  },
  _spawnCivilian(kind, at, opts) {
    const s = this.state, spec = NPC_KINDS[kind] || NPC_KINDS.trader;
    opts = opts || {};
    const rng = opts.rng;
    const route = opts.route || this._npcRoutePair(rng);
    const nc = spec.cargoN[0] + ((this._npcRand(rng) * (spec.cargoN[1] - spec.cargoN[0] + 1)) | 0);
    const ores = kind === "miner"
      ? ["copper", "hematite", "titanium", "silver"]
      : NPC_TRADERS.cargoTypes;
    const cargo = [];
    for (let i = 0; i < nc; i++) cargo.push(ores[(this._npcRand(rng) * ores.length) | 0]);
    const t = {
      id: this._nextTraderId++, type: "trader", kind,
      fromId: route.from.id, toId: route.to.id,
      fromX: route.from.x, fromY: route.from.y, toX: route.to.x, toY: route.to.y,
      x: 0, y: 0, vx: 0, vy: 0, progress: opts.progress != null ? opts.progress : this._npcRand(rng) * 0.85,
      hp: spec.hp, maxHp: spec.hp, shield: spec.shield, maxShield: spec.shield,
      credits: spec.credits[0] + ((this._npcRand(rng) * (spec.credits[1] - spec.credits[0] + 1)) | 0),
      cargo, speed: spec.speed, size: spec.size, art: spec.art,
      dead: false, underAttackT: 0, flashT: 0, parentId: null, distress: !!opts.distress,
      lane: (this._npcRand(rng) - 0.5) * 140,
      hydrated: false, noEscorts: !!opts.noEscorts,
      elite: kind === "tug" && this._npcRand(rng) < (spec.eliteChance || 0),
    };
    if (t.elite) { t.hp = t.maxHp = 420; t.shield = t.maxShield = 240; t.size = 52; t.speed = 36; }
    if (at) { t.x = at.x; t.y = at.y; t.fromX = at.x; t.fromY = at.y; t.progress = 0; }
    this._traderSyncPos(t);
    if (at) { t.x = at.x; t.y = at.y; }
    s.npcTraders.push(t);
    if (opts.hydrate) this._hydrateNpc(t);
    return t;
  },
  initNpcTraders(s) {
    s = s || this.state;
    s.npcTraders = [];
    s.piracyHeat = 0; s.piracyHeatT = 0; s._piracyWaveT = 0;
    this._nextTraderId = 1;
    this._npcRoutesCached = null;
    // Dedicated stream so civilian density does not shift world/politics rng.
    const rng = (typeof ForgeItemSystem !== "undefined" && ForgeItemSystem.seedRng)
      ? ForgeItemSystem.seedRng(0x4E5043) : null;
    const extra = NPC_TRADERS.countMin + ((this._npcRand(rng) * (NPC_TRADERS.countMax - NPC_TRADERS.countMin + 1)) | 0);
    const kinds = Object.keys(NPC_KINDS);
    for (const k of kinds) this._spawnCivilian(k, null, { rng });
    for (let i = kinds.length; i < extra; i++) this._spawnCivilian(this._pickNpcKind(rng), null, { rng });
    s._npcSpawnT = NPC_TRADERS.spawnEvery * 0.35;
    s._npcHydrated = 0;
    return s.npcTraders;
  },

  _traderSyncPos(t) {
    const dx = t.toX - t.fromX, dy = t.toY - t.fromY;
    const d = Math.hypot(dx, dy) || 1;
    t.x = t.fromX + dx * t.progress;
    t.y = t.fromY + dy * t.progress;
    const lane = t.lane || 0;
    if (lane) { t.x += -dy / d * lane; t.y += dx / d * lane; }
    t.vx = dx / d * t.speed;
    t.vy = dy / d * t.speed;
  },
  // The place at the end of t's leg that it is near enough to for its pad: x, y, the units t still has to it, the radius R
  // in which ships leave their line, and way, 1 when t comes from there and -1 when it goes there. Null when neither is near.
  _padLeg(t) {
    const out = t.progress < 0.5, dx = t.toX - t.fromX, dy = t.toY - t.fromY, d = Math.sqrt(dx * dx + dy * dy) || 1;
    LEG.R = (out ? t.fromId : t.toId).startsWith("st") ? PAD_R.station : PAD_R.outpost; LEG.left = (out ? t.progress : 1 - t.progress) * d; if (LEG.left >= LEG.R) return null;
    LEG.x = out ? t.fromX : t.toX; LEG.y = out ? t.fromY : t.toY; LEG.way = out ? 1 : -1; LEG.dx = dx / d; LEG.dy = dy / d; return LEG;
  },
  // t.swing, 0..1: how far t follows the pad line. Not in a fight, not when picked out, and not without a model to land on.
  _tickSwing(t, lead, dt) {
    const s = this.state, leg = this._padLeg(lead); if (!leg) { t.swing = 1; return; }   // where the pad line begins it is t's own line
    const talk = s._hailThink || s._hailTalk, busy = t.hostile || lead.hostile || t.underAttackT > 0 || lead.underAttackT > 0 || s.hailMode ||
      s.pirateTargetId === t.id || ForgeCombat.getLock().targetId === t.id || talk && talk.key === this._hailKey(t) || !PLACES.pad(leg.x, leg.y);
    t.swing = clamp((t.swing || 0) + (busy ? -2 : 2) * dt, 0, 1);
  },
  // Where t is on screen, and its angle, for drawing it and for tapping on it: on its line, but near a place that shows a
  // landing pad it flies straight between pad and line, slower the nearer it is to the pad. Escorts keep their places beside
  // their ship. Where t is in the game does not change. One object for all: use it before the next call.
  traderAt(t) {
    const c = this.state.cam, z = c.zoom, W = CONFIG.W / 2, H = CONFIG.H / 2;
    AT.x = (t.x - c.x) * z + W; AT.y = (t.y - c.y) * z + H; AT.a = Math.atan2(t.vy, t.vx); if (!t.swing) return AT;
    const lead = t.parentId && this._npcById.get(t.parentId) || t, leg = this._padLeg(lead), pad = leg && PLACES.pad(leg.x, leg.y); if (!pad) return AT;
    // gate: where the ship leaves its line, or joins it, on its own lane
    const u = 1 - leg.left / leg.R, f = u + u * u - u * u * u, lane = lead.lane || 0, out = leg.way * leg.R;
    const gx = (leg.x + leg.dx * out - leg.dy * lane - c.x) * z + W, gy = (leg.y + leg.dy * out + leg.dx * lane - c.y) * z + H;
    AT.x += (gx + (pad.x - gx) * f - (lead.x - c.x) * z - W) * t.swing; AT.y += (gy + (pad.y - gy) * f - (lead.y - c.y) * z - H) * t.swing;
    if (t.swing > 0.5) AT.a = Math.atan2((gy - pad.y) * leg.way, (gx - pad.x) * leg.way);
    return AT;
  },
  _civCount(list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.dead && t.kind !== "escort") n++;
    }
    return n;
  },
  _dockNpc(t, list) {
    if (!t || t.dead) return;
    if (t.kind === "escort" || t.distress) {
      t.dead = true; t.hp = 0; t.flashT = 0;
      return;
    }
    this._dehydrateNpc(t, list);
    this._recycleNpc(t);
  },
  _recycleNpc(t) {
    const arrived = { id: t.toId, x: t.toX, y: t.toY, kind: t.toId.indexOf("st") === 0 ? "station" : "outpost" };
    const routes = this._npcRouteCatalog();
    let next = null;
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      if (r.from.id === arrived.id && r.to.id !== arrived.id && r.to.id !== t.fromId) { next = r; break; }
    }
    if (!next) {
      for (let i = 0; i < routes.length; i++) {
        if (routes[i].from.id === arrived.id && routes[i].to.id !== arrived.id) { next = routes[i]; break; }
      }
    }
    if (!next) next = this._npcRoutePair();
    t.fromId = arrived.id; t.fromX = arrived.x; t.fromY = arrived.y;
    t.toId = next.to.id; t.toX = next.to.x; t.toY = next.to.y;
    t.progress = 0; t.dead = false; t.flashT = 0; t.underAttackT = 0;
    t.hydrated = false;
    const spec = NPC_KINDS[t.kind] || NPC_KINDS.trader;
    t.hp = t.maxHp = t.elite ? 420 : spec.hp;
    t.shield = t.maxShield = t.elite ? 240 : spec.shield;
    this._traderSyncPos(t);
  },
  _hydrateNpc(t, force) {
    if (!t || t.dead || t.kind === "escort" || t.hydrated) return;
    const s = this.state;
    const d2 = (t.x - s.x) * (t.x - s.x) + (t.y - s.y) * (t.y - s.y);
    if (!force && (s._npcHydrated || 0) >= NPC_TRADERS.hydrateMax && !t.distress && !t.hostile && d2 > 1.6e7) return;
    if (!force && !t.distress && !t.hostile && (s._npcHydrateLeft || 0) <= 0) return;
    if (!force && s._npcHydrateLeft > 0) s._npcHydrateLeft--;
    t.hydrated = true;
    s._npcHydrated = (s._npcHydrated || 0) + 1;
    const spec = NPC_KINDS[t.kind];
    if (!spec || t.noEscorts) return;
    let n = spec.escorts || 0;
    if (t.elite) n = spec.eliteEscorts || n;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      s.npcTraders.push({
        id: this._nextTraderId++, type: "trader", kind: "escort",
        fromId: t.fromId, toId: t.toId, fromX: t.fromX, fromY: t.fromY, toX: t.toX, toY: t.toY,
        x: t.x, y: t.y, vx: t.vx, vy: t.vy, progress: t.progress,
        hp: t.elite ? 70 : 45, maxHp: t.elite ? 70 : 45, shield: t.elite ? 40 : 25, maxShield: t.elite ? 40 : 25,
        credits: 20, cargo: [], speed: t.speed + 8, size: 16, art: "drone_t1", model: "drone_attack_t1", loadout: ESCORT_KIT,
        dead: false, underAttackT: 0, flashT: 0, parentId: t.id, escortIdx: i, hydrated: true,
      });
    }
  },
  _dehydrateNpc(t, list) {
    if (!t || !t.hydrated) return;
    t.hydrated = false;
    const s = this.state;
    s._npcHydrated = Math.max(0, (s._npcHydrated || 1) - 1);
    list = list || s.npcTraders;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.parentId === t.id) list.splice(i, 1);
    }
  },

  updateNpcTraders(dt, sArg) {
    const s = sArg || this.state;
    if (!s || !s.npcTraders) return;
    const list = s.npcTraders;
    const byId = this._npcById || (this._npcById = new Map());
    const near = this._npcNear || (this._npcNear = []);
    byId.clear(); near.length = 0;
    const px = s.x, py = s.y;
    const in2 = NPC_TRADERS.streamR * NPC_TRADERS.streamR;
    const out2 = NPC_TRADERS.streamExitR * NPC_TRADERS.streamExitR;
    s._npcHydrateLeft = NPC_TRADERS.hydratePerFrame;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.dead && t.kind !== "escort") byId.set(t.id, t);
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i];
      if (t.dead) { t.flashT -= dt; if (t.flashT <= 0) list.splice(i, 1); continue; }

      const dist = this.dist(t.fromX, t.fromY, t.toX, t.toY) || 1;
      t.progress += dt * t.speed / dist;
      const p = t.parentId ? byId.get(t.parentId) : null;
      this._tickSwing(t, p || t, dt);
      if (t.kind === "escort" && t.parentId) {
        if (t.hostile || (p && p.hostile)) {
          this._tickHostileEscort(t, dt, s);
          continue;
        }
        if (p && !p.dead && p.hydrated) {
          const a = Math.atan2(p.vy, p.vx) + (t.escortIdx ? 1.2 : -1.2);
          t.x = p.x + Math.cos(a) * (p.elite ? 90 : 70);
          t.y = p.y + Math.sin(a) * (p.elite ? 90 : 70);
          t.vx = p.vx; t.vy = p.vy;
          t.progress = p.progress;
        } else {
          t.dead = true; t.flashT = 0; list.splice(i, 1);
        }
        continue;
      }
      if (t.progress >= 1) {
        this._dockNpc(t, list);
        if (t.dead && t.flashT <= 0) { list.splice(i, 1); continue; }
      }
      this._traderSyncPos(t);
      const ddx = t.x - px, ddy = t.y - py, d2 = ddx * ddx + ddy * ddy;
      if (d2 <= in2) {
        this._hydrateNpc(t);
        if (t.hydrated) near.push(t);
      } else if (t.hydrated && d2 > out2 && t.underAttackT <= 0 && !t.hostile)
        this._dehydrateNpc(t, list);
      if (t.hydrated) {
        t.underAttackT = Math.max(0, t.underAttackT - dt);
        if (t.underAttackT <= 0 && t.shield < t.maxShield)
          t.shield = Math.min(t.maxShield, t.shield + 3 * dt);
        if (t._combatHp) {
          t.shield = t._combatHp.shield;
          t.hp = t._combatHp.hull;
          if (t.hp <= 0) this._killTrader(t, true);
        }
        if (t.hostile && !t.dead) this._tickHostileCivilian(t, dt, s);
      }
    }
    this._tickTraderRaids(dt, s, byId, near);
    this._refillNpcTraffic(dt, s);
    this.updatePiracyHeat(dt, s);
  },
  _tickTraderRaids(dt, s, byId, near) {
    const aliens = s.aliens;
    if (!aliens || !aliens.length) return;
    const near2 = NPC_TRADERS.raidNear * NPC_TRADERS.raidNear;
    const px = s.x, py = s.y;
    const prey = near && near.length ? near : null;
    for (let i = 0; i < aliens.length; i++) {
      const al = aliens[i];
      if (al.state === "DEAD") continue;
      if (al._raidTraderId != null) {
        const t = byId.get(al._raidTraderId);
        if (!t || t.dead) { al._raidTraderId = null; continue; }
        if (!t.hydrated) this._hydrateNpc(t);
        if (!al.aggro && !al._warpIn) {
          const dd = this.dist(al.x, al.y, t.x, t.y) || 1;
          const spd = al.maxSpeed || al.speed || 90;
          al.vx = (t.x - al.x) / dd * spd;
          al.vy = (t.y - al.y) / dd * spd;
          al.x += al.vx * dt; al.y += al.vy * dt;
          const pdx = px - al.x, pdy = py - al.y;
          if (pdx * pdx + pdy * pdy < 810000) { al.aggro = true; al.state = "ALERT"; }
        }
        al._raidCd = (al._raidCd || 0) - dt;
        if (al._raidCd <= 0 && this.dist(al.x, al.y, t.x, t.y) < NPC_TRADERS.raidRange) {
          al._raidCd = NPC_TRADERS.raidEvery;
          this._damageTrader(t, al.weaponDmg || 8, false);
        }
        continue;
      }
      if (al.aggro || !prey) continue;
      const adx = al.x - px, ady = al.y - py;
      if (adx * adx + ady * ady > near2) continue;
      if (rnd() >= NPC_TRADERS.pirateChance * dt) continue;
      let best = null, bd = NPC_TRADERS.pirateRange;
      for (let k = 0; k < prey.length; k++) {
        const t = prey[k];
        const d = this.dist(al.x, al.y, t.x, t.y);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) { al._raidTraderId = best.id; al._raidCd = 0; }
    }
  },
  _refillNpcTraffic(dt, s) {
    s._npcSpawnT = (s._npcSpawnT || 0) - dt;
    if (s._npcSpawnT > 0) return;
    s._npcSpawnT = NPC_TRADERS.spawnEvery;
    const civs = this._civCount(s.npcTraders);
    if (civs >= NPC_TRADERS.countMax) return;
    let n = NPC_TRADERS.fleetMin + ((rnd() * (NPC_TRADERS.fleetMax - NPC_TRADERS.fleetMin + 1)) | 0);
    if (civs < NPC_TRADERS.countMin) n = Math.max(n, Math.min(NPC_TRADERS.fleetMax, NPC_TRADERS.countMin - civs));
    n = Math.min(n, NPC_TRADERS.countMax - civs);
    const route = this._npcRoutePair();
    for (let i = 0; i < n; i++)
      this._spawnCivilian(this._pickNpcKind(), null, { progress: i * 0.04, route });
  },

  // shield soaks first, overflow hits hp — ForgeCombat.applyDamage pattern on
  // the flat drone-style struct.
  _damageTrader(t, dmg, byPlayer) {
    if (!t || t.dead) return;
    const soak = Math.min(t.shield, dmg);
    t.shield -= soak; t.hp -= dmg - soak;
    t.underAttackT = 6;
    if (t._combatHp) { t._combatHp.shield = t.shield; t._combatHp.hull = t.hp; }
    burst(t.x, t.y, "#e8edf4", 4);
    if (byPlayer) this._provokeTrader(t);
    if (t.hp <= 0) this._killTrader(t, byPlayer);
  },
  attackTrader(t, dmg) {
    if (!t || t.dead) return false;
    this._damageTrader(t, dmg, true);
    return t.dead;
  },
  _provokeTrader(t) {
    if (!t || t.dead) return;
    t.hostile = true;
    if (t.namedId) return;
    this._hydrateNpc(t, true);
    t.underAttackT = Math.max(t.underAttackT || 0, 8);
    const s = this.state;
    for (let i = 0; i < (s.npcTraders || []).length; i++) {
      const e = s.npcTraders[i];
      if (e.parentId === t.id) e.hostile = true;
    }
  },
  wrapTrader(t) {
    if (!t || t.dead) return null;
    if (!t._combatHp)
      t._combatHp = { shield: t.shield, armor: 0, hull: t.hp, shieldMax: t.maxShield, armorMax: 0, hullMax: t.maxHp, res: {} };
    else { t._combatHp.shield = t.shield; t._combatHp.hull = t.hp; }
    return {
      id: t.id, kind: "trader", _trader: t, x: t.x, y: t.y, r: t.size || 20,
      name: t.elite ? "Elite Tug" : (t.kind || "trader"),
      hp: t._combatHp,
    };
  },
  lockTrader(t) {
    const s = this.state;
    if (!t || t.dead) return false;
    if (!t.namedId) this._hydrateNpc(t, true);
    const wrap = this.wrapTrader(t);
    const ok = ForgeCombat.lockOn(wrap, { x: s.x, y: s.y, scanRange: s.derived.scanRange });
    if (ok) {
      s.pirateTargetId = t.id;
      sfx("grab"); toast("⚠ locking civilian — piracy!", "#ff9a3c");
    } else toast("target out of scan range");
    return ok;
  },
  fireAtTrader(wrap, w, slot) {
    const s = this.state;
    const t = wrap && wrap._trader;
    if (!t || t.dead) { ForgeCombat.clearLock(); return; }
    const live = this.wrapTrader(t);
    live.x = t.x; live.y = t.y;
    const weapRange = (w.weapon.range || 800) * (1 + (s.derived.weaponRange || 0) / 100) * this.wpnRangeMult(w.weapon.type);
    if (Math.hypot(t.x - s.x, t.y - s.y) > weapRange) { s._outOfRange = 60; return; }
    s._outOfRange = 0;
    const shipState = {
      x: s.x, y: s.y, vx: s.vx, vy: s.vy,
      weaponDmg: s.derived.weaponDmg * this.territoryDamageMult(s.x, s.y),
      fireRate: s.derived.fireRate, fuel: s.fuel, fuelCostK: s.derived.fuelCostK, transversal: true,
    };
    this.applyWpnMods(shipState, w.weapon.type);
    const preShield = live.hp.shield;
    const res = ForgeCombat.fireWeapon(w, live, [], shipState);
    if (res.ok) {
      AUDIO.play("shoot");
      s.fuel = shipState.fuel;
      if (slot != null) this._setWeaponCd(slot, ForgeCombat.weaponCooldownMs(w, shipState));
      this._onWeaponFired(w.weapon.type);
      t.shield = live.hp.shield; t.hp = live.hp.hull;
      t.underAttackT = 6;
      if (this.hailQuestShot) this.hailQuestShot(t);
      this._provokeTrader(t);
      if (res.hit && !res.deferred) {
        AUDIO.play(preShield > 0 ? "hit_shield" : "hit_armor");
        const tag = res.crit ? "CRIT " + res.damage : res.glancing ? "graze " + res.damage : "-" + res.damage;
        toast(tag, res.crit ? "#ffd27a" : res.glancing ? "#9aa7b8" : "#ff8f6b");
        burst(t.x, t.y, preShield > 0 ? "#7df9ff" : "#ffb020", 6);
      }
      if (t.hp <= 0) this._killTrader(t, true);
    } else if (res.reason === "insufficient fuel") toast("no fuel to fire");
  },
  _tickHostileCivilian(t, dt, s) {
    t._gunCd = (t._gunCd || 0) - dt;
    const d = this.dist(s.x, s.y, t.x, t.y);
    if (d < 520 && t._gunCd <= 0 && !s.dead && !s.docked) {
      t._gunCd = t.kind === "tug" ? 0.85 : 1.15;
      const dmg = t.elite ? 14 : t.kind === "tug" ? 10 : 6;
      this.damageShip(dmg);
      burst(s.x, s.y, "#ff8a3c", 5);
      if (this.pushCombatFx)
        this.pushCombatFx({ kind: "beam", x: t.x, y: t.y, x1: s.x, y1: s.y, color: "#ff8a3c", life: 0.18 });
    }
  },
  _tickHostileEscort(e, dt, s) {
    const dd = this.dist(e.x, e.y, s.x, s.y) || 1;
    const spd = e.speed || 90;
    e.vx = (s.x - e.x) / dd * spd;
    e.vy = (s.y - e.y) / dd * spd;
    e.x += e.vx * dt; e.y += e.vy * dt;
    e._gunCd = (e._gunCd || 0) - dt;
    if (dd < 380 && e._gunCd <= 0 && !s.dead && !s.docked) {
      e._gunCd = 0.7;
      this.damageShip(5);
      burst(s.x, s.y, "#ffb040", 4);
      if (this.pushCombatFx)
        this.pushCombatFx({ kind: "beam", x: e.x, y: e.y, x1: s.x, y1: s.y, color: "#ffb040", life: 0.14 });
    }
  },

  _killTrader(t, byPlayer) {
    if (t.dead) return;
    t.dead = true; t.hp = 0; t.flashT = NPC_TRADERS.flashT;
    const s = this.state;
    burst(t.x, t.y, "#e8edf4", 18); burst(t.x, t.y, "#ffd24a", 10); sfx("boom");
    s.loot.push({ x: t.x, y: t.y, vx: (rnd() - 0.5) * 20, vy: (rnd() - 0.5) * 20, credits: t.credits || 0, t: 0 });
    for (const type of (t.cargo || []))
      s.loot.push({ x: t.x + (rnd() - 0.5) * 60, y: t.y + (rnd() - 0.5) * 60,
                    vx: (rnd() - 0.5) * 20, vy: (rnd() - 0.5) * 20, ore: type, t: 0 });
    if (byPlayer) this._spillKindLoot(t);
    for (const al of s.aliens) if (al._raidTraderId === t.id) al._raidTraderId = null;
    if (s.pirateTargetId === t.id) s.pirateTargetId = null;
    if (ForgeCombat.getLock && ForgeCombat.getLock().targetId === t.id) ForgeCombat.clearLock();
    if (byPlayer) {
      this.addPiracyHeat(t);
      const near = this.nearestStationInfo();
      if (near.station) {
        ForgeNPC.updateReputation(near.station.id, "custom", NPC_TRADERS.repPenalty);
        near.station.reputation = ForgeNPC.getReputation(near.station.id);
        toast(`Pirate! Rep ${NPC_TRADERS.repPenalty} at ${near.station.name}`, "#ff5060");
      }
      sfx("warn");
    } else {
      toast(this.dist(s.x, s.y, t.x, t.y) < NPC_TRADERS.alertRange
        ? "TRADER LOST ON YOUR WATCH — PIRATES WIN"
        : "NPC TRADER DESTROYED — PIRATES WIN", "#ff9a3c");
    }
  },

  // "save the convoy": last raider down while the hurt trader still lives and
  // the player is close enough to have fought for it → bonus. player.js
  // onAlienKilled calls this for every alien death.
  onTraderRaiderKilled(al) {
    if (al._raidTraderId == null) return;
    const s = this.state, t = (s.npcTraders || []).find(x => x.id === al._raidTraderId);
    al._raidTraderId = null;
    if (!t || t.dead) return;
    if (this.dist(s.x, s.y, t.x, t.y) > NPC_TRADERS.alertRange) return;
    if (t.hp >= t.maxHp && t.shield >= t.maxShield) return;
    if (s.aliens.some(a => a.state !== "DEAD" && a._raidTraderId === t.id)) return;
    const bonus = t.elite ? NPC_TRADERS.saveBonusElite : (t.kind === "tug" ? NPC_TRADERS.saveBonusTug : NPC_TRADERS.saveBonus);
    s.credits += bonus;
    GAME.addXpFromCredits(bonus);
    toast(`CONVOY SAVED! +${bonus}cr`, "#7bd88f"); sfx("sell");
    this.checkWin();
  },

  _spillKindLoot(t) {
    const s = this.state, kind = t.kind || "trader";
    const drop = (item) => {
      if (!item) return;
      s.loot.push({ x: t.x + (rnd() - 0.5) * 80, y: t.y + (rnd() - 0.5) * 80,
        vx: (rnd() - 0.5) * 18, vy: (rnd() - 0.5) * 18, item, t: 0 });
    };
    const mk = (tier, ilvl) => {
      if (typeof this._encSkillDrop === "function") return this._encSkillDrop("junk_crate", tier, ilvl);
      return null;
    };
    if (kind === "miner") {
      drop(mk("normal", 4)); drop(mk("rare", 5));
    } else if (kind === "hauler") {
      drop(mk("rare", 6));
    } else if (kind === "tug") {
      drop(mk("unique", 10)); drop(mk(rnd() < 0.4 ? "elite" : "unique", 12));
    } else if (kind === "escort") {
      if (rnd() < 0.4) drop(mk("normal", 3));
    } else {
      if (rnd() < 0.55) drop(mk("rare", 5));
    }
  },

  piracyStars() { return clamp(Math.floor(this.state.piracyHeat || 0), 0, PIRACY.maxStars); },
  addPiracyHeat(t) {
    const s = this.state;
    const spec = NPC_KINDS[t.kind] || (t.kind === "escort" ? { heat: 0.25 } : { heat: 0.8 });
    let h = spec.heat || 0.8;
    if (this._piracyHideout(s.x, s.y)) h *= 0.4;
    s.piracyHeat = clamp((s.piracyHeat || 0) + h, 0, PIRACY.maxStars + 0.99);
    s.piracyHeatT = PIRACY.decayDelay;
    const n = this.piracyStars();
    if (n >= 2 && !this._piracyHideout(s.x, s.y))
      toast("★ heat " + n + " — " + (this._piracyMercSpace(s.x, s.y) ? "mercs inbound" : "navy inbound"), "#ff9a3c");
  },
  _piracyMercSpace(x, y) {
    const f = (typeof claimFactionAt === "function") ? claimFactionAt(x, y) : null;
    if (f === "player") return true;
    const pr = (typeof politicalRegionAt === "function") ? politicalRegionAt(x, y) : null;
    return !!(pr && pr.controller === "player");
  },
  _piracyHideout(x, y) {
    const f = (typeof claimFactionAt === "function") ? claimFactionAt(x, y) : null;
    return f === "pirate";
  },
  _piracyFineFree(x, y) {
    if (this._piracyHideout(x, y)) return true;
    const pr = (typeof politicalRegionAt === "function") ? politicalRegionAt(x, y) : null;
    return !!(pr && pr.controller === "player");
  },
  updatePiracyHeat(dt, s) {
    s = s || this.state;
    if ((s.piracyHeat || 0) <= 0) { s.piracyHeat = 0; return; }
    if (s.docked) return;
    s.piracyHeatT = Math.max(0, (s.piracyHeatT || 0) - dt);
    if (s.piracyHeatT <= 0) s.piracyHeat = Math.max(0, s.piracyHeat - PIRACY.decayPerSec * dt);
    const stars = this.piracyStars();
    if (stars < 2 || s.dead || s.atStation) return;
    if (this._piracyHideout(s.x, s.y)) return;
    s._piracyWaveT = (s._piracyWaveT || 0) - dt;
    if (s._piracyWaveT > 0) return;
    s._piracyWaveT = PIRACY.waveEvery;
    const live = (s.aliens || []).filter(a => a._heatResponse && a.state !== "DEAD").length;
    if (live >= PIRACY.maxResponse) return;
    this._spawnPiracyResponse(s, stars);
  },
  _spawnPiracyResponse(s, stars) {
    const merc = this._piracyMercSpace(s.x, s.y);
    const fac = merc ? "nox" : ((typeof spawnFactionAt === "function") ? spawnFactionAt(s.x, s.y) : "vex");
    const a = rnd() * TAU, d = 900 + rnd() * 500;
    const pos = { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d };
    const dl = Math.max(3, (typeof getDangerLevel === "function") ? getDangerLevel(s.x, s.y) : 4);
    const nFollow = stars >= 4 ? 3 : stars >= 3 ? 2 : 1;
    const grp = ForgeFaction.generateGroup(fac, pos, {
      rng: rnd, followerCount: nFollow, leaderTier: stars >= 4 ? "elite" : "rare",
      packRole: stars >= 5 ? "tackle" : "swarm", danger: dl,
    });
    const squad = [grp.leader, ...grp.followers];
    for (const sh of squad) {
      applyDangerToShip(sh, dl);
      sh._heatResponse = true;
      sh._warpIn = { t: 0, dur: 0.85 };
      sh.name = merc ? "Merc Interdictor" : "Navy Response";
      s.aliens.push(sh);
    }
    ForgeFaction.activateGroup(grp.leader, squad);
    toast(merc ? "⚠ MERCENARY WING INBOUND" : "⚠ FACTION RESPONSE INBOUND", "#ff5060");
    sfx("warn");
  },
  settlePiracyDock(kind, x, y) {
    const s = this.state, stars = this.piracyStars();
    if (stars <= 0) return;
    if (this._piracyFineFree(x, y)) {
      s.piracyHeat = 0; s.piracyHeatT = 0;
      toast("heat cooled — no questions asked", "#57d1c9");
      return;
    }
    const fine = Math.min(PIRACY.maxFine, stars * PIRACY.finePerStar);
    const pay = Math.min(s.credits, fine);
    s.credits -= pay;
    s.piracyHeat = 0; s.piracyHeatT = 0;
    toast("piracy fine −" + pay + "cr", "#ff9a3c");
    sfx("warn");
  },
  drawPiracyHeat(g) {
    if (HEADLESS) return;
    const stars = this.piracyStars();
    if (stars <= 0) return;
    const s = this.state;
    g.font = "bold 16px monospace"; g.textAlign = "left";
    let label = "";
    for (let i = 1; i <= PIRACY.maxStars; i++) label += i <= stars ? "★" : "☆";
    g.fillStyle = "rgba(10,14,20,0.55)";
    g.fillRect(10, CONFIG.H - 92, 110, 22);
    g.fillStyle = "#ffb020";
    g.fillText(label, 16, CONFIG.H - 76);
    g.fillStyle = "#ff9a3c"; g.font = "bold 8px monospace";
    g.fillText(this._piracyMercSpace(s.x, s.y) ? "MERC HEAT" : "NAVY HEAT", 16, CONFIG.H - 96);
    g.textAlign = "left";
  },

  // ---- player piracy: tap a trader (input.js resolveTap) to mark it, the
  // active weapon then auto-fires whenever it's in range and no alien lock
  // has priority. Shares the s.weaponCd clock with normal combat. ----
  pickTraderAt(sx, sy) {
    const s = this.state, z = s.cam.zoom, scan = s.derived ? s.derived.scanRange : 900;
    let best = null, bd = CONFIG.tapPickR;
    for (const t of s.npcTraders || []) {
      if (t.dead) continue;
      if (this.dist(s.x, s.y, t.x, t.y) > scan) continue;
      const p = this.traderAt(t), dd = Math.hypot(p.x - sx, p.y - sy);
      const hitR = Math.max(CONFIG.tapPickR, 12 * z);
      if (dd < hitR && dd < bd + 12 * z) { bd = dd; best = t; }
    }
    for (const t of s.hailShips || []) {
      if (t.dead) continue;
      if (this.dist(s.x, s.y, t.x, t.y) > scan) continue;
      const p = this.SF(t.x, t.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const hitR = Math.max(CONFIG.tapPickR, 14 * z);
      if (dd < hitR && dd < bd + 14 * z) { bd = dd; best = t; }
    }
    return best;
  },
  updatePiracy(dt) {
    const s = this.state;
    if (s.pirateTargetId == null) return;
    const t = (s.npcTraders || []).find(x => x.id === s.pirateTargetId && !x.dead);
    if (!t) { s.pirateTargetId = null; return; }
    const lk = ForgeCombat.getLock();
    if (lk.targetId !== t.id) this.lockTrader(t);
  },

  // ---- drawing: flat cargo wedge in the world, □ on the minimap ----
  drawTradersWorld(g) {
    if (HEADLESS) return;
    const s = this.state; if (!s.npcTraders || !s.npcTraders.length) return;
    const z = s.cam.zoom;
    const viewR = (Math.max(CONFIG.W, CONFIG.H) * 0.7 / Math.max(0.08, z)) + 500;
    const viewR2 = viewR * viewR, cx = s.cam.x, cy = s.cam.y;
    for (const t of s.npcTraders) {
      const dx = t.x - cx, dy = t.y - cy;
      if (dx * dx + dy * dy > viewR2) continue;
      const pt = this.traderAt(t);
      if (pt.x < -30 || pt.x > CONFIG.W + 30 || pt.y < -30 || pt.y > CONFIG.H + 30) continue;
      if (t.dead) {                          // brief white pop, then culled
        g.fillStyle = `rgba(255,255,255,${Math.max(0, t.flashT / NPC_TRADERS.flashT)})`;
        g.beginPath(); g.arc(pt.x, pt.y, (3 + (NPC_TRADERS.flashT - t.flashT) * 14) * Math.max(0.4, z), 0, TAU); g.fill();
        continue;
      }
      const a = pt.a, L = 11 * z, Wd = 8 * z;
      const wPx = (t.size || 28) * 2.1 * z;
      if (wPx < 5) {
        g.fillStyle = t.hostile ? "#ff8a3c" : "#c8d0da";
        g.fillRect(pt.x - 1, pt.y - 1, 2, 2);
        continue;
      }
      const drew = FLIGHT.draw(g, t, pt.x, pt.y) || ART.draw(g, t.art || "npc_trader", pt.x, pt.y, wPx, a, false);
      if (!drew) {
        g.fillStyle = t.kind === "miner" ? "#c47a3a" : t.kind === "tug" ? "#d4c07a" : "#e8edf4";
        g.strokeStyle = "#8a8f98"; g.lineWidth = Math.max(1, 1.2 * z);
        g.beginPath();
        g.moveTo(pt.x + Math.cos(a) * L, pt.y + Math.sin(a) * L);
        g.lineTo(pt.x + Math.cos(a + 2.6) * Wd, pt.y + Math.sin(a + 2.6) * Wd);
        g.lineTo(pt.x + Math.cos(a - 2.6) * Wd, pt.y + Math.sin(a - 2.6) * Wd);
        g.closePath(); g.fill(); g.stroke();
      }
      if (this.shipTo(t) < NPC_TRADERS.hpBarRange) {
        const bw = 22 * z, bh = Math.max(2, 3 * z), by = pt.y - 12 * z - 6;
        g.fillStyle = "#1c2430"; g.fillRect(pt.x - bw / 2, by, bw, bh);
        g.fillStyle = t.underAttackT > 0 ? "#ff9a3c" : "#7bd88f";
        g.fillRect(pt.x - bw / 2, by, bw * clamp(t.hp / t.maxHp, 0, 1), bh);
      }
      if (s.pirateTargetId === t.id) this.drawSelectRing(g, pt, 16 * z, "#ff9a3c", z);
    }
  },
  // overlays ForgeHUD's minimap disc (same geometry trick as drones/encounters)
  drawTradersMinimap(g) {
    if (HEADLESS) return;
    const s = this.state; if (!s.npcTraders || !s.npcTraders.length) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const R = 44 * k, cx = CONFIG.W - 58 * k, cy = 118 * k;
    const kMap = R / ((s.derived && s.derived.scanRange) || 1000);
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    g.strokeStyle = "#e8edf4"; g.lineWidth = 1;
    for (const t of s.npcTraders) {
      if (t.dead) continue;
      const dx = (t.x - s.x) * kMap, dy = (t.y - s.y) * kMap;
      if (dx * dx + dy * dy > (R - 3 * k) * (R - 3 * k)) continue;
      const sq = 2.4 * k;
      g.strokeRect(cx + dx - sq / 2, cy + dy - sq / 2, sq, sq);
    }
    g.restore();
  },
  // Critical trader raid: radio + lower-left crit card (no top vitals flash).
  drawTraderAlert(g) {
    if (HEADLESS) return;
    const s = this.state;
    const hot = (s.npcTraders || []).some(t => !t.dead && t.underAttackT > 0 &&
      this.dist(s.x, s.y, t.x, t.y) < NPC_TRADERS.alertRange);
    if (!hot) { s._traderAlertLatch = false; return; }
    // One-shot notify when a nearby raid starts; don't spam every frame
    if (!s._traderAlertLatch) {
      s._traderAlertLatch = true;
      if (this.critNotify)
        this.critNotify("Trader convoy under attack — intercept if you can.", "#ff9a3c", "traffic");
      else if (this.radioSay)
        this.radioSay("traffic", "Traffic — freighter under fire nearby.", "#ff9a3c");
    }
  },
});

FLIGHT.from((G, see) => {
  for (const t of G.state.npcTraders || []) {
    const q = !t.dead && see(t); if (!q) continue;
    const at = G.traderAt(t); q.x = at.x; q.y = at.y; q.heading = at.a;
    q.id = t.model || t.art || "npc_trader"; q.loadout = t.loadout || null; q.width = (t.size || 28) * 2.1 * G.state.cam.zoom;
    q.cruise = (t.speed || 60) * 1.4; q.shield = t.shield || 0; q.hull = t.hp / t.maxHp;
  }
});
