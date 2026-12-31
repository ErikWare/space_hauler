// site_view.js — the picture of a fight at a heavy body site: its models, cables, warnings, shots, smoke and signs.
//
// A fight (site_fight.js) in, a picture out; it never reads GAME. The game and the demo page draw their sites with it.
//
//   const v = SiteView.create(fight);
//   v.build(ms);                       // makes meshes for ms; true when all are there; the ruins' meshes, needed later, are the caller's: SiteRig.names
//   v.look(cam, W, H);                 // the camera { x, y, zoom } of this frame, the picture in px: before everything below
//   v.hear(e, ship);                   // an event of the fight
//   v.step(dt, ship);                  // ship: null when there is none
//   v.render(dpr); v.under(g, ship);   // what lies under everything that flies; v.plain(g, ship) instead while v.built is false
//   v.over(g, ship, { lock, locked, block });   // what flies, and the signs. lock: a part or missile; locked: false while the lock still closes; block: why the last shot did nothing
//   v.line(ship);                      // what to do now, in words
//   v.top(part); v.lift(part);         // where a part stands on the screen, px; how far above the ground that is
//   v.rest();                          // out of sight: gives the memory of the pictures back
const SiteView = (() => {
  'use strict';
  const { sin, cos, atan2, hypot, min, max, abs, PI, round, floor, ceil, exp, sqrt, sign, random } = Math, P = CONFIG.pitch, NAMES = { ...SITE_FIGHT.kinds, missile: SITE_FIGHT.missile }, KIND = SITE_FIGHT.kinds;
  const FELL = 0.7, FONT = 'px ui-monospace, Menlo, monospace', MANY = 420;   // FELL: seconds the dark takes to run down a cable
  const onScreen = a => atan2(sin(a) * P, cos(a));
  Object.assign(SFX_DEFS, { aim: { type: 'square', f0: 620, f1: 900, dur: 0.16, vol: 0.05 }, tick: { type: 'square', f0: 190, f1: 120, dur: 0.07, vol: 0.03 }, whoosh: { noise: true, f0: 700, f1: 200, dur: 0.6, vol: 0.16 }, beam: { type: 'sawtooth', f0: 240, f1: 60, dur: 0.5, vol: 0.13 }, powerDown: { type: 'sine', f0: 900, f1: 60, dur: 0.9, vol: 0.2 } });

  // Glows and puffs, painted once.
  let ART = null;
  function art() {
    if (ART) return ART; const N = 64, sheet = () => { const c = document.createElement('canvas'); c.width = c.height = N * 2; return c; };
    const disc = stops => { const c = sheet(), x = c.getContext('2d'), d = x.createRadialGradient(N, N, 0, N, N, N); stops.forEach(([f, s]) => d.addColorStop(f, s)); x.fillStyle = d; x.fillRect(0, 0, N * 2, N * 2); return c; };
    const lumpy = (inner, outer) => seed => { const c = sheet(), x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4 + seed, r = 34 * sqrt((i + 0.5) / 26), q = 12 + 16 * abs(sin(i * 3.7 + seed)), px = N + r * cos(a), py = N + r * sin(a), d = x.createRadialGradient(px - q * 0.3, py - q * 0.35, 0, px, py, q); d.addColorStop(0, inner); d.addColorStop(1, outer); x.fillStyle = d; x.fillRect(0, 0, N * 2, N * 2); } return c; };
    return ART = { fire: [1, 5, 9].map(lumpy('rgba(255,226,130,.62)', 'rgba(255,96,16,0)')), acid: [2, 6].map(lumpy('rgba(226,255,150,.62)', 'rgba(110,190,10,0)')), smoke: [3, 7, 11].map(lumpy('rgba(104,98,100,.32)', 'rgba(44,40,44,0)')),
      glow: disc([[0, 'rgba(255,240,200,1)'], [0.25, 'rgba(255,170,70,.55)'], [1, 'rgba(255,90,10,0)']]), green: disc([[0, 'rgba(240,255,200,1)'], [0.25, 'rgba(166,240,42,.5)'], [1, 'rgba(100,180,10,0)']]), red: disc([[0, 'rgba(255,200,180,1)'], [0.3, 'rgba(255,60,40,.5)'], [1, 'rgba(255,20,10,0)']]), cyan: disc([[0, 'rgba(230,255,255,1)'], [0.3, 'rgba(74,210,255,.5)'], [1, 'rgba(30,140,255,0)']]) };
  }
  function label(g, s, x, y, col, size = 10, a = 1) { g.font = `bold ${size}${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = a; g.lineWidth = 3; g.strokeStyle = 'rgba(5,7,13,.85)'; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
  const bar = (g, x, y, w, f, col) => { g.fillStyle = 'rgba(5,7,13,.8)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x - w / 2, y, w, 3); g.fillStyle = col; g.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 3); };

  const models = fight => fight.models || (fight.models = [...new Set([...fight.bodies.map(b => b.model), ...[...fight.parts, fight.thing].filter(Boolean).map(p => p.kind), ...fight.armed ? ['missile'] : []])]);   // that its picture needs

  class View {
    constructor(fight) {
      this.fight = fight; this.time = 0; this.fx = []; this.texts = []; this.wait = []; this.rounds = []; this.hint = ['', 0]; this.told = {}; this.end = null; this.kick = 0; this.cam = { x: 0, y: 0, zoom: 1 }; this.W = this.H = 100; this.zoom = 1; this.seen = []; this.glow = 1;   // glow: how bright its lamps burn, more in the moment it is found
      this.bodies = fight.bodies.map(b => ({ b, pic: SiteRig.create(b.model, { heading: b.turn, size: b.size }) })).sort((p, q) => p.b.y - q.b.y);
      this.pics = new Map([...fight.parts].sort((a, b) => a.y - b.y).map(p => [p, this.stand(p)])); this.thing = fight.thing && SiteRig.create(fight.thing.kind); this.ids = models(fight); this.built = false;
    }
    stand(p) { const pic = SiteRig.create(p.kind, { aim: p.turret ? 1 : null }); pic.fell = 0; if (p.dead) pic.destroy(true); return pic; }
    build(ms, dpr = 2) { if (this.built) return true; if (StationRig.prepareStep(this.ids, ms)) return false; if (!this.fight.armed) return this.built = true; this.reel = SiteRig.reel('missile', dpr); return this.built = this.reel.step(); }
    rest() { for (const { pic } of this.bodies) pic.rest(); for (const pic of this.pics.values()) pic.rest(); if (this.thing) this.thing.rest(); }

    // ── where things are on the screen ──
    look(cam, W, H) { this.cam = cam; this.zoom = cam.zoom; this.W = W; this.H = H; }
    X(x) { return (x - this.cam.x) * this.zoom + this.W / 2; }
    Y(y) { return (y - this.cam.y) * this.zoom * P + this.H / 2; }
    // What the player sees, in world units; the margins, px, belong to the HUD.
    view(l = 8, t = 70, r = 8, b = 40) { const { cam, zoom, W, H } = this; return { x0: (l - W / 2) / zoom + cam.x, y0: (t - H / 2) / (zoom * P) + cam.y, x1: (W / 2 - r) / zoom + cam.x, y1: (H / 2 - b) / (zoom * P) + cam.y }; }
    inView(x, y, m = 0) { const a = this.X(x), b = this.Y(y); return a > m && a < this.W - m && b > m && b < this.H - m; }
    lift(p) { const b = this.fight.bodies[p.on], d = SiteRig.MODELS[b.model]; return d.lift * d.width / 2 * b.size * 0.848 * this.zoom; }
    top(p) { return { x: this.X(p.x), y: this.Y(p.y) - this.lift(p) }; }
    at(q) { return q.kind === 'missile' ? { x: this.X(q.x), y: this.Y(q.y) } : this.top(q); }
    // Where a part or a missile is hit and picked: a little above its foot.
    heart(q) { const at = this.at(q); if (q.kind !== 'missile') at.y -= 14 * this.zoom; return at; }

    // ── light, smoke and splinters ──
    add(o) { if (this.fx.length < MANY) this.fx.push({ t: 0, life: 0.6, x: 0, y: 0, vx: 0, vy: 0, r0: 10, r1: 20, spin: 0, a: random() * 6, high: 0, ...o }); }
    later(t, f) { this.wait.push({ t, f }); }
    say(x, y, s, col) { if (!this.texts.some(t => t.s === s && t.t < 0.5)) this.texts.push({ x, y, s, col, t: 0 }); }
    tell(s, sec) { this.hint = [s, this.time + sec]; }
    boom(x, y, size, high = 0, acid = false) {
      const A = art(), n = clamp(round(size / 11), 5, 26); this.add({ kind: 'glow', pic: acid ? A.green : A.glow, x, y, high, r0: size * 1.5, r1: size * 0.6, life: 0.3 }); this.add({ kind: 'ring', x, y, high, r0: size * 0.2, r1: size * 1.25, life: 0.55, acid });
      for (let i = 0; i < n; i++) { const a = random() * TAU, v = size * 1.05 * random() ** 0.6; this.add({ kind: 'smoke', pic: A.smoke[i % 3], x, y, high, vx: cos(a) * v, vy: sin(a) * v, r0: size * 0.22, r1: size * (0.5 + 0.3 * random()), life: 0.9 + random() * 0.9, spin: random() - 0.5, wait: 0.06 }); }
      for (let i = 0; i < n; i++) { const a = random() * TAU, v = size * 1.9 * random() ** 0.6; this.add({ kind: 'fire', pic: acid && i % 2 ? A.acid[i % 4 >> 1] : A.fire[i % 3], x, y, high, vx: cos(a) * v, vy: sin(a) * v, r0: size * 0.3, r1: size * (0.42 + 0.2 * random()), life: 0.35 + random() * 0.35, spin: random() * 3 - 1.5 }); }
      if (size > 50) for (let i = 0; i < n * 0.8; i++) { const a = random() * TAU, v = size * (1.5 + 3 * random()); this.add({ kind: 'bit', x, y, high, vx: cos(a) * v, vy: sin(a) * v, r0: 2 + random() * size * 0.045, life: 0.7 + random() * 0.8, spin: random() * 14 - 7, col: ['#dccfb0', '#46434c', '#5b5860', '#d0a04a'][i % 4] }); }
      this.kick = max(this.kick, min(1, size / 260));
    }
    // A hit of the player on a part: cyan, or green where the shield or the lids took it.
    spark(p, stopped) {
      const A = art(), high = p.kind === 'missile' ? 0 : this.lift(p) + 16 * this.zoom, col = stopped ? '#d6ff7a' : '#9fe8ff', x = p.x + (random() - 0.5) * 20; this.add({ kind: 'glow', pic: stopped ? A.green : A.cyan, x, y: p.y, high, r0: 26, r1: 8, life: 0.14 });
      for (let i = 0; i < (stopped ? 3 : 5); i++) { const a = random() * TAU, v = 60 + 160 * random(); this.add({ kind: 'line', x, y: p.y, high, vx: cos(a) * v, vy: sin(a) * v, r0: 1.6, life: 0.22 + random() * 0.15, col }); }
    }

    // ── what the fight says ──
    hear(e, ship) {
      const { fight } = this, p = e.part, pic = p && this.pics.get(p), high = p ? this.lift(p) : 0, A = art();
      if (e.type === 'warn') sfx('aim');
      else if (e.type === 'shot') { this.rounds.push({ part: p, t: 0 }); pic.fire(onScreen(p.a)); sfx('tick'); }
      else if (e.type === 'fire') {
        const a = onScreen(e.angle), at = this.top(p); pic.fire(a); sfx(p.kind === 'ion' ? 'beam' : p.kind === 'flak' ? 'crunch' : 'whoosh'); const m = pic.muzzle(a); for (const q of fight.missiles) if (q.by === p && q.t === 0) { q.dx = at.x + m.x - this.X(q.x); q.dy = at.y + m.y - this.Y(q.y); }
        this.add({ kind: 'glow', pic: A.green, x: e.x, y: e.y, high: high + 14 * this.zoom, r0: 50, r1: 14, life: 0.2 });
        if (p.kind === 'launcher' && !this.told.key && fight.links.some(l => l.live && l.from.kind === 'generator')) { this.told.key = 1; this.tell('Their missile is your key: stay close to the generator and let it come to you', 9); }
      }
      else if (e.type === 'hit') { if (e.what !== 'gun') { sfx('crunch'); this.say(ship.x, ship.y - 30, '-' + round(e.dmg), '#ff8f6b'); this.kick = max(this.kick, 0.25); } }
      else if (e.type === 'blast') {
        if (e.by === 'missile') { this.boom(e.x, e.y, 62, 6); sfx('crunch'); return; }
        const at = fight.parts.find(q => q.x === e.x && q.y === e.y); this.boom(e.x, e.y, e.size * (e.by === 'end' ? 1 : 1.1), at ? this.lift(at) : 0, true); sfx('boom');
        if (e.by === 'end') { this.end = 0; this.kick = 1.6; for (let i = 0; i < 9; i++) this.later(0.1 + i * 0.12, () => { const a = i * 2.4, r = 60 + 26 * i; this.boom(e.x + r * cos(a), e.y + r * sin(a), 120, 0, i % 2); if (i % 3 === 0) sfx('boom'); }); }
      }
      else if (e.type === 'strip') { sfx('crunch'); this.say(p.x, p.y - 40, 'ARMOUR GONE', '#ffd27a'); for (let i = 0; i < 9; i++) this.add({ kind: 'bit', x: p.x, y: p.y, high: high + 10, vx: random() * 340 - 170, vy: random() * 300 - 200, r0: 6, life: 1.1, spin: 9 * random() - 4, col: '#dccfb0' }); }
      else if (e.type === 'broke') { pic.destroy(); pic.fell = this.time; this.say(p.x, p.y - 50, KIND[p.kind].name + ' DOWN', '#d6ff7a'); if (p.downT > 0) this.tell(`One twin is down: the other one within ${SITE_FIGHT.pair} s, or it starts again`, 6); }
      else if (e.type === 'key') { this.say(p.x, p.y - 80, 'BROKEN BY THEIR OWN MISSILE', '#ffffff'); this.tell('Their missile did it. That works every time', 6); }
      else if (e.type === 'shieldDown') { sfx('powerDown'); this.later(0.75, () => { this.say(p.x, p.y - 60, 'SHIELD DOWN', '#d6ff7a'); this.add({ kind: 'ring', x: p.x, y: p.y, high: this.lift(p), r0: 90, r1: 170, life: 0.7, acid: 1 }); }); }
      else if (e.type === 'restart') { pic.rest(); this.pics.set(p, this.stand(p)); sfx('warn'); this.tell('Too slow: the twin runs again', 5); }
      else if (e.type === 'open') { sfx('powerDown'); this.say(p.x, p.y - 90, 'THE CORE OPENS', '#d6ff7a'); this.tell('Everything else is down. Take the core', 6); }
      else if (e.type === 'dim' && !this.told.dim) { this.told.dim = 1; this.tell('The mast is down: the turrets see half as far', 5); }
      else if (e.type === 'blocked') pic.hit(ship ? atan2((ship.y - p.y) * P, ship.x - p.x) : 0);
      else if (e.type === 'fall') this.hint = ['', 0];
    }

    step(dt, ship) {
      const { fight, fx } = this; this.time += dt; this.kick = max(0, this.kick - dt * 1.9); if (this.end !== null) this.end += dt; for (const w of this.wait.splice(0)) if ((w.t -= dt) <= 0) w.f(); else this.wait.push(w);
      for (const m of fight.missiles) if ((m.puff = (m.puff || 0) - dt) <= 0) { m.puff = 0.035; const q = exp(-m.t * 5); this.add({ kind: 'smoke', pic: art().smoke[floor(random() * 3)], x: m.x - cos(m.a) * 15 + (m.dx || 0) * q / this.zoom, y: m.y - sin(m.a) * 15 + (m.dy || 0) * q / this.zoom / P, r0: 4, r1: 15, life: 0.75, thin: 1.25, vx: random() * 16 - 8, vy: random() * 16 - 8 }); }
      for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; if (f.t >= f.life) { fx[i] = fx[fx.length - 1]; fx.pop(); continue; } const d = exp(-dt * (f.kind === 'bit' ? 0.8 : 3.4)); f.vx *= d; f.vy *= d; f.x += f.vx * dt; f.y += f.vy * dt; }
      this.texts = this.texts.filter(t => (t.t += dt) < 1.5); this.rounds = this.rounds.filter(q => (q.t += dt) < 0.14);
      for (const [p, pic] of this.pics) {
        pic.damage = p.dead ? 0.6 : p.armour > 0 ? 0.3 * (1 - p.armour / p.armourMax) : 0.42 + 0.5 * (1 - p.hull / p.hullMax); pic.stripped = p.armour <= 0 ? 1 : 0; pic.open = p.guarded === 'lids' ? 0 : 1; pic.alarm = p.sees || p.mode === 'warn' ? 1 : 0; pic.power = fight.armed ? p.pace : 0.4 * this.glow; if (p.turret) pic.aim = onScreen(p.a);
        pic.hold = p.guarded === 'shield' && !p.dead ? 1 : pic.hold > 0 && fight.links.some(l => l.to === p && this.since(l.from) < FELL) ? 1 : 0;   // the shield stands until the dark has reached it
        pic.advance(dt);
      }
      for (const { pic } of this.bodies) { pic.power = this.glow; pic.advance(dt); }
      if (this.thing) { const { kind, done } = fight.thing, pic = this.thing; pic.stripped = kind === 'vein' ? +done : kind === 'hatch' ? +!done : 0; pic.open = kind === 'hatch' ? +done : 1; pic.power = done || kind === 'recorder' ? 1 : 0.4; pic.advance(dt); }
    }
    since(p) { const f = this.pics.get(p).fell; return f ? this.time - f : 9; }

    // ── drawing ──
    render(dpr) {
      const { fight, zoom, W, H, seen } = this, near = (o, r) => { const x = this.X(o.x), y = this.Y(o.y); return x > -r * zoom && x < W + r * zoom && y > -r * 1.4 * zoom && y < H + r * zoom; }; seen.length = 0;
      for (const { b, pic } of this.bodies) if (near(b, 220)) seen.push(pic); for (const [p, pic] of this.pics) if (near(p, 160)) seen.push(pic); if (this.thing && near(fight.thing, 120)) seen.push(this.thing); if (seen.length) SiteRig.render(seen, zoom, dpr);
    }
    zone(g, p, r, a0 = 0, a1 = TAU) { const part = a1 - a0 < TAU - 0.01; g.beginPath(); if (part) g.moveTo(this.X(p.x), this.Y(p.y)); g.ellipse(this.X(p.x), this.Y(p.y), r * this.zoom, r * this.zoom * P, 0, a0, a1); if (part) g.closePath(); }
    under(g, ship) {
      const { fight, zoom, seen, time } = this; this.threats(g); for (const { b, pic } of this.bodies) if (seen.includes(pic)) pic.draw(g, this.X(b.x), this.Y(b.y));
      for (const l of fight.links) {
        const a = this.pics.get(l.from), b = this.pics.get(l.to); if (!seen.includes(a) && !seen.includes(b)) continue; const A = this.top(l.from), B = this.top(l.to), sa = a.place(a.def.socket), sb = b.place(b.def.socket), s = sign(B.x - A.x), f = this.since(l.from) / FELL;
        SiteRig.cable(g, { x: A.x + sa.x + s * 24 * zoom, y: A.y + sa.y }, { x: B.x + sb.x - s * 26 * zoom, y: B.y + sb.y }, { on: l.to.dead && f >= 1 ? 0 : l.does === 'power' ? 0.6 : 1, cut: l.from.dead ? clamp(f, 0, 1) : 0, t: time, k: zoom * 1.05 });
      }
      for (const [p, pic] of this.thing ? [...this.pics, [fight.thing, this.thing]] : this.pics) if (seen.includes(pic)) { const at = this.top(p), r = pic.width * 0.42; g.fillStyle = 'rgba(4,4,8,.34)'; g.beginPath(); g.ellipse(at.x + r * 0.13, at.y + r * 0.2, r, r * 0.6, 0, 0, TAU); g.fill(); pic.draw(g, at.x, at.y); }
      this.berths(g); this.warnings(g, ship); this.effects(g, true);
    }
    // The berths of the guards: a ring with four lamps, lit while there are guards.
    berths(g) {
      const { fight, zoom, time } = this, lit = fight.guards > 0; if (!lit && fight.armed && fight.phase === 'cleared') return;
      for (const [i, b] of (fight.berths || []).entries()) {
        if (i >= fight.crewed) break; const x = this.X(b.x), y = this.Y(b.y), r = 25 * zoom; if (x < -r || x > this.W + r || y < -r || y > this.H + r) continue;
        g.strokeStyle = 'rgba(201,162,74,.5)'; g.lineWidth = max(1, 2 * zoom); g.beginPath(); g.ellipse(x, y, r, r * P, 0, 0, TAU); g.stroke();
        g.fillStyle = lit ? `rgba(214,255,122,${0.55 + 0.4 * sin(time * 3 - i)})` : 'rgba(120,120,120,.5)'; for (let k = 0; k < 4; k++) { const a = PI / 4 + k * PI / 2, s = max(1.2, 2.4 * zoom); g.fillRect(x + r * cos(a) - s / 2, y + r * P * sin(a) - s / 2, s, s); }
      }
    }
    // The same site without its models, while they are made or where there is no WebGL: plain shapes.
    plain(g, ship) {
      const { fight, zoom } = this, shape = (x, y, r, n, a, f) => { g.beginPath(); for (let i = 0; i < n; i++) { const q = a + i * TAU / n, k = r * f(i); g.lineTo(x + k * cos(q), y + k * sin(q) * P); } g.closePath(); }; this.threats(g);
      for (const { b } of this.bodies) {
        const { stuff } = SiteRig.MODELS[b.model], x = this.X(b.x), y = this.Y(b.y), r = b.r * 1.15 * zoom, stone = stuff === 'rock', bone = stuff === 'stone';
        for (const [k, dy, col] of [[1, 0.14, stone ? '#4b443c' : bone ? '#2c2a33' : '#3d2a22'], [0.94, -0.06, stone ? '#83796a' : bone ? '#55515e' : '#7a5340']]) {
          if (stone) shape(x, y + dy * r, r * k, 11, b.turn, i => 0.86 + 0.2 * abs(sin(i * 5.3 + b.x))); else if (bone) shape(x, y + dy * r, r * k, 8, PI / 8, () => 1); else shape(x, y + dy * r, r * k * 1.15, 6, b.turn, i => i % 3 ? 0.72 : 1.1);
          g.fillStyle = col; g.fill();
        }
        if (bone) { g.strokeStyle = '#c9a24a'; g.lineWidth = max(1, 3 * zoom); g.stroke(); }
      }
      for (const p of fight.parts) { const at = this.top(p), r = p.r * zoom * 0.7; shape(at.x, at.y, r, p.turret ? 3 : 6, p.turret ? onScreen(p.a) : 0, () => 1); g.fillStyle = p.dead ? '#3a3636' : p.turret ? '#a6f02a' : fight.armed ? '#ffb040' : '#8f8470'; g.fill(); }
      if (fight.thing) { const at = this.top(fight.thing); shape(at.x, at.y, 26 * zoom, 4, 0, () => 1); g.fillStyle = fight.thing.done ? '#5b5860' : '#d6ff7a'; g.fill(); }
      this.warnings(g, ship);
    }
    // How far each turret reaches, and where it looks.
    threats(g) {
      for (const p of this.fight.parts) {
        if (!p.turret || p.dead || this.fight.phase !== 'fight') continue; const r = this.fight.range(p), x = this.X(p.x), y = this.Y(p.y), R = r * this.zoom; if (x < -R || x > this.W + R || y < -R || y > this.H + R) continue; const hot = p.sees, col = hot ? '255,86,60' : '166,240,42';
        this.zone(g, p, r); g.setLineDash([7, 9]); g.lineDashOffset = -this.time * 14; g.lineWidth = 1.3; g.strokeStyle = `rgba(${col},${hot ? 0.55 : 0.3})`; g.stroke(); g.setLineDash([]); if (p.pace <= 0) continue;
        const half = (p.kind === 'flak' ? KIND.flak.cone : SITE_FIGHT.sight) * PI / 180, d = g.createRadialGradient(x, y, 0, x, y, R); d.addColorStop(0, `rgba(${col},${hot ? 0.20 : 0.17})`); d.addColorStop(1, `rgba(${col},0.015)`); this.zone(g, p, r, p.a - half, p.a + half); g.fillStyle = d; g.fill();
      }
    }
    // The warning: a line from the muzzle that closes in, thick for the beam, a red cone for the flak.
    warnings(g, ship) {
      const { fight, zoom, time } = this, A = art();
      for (const p of fight.parts) {
        if (p.dead || p.mode !== 'warn' || !ship) continue; const K = KIND[p.kind], u = p.modeT / K.warn, a = p.a, at = this.top(p), m = this.pics.get(p).muzzle(onScreen(a)), x = at.x + m.x, y = at.y + m.y, r = fight.range(p), ex = p.x + cos(a) * r, ey = p.y + sin(a) * r, on = 0.45 + 0.55 * (sin(time * (14 + 30 * u)) > 0); g.globalCompositeOperation = 'lighter';
        if (p.kind === 'flak') { const h = K.cone * PI / 180; this.zone(g, p, r, a - h, a + h); g.fillStyle = `rgba(255,60,30,${0.12 + 0.2 * u * on})`; g.fill(); }
        else {
          const homing = p.kind === 'launcher', f = homing ? 1 : fight.block(p.x, p.y, ex, ey, [p.on]), hx = homing ? this.X(ship.x) : this.X(p.x + (ex - p.x) * f), hy = homing ? this.Y(ship.y) : this.Y(p.y + (ey - p.y) * f); g.strokeStyle = `rgba(255,70,45,${0.35 + 0.5 * u * on})`; g.lineWidth = homing ? 1.6 : 1 + 5 * u; if (homing) g.setLineDash([9, 6]); g.beginPath(); g.moveTo(x, y); g.lineTo(hx, hy); g.stroke(); g.setLineDash([]);
          if (homing) { const q = (34 - 14 * u) * (0.8 + zoom * 0.4); g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(hx, hy, q, i * PI / 2 + time * 2, i * PI / 2 + time * 2 + 0.9); g.stroke(); } }
        }
        const s = (10 + 26 * u) * zoom * (p.kind === 'ion' ? 2 : 1.2); g.drawImage(p.kind === 'ion' ? A.green : A.red, x - s, y - s, s * 2, s * 2); g.globalCompositeOperation = 'source-over';
      }
    }
    effects(g, smoke) {
      const { zoom, W, H } = this;
      for (const f of this.fx) {
        if ((f.kind === 'smoke') !== smoke || f.wait > f.t) continue; const u = f.t / f.life, x = this.X(f.x), y = this.Y(f.y) - f.high, r = (f.r0 + (f.r1 - f.r0) * (1 - (1 - u) ** 2)) * zoom; if (x < -r || x > W + r || y < -r || y > H + r) continue; g.globalCompositeOperation = f.kind === 'smoke' || f.kind === 'bit' ? 'source-over' : 'lighter';
        if (f.kind === 'smoke' || f.kind === 'fire') { g.globalAlpha = f.kind === 'fire' ? (1 - u) ** 0.8 : min(1, min(1, u * 6) * (1 - u) * (f.thin || 0.9)); g.save(); g.translate(x, y); g.rotate(f.a + f.spin * f.t); g.drawImage(f.pic, -r, -r, r * 2, r * 2); g.restore(); }
        else if (f.kind === 'glow') { g.globalAlpha = 1 - u; g.drawImage(f.pic, x - r, y - r, r * 2, r * 2); }
        else if (f.kind === 'ring') { g.globalAlpha = (1 - u) ** 1.5; g.lineWidth = max(1, 9 * (1 - u) * zoom); g.strokeStyle = f.acid ? '#c8ff50' : '#ffc070'; g.beginPath(); g.ellipse(x, y, r, r * P, 0, 0, TAU); g.stroke(); }
        else if (f.kind === 'bit') { g.globalAlpha = min(1, 3 - 3 * u); g.fillStyle = f.col; g.save(); g.translate(x, y); g.rotate(f.a + f.spin * f.t); g.beginPath(); const q = f.r0 * zoom + 0.6; g.moveTo(-q, -q * 0.6); g.lineTo(q, -q); g.lineTo(q * 0.5, q); g.closePath(); g.fill(); g.restore(); }
        else { g.globalAlpha = 1 - u; g.strokeStyle = f.col; g.lineWidth = f.r0; g.beginPath(); g.moveTo(x, y); g.lineTo(x - f.vx * 0.05 * zoom, y - f.vy * 0.05 * zoom); g.stroke(); }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    over(g, ship, { lock = null, locked = true, block = '' } = {}) {
      const { fight, zoom } = this, A = art();
      for (const m of fight.missiles) { const q = exp(-m.t * 5), x = this.X(m.x) + (m.dx || 0) * q, y = this.Y(m.y) + (m.dy || 0) * q, a = onScreen(m.a), s = (15 + 4 * random()) * (0.6 + zoom * 0.6); g.globalCompositeOperation = 'lighter'; g.drawImage(A.glow, x - cos(a) * 15 * zoom - s, y - sin(a) * 15 * zoom - s, s * 2, s * 2); g.globalCompositeOperation = 'source-over'; if (this.built) this.reel.draw(g, x, y, a, 0.55 + zoom * 0.55); }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const b of fight.beams) { const at = this.top(b.part), m = this.pics.get(b.part).muzzle(onScreen(atan2(b.y1 - b.y, b.x1 - b.x))), x1 = this.X(b.x1), y1 = this.Y(b.y1), k = (1 - b.t / b.life) ** 0.6; for (const [w, c] of [[40, `rgba(120,200,20,${0.25 * k})`], [20, `rgba(166,240,42,${0.55 * k})`], [8, `rgba(246,255,214,${k})`]]) { g.lineWidth = w * zoom * (0.7 + 0.3 * k); g.strokeStyle = c; g.beginPath(); g.moveTo(at.x + m.x, at.y + m.y); g.lineTo(x1, y1); g.stroke(); } const s = 60 * zoom * k; g.drawImage(A.green, x1 - s, y1 - s, s * 2, s * 2); }
      for (const q of fight.pellets) { const x = this.X(q.x), y = this.Y(q.y) - 14 * zoom * (1 - q.t / q.life); g.strokeStyle = 'rgba(255,190,90,.9)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - q.vx * 0.028 * zoom, y - q.vy * 0.028 * zoom * P); g.stroke(); g.drawImage(A.glow, x - 7, y - 7, 14, 14); }
      // the light gun: a short streak on its way to the ship
      if (ship) for (const q of this.rounds) { const x1 = this.X(ship.x), y1 = this.Y(ship.y), at = this.top(q.part), m = this.pics.get(q.part).muzzle(atan2(y1 - at.y, x1 - at.x)), x = at.x + m.x, y = at.y + m.y, u = q.t / 0.14, v = max(0, u - 0.45); g.strokeStyle = `rgba(214,255,122,${0.85 - 0.4 * u})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x + (x1 - x) * v, y + (y1 - y) * v); g.lineTo(x + (x1 - x) * u, y + (y1 - y) * u); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt'; this.effects(g, false); this.signs(g, ship, lock, locked, block);
      if (this.end !== null && this.end < 0.6) { g.fillStyle = `rgba(240,255,210,${0.6 * (1 - this.end / 0.6) ** 2})`; g.fillRect(-20, -20, this.W + 40, this.H + 40); }
    }
    // The one thing to do here is open to the ship: near enough, the guards gone, not done yet.
    near(ship) { const { thing, guards } = this.fight; return !!(thing && !thing.done && !guards && ship && hypot(ship.x - thing.x, ship.y - thing.y) < SITE_THINGS[thing.kind].reach); }
    signs(g, ship, lock, locked, block) {
      const { fight, zoom, time, W } = this, on = fight.phase === 'fight', goal = on && ship ? fight.next(ship) : null;
      if (on) for (const p of fight.parts) {
        if (p.dead && !(p.downT > 0)) continue; const at = this.top(p), y = at.y + (SiteRig.MODELS[p.kind].width * 0.27 + 12) * zoom + 8, w = 54;
        if (p.dead) { label(g, 'RESTARTS IN ' + ceil(p.downT), at.x, y, '#ffb040'); bar(g, at.x, y + 9, w, p.downT / SITE_FIGHT.pair, '#ffb040'); continue; }
        label(g, KIND[p.kind].name, at.x, y, p === goal ? '#d6ff7a' : '#c9d3e0', 9.5); if (p.guarded) label(g, p.guarded === 'lids' ? 'SHUT' : '⛨ SHIELDED', at.x, y + 12, '#a6f02a', 9.5); else { bar(g, at.x, y + 8, w, p.armour / p.armourMax, '#ffb040'); bar(g, at.x, y + 14, w, p.hull / p.hullMax, '#ff5060'); }
        if ((p.kind === 'generator' || p.kind === 'twin') && p.jam > 0.02) { const hug = SITE_FIGHT.missile.hug * zoom; g.lineWidth = 2.5; g.strokeStyle = p.jam >= 1 ? `rgba(255,255,255,${0.6 + 0.3 * sin(time * 8)})` : 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(this.X(p.x), this.Y(p.y), hug, hug * P, 0, -PI / 2, -PI / 2 + TAU * p.jam); g.stroke(); if (p.jam >= 1) label(g, fight.missiles.length ? 'LET IT COME' : 'MISSILES BLIND HERE', at.x, at.y - 62 * zoom - 12, '#ffffff'); }
      }
      if (this.near(ship)) { const { kind } = fight.thing, at = this.heart(fight.thing), r = 34 * zoom * (1 + 0.12 * sin(time * 6)) + 8; g.strokeStyle = '#d6ff7a'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(at.x, at.y, r, i * PI / 2 + 0.4, i * PI / 2 + 1.17); g.stroke(); } label(g, SITE_THINGS[kind].sign, at.x, at.y - r - 9, '#d6ff7a', 11); }
      if (goal && !lock) { const at = this.heart(goal), r = goal.r * zoom * 1.5 * (1 + 0.12 * sin(time * 6)); g.strokeStyle = '#d6ff7a'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(at.x, at.y, r, i * PI / 2 + 0.4, i * PI / 2 + 1.17); g.stroke(); } label(g, 'TAP TO LOCK', at.x, at.y - r - 9, '#d6ff7a', 11); }
      if (lock) { const at = this.heart(lock), r = max(14, lock.r * zoom * (locked ? 1.35 : 1.8 + 0.2 * sin(time * 20))), y = at.y; g.strokeStyle = block ? '#8fa3b8' : '#4ad2ff'; g.lineWidth = 2; g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(at.x + a * r, y + b * r * 0.55); g.lineTo(at.x + a * r, y + b * r); g.lineTo(at.x + a * r * 0.55, y + b * r); } g.stroke(); if (block) label(g, block, at.x, y - r - 8, block === 'SHIELDED' || block === 'SHUT' ? '#a6f02a' : '#c9d3e0'); }
      for (const m of fight.missiles) if (lock !== m) { const x = this.X(m.x), y = this.Y(m.y), r = 13 + 2 * sin(time * 12); g.strokeStyle = 'rgba(255,96,60,.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); }
      // marks at the edge for everything that is out of the picture
      for (const q of fight.pointers(this.view(22, 176, 22, 172))) {
        const t = q.target; if (this.inView(t.x, t.y, 10)) continue; const hot = t.kind === 'missile' || t.mode === 'warn', x = this.X(q.x), y = this.Y(q.y), big = hot ? 13 : t === goal ? 12 : 8; g.save(); g.translate(x, y); g.rotate(onScreen(q.angle)); g.fillStyle = hot ? '#ff5a3c' : t === goal ? '#d6ff7a' : 'rgba(180,195,210,.75)'; g.strokeStyle = '#05070d'; g.lineWidth = 2; g.beginPath(); g.moveTo(big, 0); g.lineTo(-big * 0.7, -big * 0.75); g.lineTo(-big * 0.3, 0); g.lineTo(-big * 0.7, big * 0.75); g.closePath(); g.stroke(); g.fill(); g.restore();
        if (hot || t === goal) label(g, NAMES[t.kind].name, clamp(x, 44, W - 44), y + 18, hot ? '#ff8f6b' : '#d6ff7a', 9.5);
      }
      for (const t of this.texts) label(g, t.s, this.X(t.x), this.Y(t.y) - 30 * t.t - 26 * zoom, t.col, 11.5, min(1, 3 - 2 * t.t));
    }
    line(ship) {
      const { fight } = this; if (this.hint[0] && this.time < this.hint[1]) return this.hint[0]; if (this.near(ship)) return SITE_THINGS[fight.thing.kind].line; const goal = fight.phase === 'fight' && ship ? fight.next(ship) : null; if (!goal) return '';
      if (fight.links.some(l => l.from === goal && l.to.guarded === 'shield')) return goal.kind === 'twin' ? `⚠ Shield holds: break both generators within ${SITE_FIGHT.pair} s` : '⚠ Shield holds: break the generator first';
      const was = fight.links.some(l => l.to === goal && l.does === 'shield') ? 'Shield is down: t' : 'T';
      return { launcher: was + 'ake out the launcher' + (was === 'T' ? ', shoot its missiles down' : ''), ion: was + 'ake out the ion cannon', mast: 'Break the mast and the turrets see half as far', flak: was + 'ake out the flak turret: come from the side', core: 'The core is open: finish it' }[goal.kind] || 'Break the ' + KIND[goal.kind].name.toLowerCase();
    }
  }
  // Words in as few lines of even length as the room allows; bottom: y of the last line.
  let kept = {};   // the last words, laid out
  function rowsOf(g, s, room) {
    g.font = 'bold 12' + FONT; const full = g.measureText(s).width, fit = full > room ? max(full / ceil(full / room) * 1.15, 120) : room, rows = ['']; for (const w of s.split(' ')) if (g.measureText(rows[rows.length - 1] + ' ' + w).width > fit) rows.push(w); else rows[rows.length - 1] += (rows[rows.length - 1] ? ' ' : '') + w; return rows;
  }
  function lines(g, s, x, bottom, room) {
    if (kept.s !== s || kept.room !== room) kept = { s, room, rows: rowsOf(g, s, room) }; const { rows } = kept; rows.forEach((r, i) => label(g, r, x, bottom - (rows.length - 1 - i) * 16, '#ffe0a0', 12));
  }
  return { create: fight => new View(fight), onScreen, label, lines, art, models };
})();
