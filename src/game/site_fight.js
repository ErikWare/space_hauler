// site_fight.js — the fight at a heavy body site: linked buildings, turrets that turn, homing missiles, rock as cover.
//
// Rules only: no page, no pictures, no GAME, no random numbers. The host owns the ship and tells the player what happens.
//
//   const plan = SiteFight.plan(type, danger, seed);   // a site from the grounds and arms of content/sites.js: the same three, the same site
//                                  // a fourth argument, the strongest row of SITE_ARMS it may take; 0: no guns, only old buildings and f.thing, the one thing to do there
//   f.armed;                       // has turrets. Without them there is nothing to win: f.phase is 'cleared' from the start
//   const f = SiteFight.create(plan, { x, y, tough: 1, ...saved });   // tough: times hp. saved: what saved() gave before, { broken, hurt }. cleared: it is over
//   f.step(dt, ship, view);        // ship { x, y, vx, vy, r }, null when there is none. view { x0, y0, x1, y1 }, what the player can see, in world units: a turret
//                                  // out of it holds its fire. Left out: everything is in view
//   for (const e of f.events) ...  // what happened in this step, see below; step empties the list first, hurt adds to it: so step, then your guns, then read it
//   f.hurt(id, amount, from);      // the player's guns, drones, skills, all of them. from { x, y }: where the shot came from, for the rock
//                                  // between; without it no rock is asked. Answers { dealt, stop }: stop is null, 'shield', 'lids', 'rock' or 'dead'
//   f.block(x0, y0, x1, y1, [i]);  // how far (0..1) a shot gets before rock stops it, 1: free. [i]: bodies it does not see
//   f.bump(ship);                  // pushes the ship out of the rocks and turns its speed; answers how hard it hit, u/s
//   f.targets(); f.find(id);       // what can be locked: standing parts and missiles, { id, kind, x, y, r }
//   f.next(ship); f.pointers(view, pad);   // the part to go for now; a mark at the edge of view for every target outside it
//   f.guards = n;                  // the host counts the guard ships that live; a hive sends more while there are fewer than CREW
//   part.pace = 0.5;               // a turret works at this speed: jammed, webbed or drained by the ship's modules; 0 it stands still
//   f.berths = [{ x, y }, ...];    // the host: where its guards stand, only drawn; f.patient(), f.mend(part, amount): for a guard that repairs
//   f.saved();                     // to save: { broken: ids, hurt: { id: [armour, hull, seconds until a twin starts again] } }. f.phase: 'fight', 'falling', 'cleared'
//
// events: { type, ... }: warn (part, time), fire (part, x, y, angle), shot (part, x, y) a round of the light gun, beam (part, x, y, x1, y1), hit (dmg, by, x, y) the ship is hit,
//   blast (x, y, size, by), strip (part) armour gone, broke (part), blocked (part, stop), key (part) broken by a missile of its own site,
//   shieldDown (part), restart (part), open (part) lids open, dim (part) turrets lose their eyes, spawn (part, x, y), fall, cleared (x, y).
const SiteFight = (() => {
  'use strict';
  const { sin, cos, atan2, hypot, min, max, abs, floor, PI, sqrt } = Math, TAU = PI * 2, RAD = PI / 180;
  const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const { kinds: KIND, missile: MISSILE, gun: GUN, pair: PAIR, pairNear: NEAR, crew: CREW, brood: BROOD, sight: SIGHT, memory: MEMORY, sweep: SWEEP, dim: DIM, chain: CHAIN } = SITE_FIGHT;   // content/sites.js
  const FEEDS = { generator: 'shield', twin: 'shield', mast: 'aim', silo: 'salvo', core: 'power' };   // power: nothing but the cable; the core is shut while anything else of the site stands
  const strength = danger => 1 + (danger - 4) * SITE_FIGHT.strength;

  class Fight {
    constructor(plan, o = {}) {
      this.plan = plan; this.armed = plan.parts.some(p => KIND[p.kind].turret); this.x = o.x || 0; this.y = o.y || 0; this.danger = o.danger || plan.danger; const k = strength(this.danger), hp = k * plan.tough * (o.tough || 1); this.k = k * plan.fierce; this.t = 0; this.phase = 'fight'; this.events = []; this.missiles = []; this.pellets = []; this.beams = []; this.guards = 0; this.made = 0; this.queue = [];
      this.bodies = plan.bodies.map(([model, x, y, turn, size]) => ({ model, x: this.x + x, y: this.y + y, turn, size, r: o.radius(model) * size }));
      this.parts = plan.parts.map((p, i) => { const K = KIND[p.kind], b = this.bodies[p.on]; return { id: p.id, kind: p.kind, i, on: p.on, x: b.x + (p.dx || 0), y: b.y + (p.dy || 0), r: K.r, turret: !!K.turret, armour: K.hp[0] * hp, armourMax: K.hp[0] * hp, hull: K.hp[1] * hp, hullMax: K.hp[1] * hp, dead: false, downT: 0, brood: 3, gunT: i * 0.3, pace: 1,
        a: atan2(p.dy || 0.4, p.dx || 0) + i * 1.3, home: PI / 2 + (i % 2 ? 0.5 : -0.5), mode: 'sweep', modeT: 0, aware: 0, jam: 0, sees: false, dim: false }; });
      const q = plan.thing; this.thing = q ? { kind: q.kind, on: q.on, x: this.bodies[q.on].x + q.dx, y: this.bodies[q.on].y + q.dy, done: !!o.done } : null;
      const by = id => { const p = this.parts.find(p => p.id === id); if (!p) throw Error(plan.name + ': no part ' + id); return p; };
      this.links = plan.links.map(([a, b]) => ({ from: by(a), to: by(b), does: FEEDS[by(a).kind], live: true }));
      for (const p of this.parts) {   // a save may name parts this plan has not
        const h = o.hurt && o.hurt[p.id]; if (h) { p.armour = clamp(+h[0] || 0, 0, p.armourMax); p.hull = clamp(+h[1] || 0, 0, p.hullMax); if (h[2] > 0) p.downT = min(PAIR, h[2]); }
        if (p.hull <= 0 || plan.parts[p.i].fallen || o.broken && o.broken.includes(p.id)) { p.dead = true; p.armour = p.hull = 0; p.mode = 'dead'; }
      }
      if (o.cleared) for (const p of this.parts) { p.dead = true; p.downT = p.armour = p.hull = 0; p.mode = 'dead'; }
      this.settle(true); if (this.won()) this.phase = 'cleared';
    }
    say(type, o) { this.events.push({ type, ...o }); }
    find(id) { return this.parts.find(p => p.id === id && !p.dead) || this.missiles.find(m => m.id === id) || null; }
    targets() { return [...this.parts.filter(p => !p.dead), ...this.missiles]; }
    saved() { const hurt = {}; for (const p of this.parts) if (p.downT > 0) hurt[p.id] = [0, 0, p.downT]; else if (!p.dead && p.armour + p.hull < p.armourMax + p.hullMax) hurt[p.id] = [p.armour, p.hull]; return { broken: this.parts.filter(p => p.dead && !(p.downT > 0)).map(p => p.id), hurt }; }
    won() { const core = this.parts.find(p => p.kind === 'core'); return core ? core.dead : this.parts.every(p => !p.turret || p.dead); }

    // ── links ──
    feeds(p, what) { return this.links.some(l => l.to === p && l.does === what && !l.from.dead); }
    // Why nothing can hurt this part now: 'shield', 'lids' or null.
    guard(p) { return this.feeds(p, 'shield') ? 'shield' : p.kind === 'core' && this.parts.some(q => q !== p && !q.dead) ? 'lids' : null; }
    // After a part fell or rose again: which cables are lit, whose shield is up, who still sees well.
    settle(quiet) {
      for (const l of this.links) l.live = !l.from.dead && !l.to.dead;
      for (const p of this.parts) { const was = p.guarded, now = this.guard(p); p.guarded = now; if (!quiet && was && !now && !p.dead) this.say(was === 'lids' ? 'open' : 'shieldDown', { part: p }); if (p.turret) { const eyes = this.links.some(l => l.to === p && l.does === 'aim'), dim = eyes && !this.feeds(p, 'aim'); if (dim && !p.dim && !quiet && !p.dead) this.say('dim', { part: p }); p.dim = dim; } }
    }
    pair(p) { return p.kind !== 'twin' ? null : this.parts.find(q => q !== p && q.kind === 'twin' && this.links.some(l => l.from === p && this.links.some(m => m.from === q && m.to === l.to))) || null; }

    // ── damage ──
    hurt(id, amount, from) {
      const m = this.missiles.find(m => m.id === id); if (m) { if (from && this.block(from.x, from.y, m.x, m.y) < 1) return { dealt: 0, stop: 'rock' }; m.hp -= amount; if (m.hp <= 0) this.burst(m, null); return { dealt: amount, stop: null }; }
      const p = this.parts.find(p => p.id === id); if (!p || p.dead || this.phase !== 'fight') return { dealt: 0, stop: 'dead' };
      for (const q of this.parts) if (q.turret) q.aware = MEMORY; const stop = this.guard(p) || (from && this.block(from.x, from.y, p.x, p.y, [p.on]) < 1 ? 'rock' : null); if (stop) { this.say('blocked', { part: p, stop }); return { dealt: 0, stop }; }
      return { dealt: this.wound(p, amount), stop: null };
    }
    wound(p, amount) { const a = min(p.armour, amount), h = min(p.hull, amount - a), had = p.armour > 0; p.armour -= a; p.hull -= h; if (had && p.armour <= 0) this.say('strip', { part: p }); if (p.hull <= 0) this.fell(p); return a + h; }
    // The turret that a guard should mend, the worst off, or null; mend gives it armour and hull back, never one that is down.
    patient() { let best = null, least = 0.98; for (const p of this.parts) if (p.turret && !p.dead) { const f = (p.armour + p.hull) / (p.armourMax + p.hullMax); if (f < least) { least = f; best = p; } } return best; }
    mend(p, amount) { const h = min(p.hullMax - p.hull, amount); p.hull += h; p.armour = min(p.armourMax, p.armour + amount - h); }
    fell(p) {
      p.dead = true; p.armour = p.hull = 0; p.mode = 'dead'; this.say('broke', { part: p }); this.say('blast', { x: p.x, y: p.y, size: p.r * 2.4, by: p.kind });
      const q = this.pair(p); if (q) { if (q.dead) p.downT = q.downT = 0; else p.downT = PAIR; } this.settle();
      if (this.phase === 'fight' && this.won()) { this.phase = 'falling'; this.settle(true); this.queue = this.parts.filter(q => !q.dead).sort((a, b) => hypot(a.x - p.x, a.y - p.y) - hypot(b.x - p.x, b.y - p.y)); this.chainT = 0.7; this.last = p; this.pellets.length = 0; for (const m of this.missiles.slice()) this.burst(m, null); this.say('fall', { part: p }); }
    }

    // ── rock ──
    block(x0, y0, x1, y1, skip) { let best = 1; const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1; for (let i = 0; i < this.bodies.length; i++) { if (skip && skip.includes(i)) continue; const b = this.bodies[i], fx = x0 - b.x, fy = y0 - b.y, B = fx * dx + fy * dy, C = fx * fx + fy * fy - b.r * b.r; if (C <= 0) return 0; const D = B * B - l2 * C; if (D <= 0 || B >= 0) continue; const t = (-B - sqrt(D)) / l2; if (t >= 0 && t < best) best = t; } return best; }
    bump(ship) { let hard = 0; for (const b of this.bodies) { const dx = ship.x - b.x, dy = ship.y - b.y, d = hypot(dx, dy) || 1, R = b.r + ship.r; if (d >= R) continue; const nx = dx / d, ny = dy / d, v = ship.vx * nx + ship.vy * ny; ship.x = b.x + nx * R; ship.y = b.y + ny * R; if (v < 0) { hard = max(hard, -v); ship.vx -= 1.35 * v * nx; ship.vy -= 1.35 * v * ny; } } return hard; }

    // ── time ──
    step(dt, ship, view) {
      this.events.length = 0; this.t += dt; const sees = (x, y) => !view || x > view.x0 && x < view.x1 && y > view.y0 && y < view.y1;
      if (this.phase === 'falling') this.collapse(dt); if (this.phase === 'fight') for (const p of this.parts) { if (p.downT > 0 && ship && hypot(ship.x - p.x, ship.y - p.y) < NEAR && (p.downT -= dt) <= 0) this.rise(p); if (p.dead) continue; p.jam = clamp(p.jam + (ship && hypot(ship.x - p.x, ship.y - p.y) < MISSILE.hug ? dt : -0.5 * dt) / MISSILE.jam, 0, 1); if (p.turret) this.turret(p, dt * p.pace, ship, sees); else if (p.kind === 'hive' && ship && hypot(ship.x - p.x, ship.y - p.y) < 900 && this.guards < CREW && (p.brood -= dt) <= 0) { p.brood = BROOD; this.say('spawn', { part: p, x: p.x, y: p.y + p.r }); } }
      for (const m of this.missiles.slice()) this.fly(m, dt, ship); this.scatter(dt, ship); this.burn(dt, ship);
    }
    rise(p) { p.dead = false; p.downT = 0; p.armour = 0; p.hull = p.hullMax * 0.7; this.settle(true); this.say('restart', { part: p }); }
    collapse(dt) { if ((this.chainT -= dt) > 0) return; const p = this.queue.shift(); if (p) { this.last = p; p.dead = true; p.armour = p.hull = 0; p.mode = 'dead'; this.settle(true); this.say('broke', { part: p }); this.say('blast', { x: p.x, y: p.y, size: p.r * 3, by: 'chain' }); this.chainT = this.queue.length ? CHAIN : 0.75; return; } this.phase = 'cleared'; for (const q of this.parts) q.downT = 0; this.say('blast', { x: this.last.x, y: this.last.y, size: 330, by: 'end' }); this.say('cleared', { x: this.last.x, y: this.last.y }); }

    range(p) { return KIND[p.kind].range * (p.dim ? DIM : 1); }
    turret(p, dt, ship, sees) {
      if (!dt) { if (p.mode === 'warn') p.mode = 'track'; p.sees = false; return; }   // jammed
      const K = KIND[p.kind], reach = this.range(p), rate = K.turn * RAD * (p.dim ? DIM : 1), dx = ship ? ship.x - p.x : 0, dy = ship ? ship.y - p.y : 0, d = ship ? hypot(dx, dy) : 1e9, to = atan2(dy, dx), off = abs(wrap(to - p.a)), free = d < reach && this.block(p.x, p.y, ship.x, ship.y, [p.on]) === 1;
      p.aware = max(0, p.aware - dt); p.sees = free && (p.aware > 0 || off < SIGHT * RAD); if (p.sees) p.aware = MEMORY; p.modeT += dt; const turn = (want, r) => { p.a = wrap(p.a + clamp(wrap(want - p.a), -r * dt, r * dt)); }, mode = m => { p.mode = m; p.modeT = 0; };
      if (p.aware > 0 && d < K.range && sees(p.x, p.y) && (p.gunT += dt) >= GUN.every && this.block(p.x, p.y, ship.x, ship.y, [p.on]) === 1) this.round(p, ship, dx, dy, d);   // needs no mast
      if (p.mode === 'reload') { if (p.sees) turn(to, rate); if (p.modeT > K.reload) mode('track'); return; }
      if (p.mode === 'warn') { if (!p.sees || !sees(p.x, p.y)) return mode('track'); turn(to, K.slow ? K.slow * RAD * (p.dim ? DIM : 1) : rate); if (p.modeT >= K.warn) { this.shoot(p, K); mode('reload'); } return; }
      if (!p.sees) { if (p.aware <= 0) { p.mode = 'sweep'; turn(p.home + 1.25 * sin(this.t * SWEEP + p.i * 2), rate * 0.5); } return; }
      p.mode = 'track'; turn(to, rate); if (off < 9 * RAD && sees(p.x, p.y) && (p.kind !== 'launcher' || this.past(p, ship))) { mode('warn'); this.say('warn', { part: p, time: K.warn }); }
    }
    // One round of the light gun: it does not miss, but a ship that circles fast takes less.
    round(p, ship, dx, dy, d) { p.gunT = 0; const spin = abs(dx * ship.vy - dy * ship.vx) / (d * d || 1); this.say('shot', { part: p, x: p.x, y: p.y }); this.say('hit', { dmg: GUN.dmg * this.k * this.plan.gun * (1 - GUN.spare * min(1, spin / GUN.at)), by: p, what: 'gun', x: ship.x, y: ship.y }); }
    // A launcher holds its fire while a building of its own site stands in the line.
    past(p, ship) { const dx = ship.x - p.x, dy = ship.y - p.y, l2 = dx * dx + dy * dy || 1; return !this.parts.some(q => { if (q === p || q.dead) return false; const t = ((q.x - p.x) * dx + (q.y - p.y) * dy) / l2; return t > 0 && t < 1 && hypot(p.x + dx * t - q.x, p.y + dy * t - q.y) < q.r + 12; }); }
    shoot(p, K) {
      const x = p.x + cos(p.a) * p.r, y = p.y + sin(p.a) * p.r; this.say('fire', { part: p, x, y, angle: p.a });
      if (p.kind === 'launcher') { const n = this.feeds(p, 'salvo') ? 2 : 1; for (let i = 0; i < n; i++) this.missiles.push({ id: 'missile' + ++this.made, kind: 'missile', by: p, x, y, a: p.a + (i - (n - 1) / 2) * 0.7, v: MISSILE.launch, t: 0, r: MISSILE.r, hp: MISSILE.hp, off: false, dmg: K.dmg * this.k }); }
      else if (p.kind === 'flak') for (let i = 0; i < K.shots; i++) { const a = p.a + (i / (K.shots - 1) * 2 - 1) * K.cone * RAD; this.pellets.push({ x, y, vx: cos(a) * K.speed * (0.9 + 0.2 * (i % 2)), vy: sin(a) * K.speed * (0.9 + 0.2 * (i % 2)), t: 0, life: K.range / K.speed, on: p.on, dmg: K.dmg * this.k }); }
      else { const L = this.range(p) + 40, x1 = p.x + cos(p.a) * L, y1 = p.y + sin(p.a) * L, f = this.block(p.x, p.y, x1, y1, [p.on]), e = { part: p, x, y, x1: p.x + (x1 - p.x) * f, y1: p.y + (y1 - p.y) * f, t: 0, life: K.burn, dmg: K.dmg * this.k, spent: false }; this.beams.push(e); this.say('beam', e); }
    }
    fly(m, dt, ship) {
      m.t += dt; m.v = min(MISSILE.speed, m.v + 260 * dt); if (ship) { const want = atan2(ship.y - m.y, ship.x - m.x); m.a = wrap(m.a + clamp(wrap(want - m.a), -MISSILE.turn * dt, MISSILE.turn * dt)); }
      m.x += cos(m.a) * m.v * dt; m.y += sin(m.a) * m.v * dt; const own = this.bodies[m.by.on]; if (!m.off && hypot(m.x - own.x, m.y - own.y) > own.r + 6) m.off = true;   // clear of its own rock: from now on that is cover too
      if (ship && hypot(ship.x - m.x, ship.y - m.y) < ship.r + m.r) { this.say('hit', { dmg: m.dmg, by: m.by, what: 'missile', x: m.x, y: m.y }); return this.burst(m, ship); }
      if (m.t > MISSILE.life) return this.burst(m, null); for (let i = 0; i < this.bodies.length; i++) { const b = this.bodies[i]; if ((m.off || i !== m.by.on) && hypot(m.x - b.x, m.y - b.y) < b.r) return this.burst(m, ship); }
    }
    // A missile goes off. Buildings of its own site suffer only when it was still hunting and the ship has jammed them: that is the key.
    burst(m, ship) {
      const i = this.missiles.indexOf(m); if (i < 0) return; this.missiles.splice(i, 1); this.say('blast', { x: m.x, y: m.y, size: 60, by: 'missile' }); if (!ship) return;
      for (const p of this.parts) if (!p.dead && !this.guard(p) && p.jam >= 1 && hypot(p.x - m.x, p.y - m.y) < MISSILE.blast) { if (p.kind === 'generator' || p.kind === 'twin') { this.say('key', { part: p }); this.fell(p); } else this.wound(p, m.dmg * 1.3); }
    }
    scatter(dt, ship) { this.pellets = this.pellets.filter(q => { const x = q.x + q.vx * dt, y = q.y + q.vy * dt, f = this.block(q.x, q.y, x, y, [q.on]); q.t += dt; if (f < 1) return false; q.x = x; q.y = y; if (ship && hypot(ship.x - x, ship.y - y) < ship.r + 7) { this.say('hit', { dmg: q.dmg, what: 'flak', x, y }); return false; } return q.t < q.life; }); }
    burn(dt, ship) { this.beams = this.beams.filter(e => { e.t += dt; if (ship && !e.spent) { const dx = e.x1 - e.x, dy = e.y1 - e.y, l2 = dx * dx + dy * dy || 1, t = clamp(((ship.x - e.x) * dx + (ship.y - e.y) * dy) / l2, 0, 1); if (hypot(e.x + dx * t - ship.x, e.y + dy * t - ship.y) < ship.r + KIND.ion.width) { e.spent = true; this.say('hit', { dmg: e.dmg, by: e.part, what: 'beam', x: ship.x, y: ship.y }); } } return e.t < e.life; }); }

    // ── what to do, and where it is ──
    // The part to go for: something that can be hurt, sources before what they feed, the nearest first.
    next(ship) { let best = null, least = 1e9; for (const p of this.parts) { if (p.dead || p.guarded) continue; const feeds = this.links.some(l => l.from === p && !l.to.dead && l.does === 'shield'), d = hypot(p.x - ship.x, p.y - ship.y) + (feeds ? 0 : 1000); if (d < least) { least = d; best = p; } } return best; }
    // { target, x, y (on the edge of view, pad inside it), angle } for every target outside view.
    pointers(view, pad = 0) { const cx = (view.x0 + view.x1) / 2, cy = (view.y0 + view.y1) / 2, w = (view.x1 - view.x0) / 2 - pad, h = (view.y1 - view.y0) / 2 - pad, out = []; for (const p of this.phase === 'fight' ? this.targets() : []) { const dx = p.x - cx, dy = p.y - cy, k = max(abs(dx) / w, abs(dy) / h); if (k > 1) out.push({ target: p, x: cx + dx / k, y: cy + dy / k, angle: atan2(dy, dx) }); } return out; }
  }
  // A site for this type and danger. seed: a whole number of its own; it picks the ground and the arms, which side is which, and how the loose rocks lie.
  function plan(type, danger, seed, most = danger) {
    let x = (seed ^ 0x5bd1e995) >>> 0; const roll = () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }, pick = a => a[floor(roll() * a.length)];
    const S = SITE_SHIPS.length, n = (seed >>> 21) % S, ship = SITE_SHIPS[n].id, call = m => m.replace('wreck_', ship + '_').replace('other_', SITE_SHIPS[(n + 1 + (seed >>> 25) % (S - 1)) % S].id + '_');
    if (!most) return { ...quiet(type, danger, roll, pick, call), ship };
    const row = SITE_ARMS.find(r => min(danger, most) <= r.upTo) || SITE_ARMS[SITE_ARMS.length - 1], arms = pick(row.arms), ground = pick(SITE_GROUNDS[row.ground][type]), side = roll() < 0.5 ? -1 : 1, up = roll() < 0.5 && !ground.bodies.some(b => (SiteRig.MODELS[b[0]] || {}).stuff === 'stone') ? -1 : 1, used = new Set(ground.mounts.filter((m, i) => arms.parts[i]).map(m => m[0]));
    const bodies = ground.bodies.map(([model, bx, by, turn, size], i) => { const loose = used.has(i) ? 0 : 1; return [call(model), side * bx + loose * (roll() - 0.5) * 20, up * by + loose * (roll() - 0.5) * 20, side * up * turn, size]; });   // temples stand upright, the rest may lie either way up
    const id = i => arms.parts[i] + i, parts = []; ground.mounts.forEach(([on, dx = 0, dy = 0], i) => { if (arms.parts[i]) parts.push({ id: id(i), kind: arms.parts[i], on, dx: side * dx, dy }); });
    bodies.forEach(([model, , , , size], i) => { if (!used.has(i) && SiteRig.MODELS[model].holds && radius(model) * size > 75 && roll() < 0.6) { const kind = pick(SITE_QUIET[type].buildings); parts.push({ id: 'ruin' + i, kind, on: i, dx: 0, dy: 4, fallen: true }); } });   // what fell long ago
    return { name: type, type, danger, ship, bodies, parts, links: arms.links.map(([a, b]) => [id(a), id(b)]), tough: row.tough, fierce: row.fierce, gun: row.gun };
  }
  // A site without guns: a ground with buildings that are dark or down, small bodies wherever there is room, and one thing to do.
  function quiet(type, danger, roll, pick, call) {
    const Q = SITE_QUIET[type], ground = pick(Q.grounds), side = roll() < 0.5 ? -1 : 1, many = ([a, b]) => a + floor(roll() * (b - a + 1)), bodies = ground.bodies.map(([model, x, y, turn, size]) => [call(model), side * x + (roll() - 0.5) * 12, y + (roll() - 0.5) * 12, side * turn, size]);
    for (let n = many(Q.loose.n), tries = 0; n > 0 && tries < 60; tries++) {
      const model = pick(Q.loose.models), size = Q.loose.size[0] + roll() * (Q.loose.size[1] - Q.loose.size[0]), r = radius(model) * size, x = (roll() * 2 - 1) * (SITE_SPAN.x - r), y = (roll() * 2 - 1) * (SITE_SPAN.y - r), turn = roll() * TAU;
      if (bodies.every(b => hypot(b[1] - x, b[2] - y) > radius(b[0]) * b[4] + r + SITE_SPAN.way)) { bodies.push([model, x, y, SiteRig.MODELS[model].stuff === 'stone' ? 0 : turn, size]); n--; }
    }
    const [on, dx, dy] = ground.thing, parts = ground.stands.filter(s => s[0] !== on || hypot(s[1] - dx, s[2] - dy) > 60).slice(0, many(Q.n)).map(([on, dx = 0, dy = 0], i) => { const kind = pick(Q.buildings); return { id: kind + i, kind, on, dx: side * dx, dy, fallen: roll() < Q.fallen }; });
    return { name: type, type, danger, bodies, parts, links: [], tough: 1, fierce: 1, gun: 1, thing: { kind: pick(Q.things), on, dx: side * dx, dy } };
  }
  // o.radius(model): how far a body is solid at size 1; from the models when they are there.
  const radius = m => { const d = SiteRig.MODELS[m]; return d.width / 2 * d.solid; };
  return { plan, create: (plan, o = {}) => new Fight(plan, { radius, ...o }) };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SiteFight;
