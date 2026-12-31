// ambient.js — small life for the walkable worlds: critters, drifting specks, grass that sways, footprints.
//
// A world is plain data (Ambient.WORLDS). start() makes one running layer with its own seeded dice; the
// layer never touches the map, it only asks what the ground is. No DOM is needed except for the glows.
//
//   const life = Ambient.start('dusk', {
//     seed: 7,                       // the same seed gives the same start
//     ground: (tx, ty) => 'soft',    // 'soft' open ground, 'dust' paving or road, 'wet' water or lava, 'bed' soil,
//                                    // 'solid' anything standing there
//     lamps: [{ x, y, h }],          // lanterns: foot in world px, height of the light (40)
//     plants: false,                 // the ground has its own tufts: none of these
//     still: false,                  // default: the player's reduced motion setting. Only what stands still remains
//   });
//   life.weather = 'clear';          // anything else sends the animals home and doubles the wind
//   life.step(dt, x0, y0, x1, y1, people, night);  // the view in world px; people[0] is the hero ({ x, y, dir }); night 0 .. 1
//   life.foot(x, y, heading, side);  // at each footfall of the hero, side -1 or 1
//   life.below(ctx);                 // after the ground, before anything that stands (ctx in world px)
//   life.above(ctx);                 // after everything that stands, before the night tint
//   life.glow(ctx);                  // after the night tint
//   Ambient.forget();                // the graphics process was lost: every running layer paints its glows again
const Ambient = (() => {
  'use strict';
  const { sin, cos, abs, min, max, floor, hypot, atan2, imul, PI } = Math, TAU = PI * 2, TILE = 48, EDGE = 50;   // EDGE: things come and go this far outside the view
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (a, b, k) => a + (b - a) * min(1, k), wrap = (v, a, w) => v - floor((v - a) / w) * w;
  const hash = (a, b, s) => { let h = imul(a | 0, 374761393) + imul(b | 0, 668265263) + imul(s | 0, 1442695041) | 0; h = imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

  // ── worlds ──────────────────────────────────────────────────────────────
  // plants   share of open tiles with a tuft; blades [shade, light]; h px; bloom: share with a flower; petals; cap: a glowing mushroom instead of a flower
  // glints   share of open tiles that sparkle now and then
  // haze     share of liquid tiles with warm air over them
  // flyers   [{ n, wings: [[wing, spot], ...], size, when, lamp: likes lanterns }]
  // birds, lizards   { n, colours }; tumble: seconds between tumbleweeds; wisps: how many sand streamers
  // drift    [{ n, shape, col, r, life, dx, dy: px over a life, sway, a, glow, when }]; n is for a phone screen
  // bugs     fireflies at each lantern; breath: seconds between breaths; comet: seconds between shooting stars
  // foot     soft, dust: { print, rim, a, life, puff, slow }
  const WORLDS = {
    mira: {
      plants: { p: 0.2, blades: ['#4f8f34', '#86c24e'], h: 13, bloom: 0.4, petals: ['#fff6e4', '#f58aa9', '#f7c747', '#b99be6'], eye: '#ffd24f' },
      flyers: [{ n: 4, wings: [['#f2923a', '#ffd79a'], ['#f8efd8', '#f2b84a'], ['#6fb1ee', '#d9eeff']], size: 1, when: 'day' }],
      birds: { n: 3, body: '#5b9fd0', belly: '#ffe3c2', wing: '#3f7fb3', beak: '#f2a03c' },
      drift: [{ n: 5, shape: 'fluff', col: '#fffdf0', r: 1.7, life: 11, dx: 120, dy: 26, sway: 14, a: 0.75, when: 'day' }], bugs: 2, bug: '#ffe27a',
      foot: { soft: { puff: '#a9cf72' }, dust: { puff: '#d6bd94' } },
    },
    cinder: {
      plants: { p: 0.1, blades: ['#5c3338', '#a5483a'], h: 12, tip: '#ff8a3c' }, haze: 0.4,
      drift: [{ n: 9, shape: 'dot', col: '#ff9a3c', r: 1.5, life: 6, dx: 26, dy: -120, sway: 12, a: 0.95, glow: 9 }, { n: 7, shape: 'flake', col: '#c9c0bd', r: 2, life: 9, dx: -40, dy: 110, sway: 16, a: 0.6 }],
      foot: { soft: { print: '#17141a', rim: '#6f676c', a: 0.4, life: 8, puff: '#8a8286' }, dust: { puff: '#8a8286' } },
    },
    sorn: {
      plants: { p: 0.08, blades: ['#a8843c', '#d9bd68'], h: 13 }, wisps: 5, lizards: { n: 2, body: '#b0673c', stripe: '#4fb0a4' }, tumble: 16,
      drift: [{ n: 4, shape: 'dot', col: '#fff0c4', r: 1.1, life: 5, dx: 170, dy: 12, sway: 6, a: 0.7 }],
      foot: { soft: { print: '#a8773a', rim: '#ffeec2', a: 0.42, life: 9, puff: '#f2dcab' }, dust: { puff: '#ead2a0' } },
    },
    dusk: {
      plants: { p: 0.08, blades: ['#4f7f88', '#cfe6ee'], h: 11 }, glints: 0.16, breath: 3.4, bugs: 4, bug: '#ffd27a',
      foot: { soft: { print: '#8fa3cc', rim: '#ffffff', a: 0.55, life: 16, puff: '#ffffff' }, dust: { puff: '#f2f5fb' } },
    },
    vesper: {
      plants: { p: 0.2, blades: ['#2f7a46', '#66b85a'], h: 15, bloom: 0.3, cap: '#58e6d2' },
      flyers: [{ n: 4, wings: [['#d9cdf2', '#8f78c8'], ['#cfeedd', '#5fae92']], size: 0.85, lamp: 1 }],
      drift: [{ n: 9, shape: 'dot', col: '#8ff5e0', r: 1.5, life: 9, dx: 24, dy: -70, sway: 16, a: 0.8, glow: 10 }, { n: 3, shape: 'leaf', col: '#7cb648', r: 5, life: 7, dx: 60, dy: 150, sway: 26, a: 0.95 }],
      foot: { soft: { puff: '#8fcf7a' }, dust: { puff: '#c9ad88' } },
    },
    selene: {
      glints: 0.05, comet: 17,
      drift: [{ n: 9, shape: 'fluff', col: '#ffffff', r: 1.4, life: 13, dx: 30, dy: -34, sway: 10, a: 0.65 }, { n: 4, shape: 'orb', col: '#a6f0dc', r: 2.6, life: 15, dx: 70, dy: -30, sway: 34, a: 0.85, glow: 22 }],
      foot: { soft: { print: '#87938f', rim: '#f6faf7', a: 0.5, life: 24, puff: '#eef3ef', slow: 1 }, dust: { puff: '#eef3ef', slow: 1 } },
    },
  };

  // ── glows: one soft picture for each colour ─────────────────────────────
  let halos = {}; const forget = () => { halos = {}; };   // looked up at every use: after a lost graphics process they are blank, and forget() has them painted anew
  function halo(col) {
    if (halos[col] || typeof document === 'undefined') return halos[col] || null; const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'), n = parseInt(col.slice(1), 16), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    for (const [t, a] of [[0, 0.75], [0.3, 0.3], [0.65, 0.07], [1, 0]]) g.addColorStop(t, 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'); x.fillStyle = g; x.fillRect(0, 0, 48, 48); return halos[col] = c;
  }

  // ── small shapes, each round its own foot or middle ─────────────────────
  const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, oval = (g, x, y, a, b, q = 0) => g.ellipse(x, y, a, b, q, 0, TAU);
  const shade = (g, x, y, a, b, k) => { g.globalAlpha = k; g.fillStyle = '#1a1c2a'; g.beginPath(); oval(g, x, y, a, b); g.fill(); };
  function blade(g, x, y, dx, h, lean, w) { const tx = x + dx + lean * h, ty = y - h * (1 - abs(lean) * 0.25), mx = x + dx * 0.4 + lean * h * 0.3, my = y - h * 0.55; g.moveTo(x - w, y); g.quadraticCurveTo(mx - w, my, tx, ty); g.quadraticCurveTo(mx + w, my, x + w, y); }
  function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * PI / 2; g.lineTo(x + cos(a) * r, y + sin(a) * r); g.lineTo(x + cos(a + PI / 4) * r * 0.24, y + sin(a + PI / 4) * r * 0.24); } g.fill(); }
  function wings(g, x, y, s, open, tilt, c) {
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(s, s); const w = 0.22 + 0.78 * open;
    for (let k = 0; k < 2; k++) { g.fillStyle = c[k]; g.beginPath(); for (let u = -1; u < 2; u += 2) if (k) { oval(g, u * 4.6 * w, -2.6, 1.7 * w, 1.6); } else { oval(g, u * 4 * w, -2.4, 4.3 * w, 3.6, u * -0.5); oval(g, u * 3 * w, 2.4, 3 * w, 2.7, u * 0.4); } g.fill(); }
    g.fillStyle = '#4a3528'; g.beginPath(); oval(g, 0, 0, 1.1, 4.2); g.fill(); g.restore();
  }
  function bird(g, x, y, d, c, peck, fly, beat) {
    g.save(); g.translate(x, y); g.scale(d, 1); if (!fly) { g.strokeStyle = c.beak; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-1.5, 0); g.lineTo(-1, -3.5); g.moveTo(1.8, 0); g.lineTo(1.4, -3.5); g.stroke(); g.translate(0, -3); g.rotate(peck * 0.75); g.translate(0, 3); } else g.rotate(-0.12);
    g.fillStyle = c.wing; g.beginPath(); g.moveTo(-5, -9.5); g.lineTo(-13.5, -9 - fly * 2); g.lineTo(-12.5, -5.8); g.lineTo(-4, -5); g.fill(); if (fly) { g.beginPath(); oval(g, -0.5, -9.5 - beat * 5, 3.6, 1.5 + abs(beat) * 6, -0.35); g.fill(); }
    g.fillStyle = c.body; g.beginPath(); oval(g, 0, -8, 7.4, 5.8); oval(g, 5, -13.4, 4.5, 4.4); g.fill(); g.fillStyle = c.belly; g.beginPath(); oval(g, 2.4, -6.2, 4.6, 3.6); oval(g, 6.4, -12, 2.4, 2.2); g.fill();
    g.fillStyle = c.beak; g.beginPath(); g.moveTo(8.8, -14.4); g.lineTo(12.4, -12.7); g.lineTo(8.8, -11.8); g.fill(); g.fillStyle = '#231a1c'; dot(g, 6.6, -14.4, 0.95); g.fillStyle = c.wing; g.beginPath(); if (fly) oval(g, -1.5, -9.5 - beat * 5.5, 4, 1.8 + abs(beat) * 6, 0.3); else oval(g, -2, -8.2, 4.9, 3.3, 0.35); g.fill();
    g.globalAlpha *= 0.3; g.fillStyle = '#ffffff'; g.beginPath(); oval(g, 3.8, -16, 2, 1, -0.4); g.fill(); g.restore();
  }
  function lizard(g, x, y, a, c, wag) {
    g.save(); g.translate(x, y); g.scale(1, 0.8); g.rotate(a); const w = sin(wag) * 2.4; g.lineCap = 'round'; g.strokeStyle = c.body; g.lineWidth = 1.7; g.beginPath(); for (let u = -1; u < 2; u += 2) { g.moveTo(4, 0); g.lineTo(5.5 + w * u * 0.7, u * 5); g.moveTo(-4, 0); g.lineTo(-5 - w * u * 0.7, u * 5); } g.stroke();
    g.fillStyle = c.body; g.beginPath(); g.moveTo(-5, -2.6); g.quadraticCurveTo(-11, -1 + w, -17, w * 1.6); g.quadraticCurveTo(-11, 2 + w, -5, 2.6); g.fill(); g.beginPath(); oval(g, 0, 0, 6.6, 3.3); oval(g, 8, -w * 0.2, 3.7, 2.8); g.fill(); g.strokeStyle = c.stripe; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-7, w * 0.4); g.lineTo(6, 0); g.stroke(); g.fillStyle = '#231a1c'; dot(g, 9, -2, 0.8); dot(g, 9, 2, 0.8); g.restore();
  }
  function weed(g, x, y, r, a) {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#a97d42'; dot(g, 0, 0, r * 0.94); g.lineWidth = 1.2; for (let k = 0; k < 2; k++) { g.strokeStyle = k ? '#dcb673' : '#8a6331'; g.beginPath(); for (let i = 0; i < 6; i++) { const b = i * 1.05 + k * 0.5, q = r * (0.5 + 0.12 * (i % 3)); g.moveTo(cos(b) * r * 0.45 + q, sin(b) * r * 0.45); g.arc(cos(b) * r * 0.45, sin(b) * r * 0.45, q, 0, 4.4); } g.stroke(); } g.restore();
  }

  // ── a running layer ─────────────────────────────────────────────────────
  function start(world, o = {}) {
    const D = WORLDS[world], seed = o.seed || 1, ground = o.ground || (() => 'soft'), lamps = o.lamps || [], still = o.still === undefined ? typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches : o.still;
    let dice = imul(seed, 2654435761) >>> 0; const rnd = () => { dice = dice + 0x6d2b79f5 >>> 0; let q = imul(dice ^ dice >>> 15, 1 | dice); q ^= q + imul(q ^ q >>> 7, 61 | q); return ((q ^ q >>> 14) >>> 0) / 4294967296; };
    let t = 0, x0 = 0, y0 = 0, x1 = 0, y1 = 0, night = 0, folk = [], live = 1, wind = 1, blow = 0, begun = false, nPrint = 0, nPuff = 0;
    const kind = (x, y) => ground(floor(x / TILE), floor(y / TILE)), open = (x, y) => { const k = kind(x, y); return k === 'soft' || k === 'dust'; }, when = w => w === 'day' ? 1 - night : w === 'night' ? night : 1, inView = (x, y, m) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;
    const near = (x, y) => { let d = 1e9; for (let i = 0; i < folk.length; i++) d = min(d, hypot(x - folk[i].x, y - folk[i].y)); return d; };
    const pool = (n, make) => Array.from({ length: still ? 0 : n }, (_, i) => make(i)), S = D.birds, Z = D.lizards;
    const flyers = (D.flyers || []).flatMap(F => pool(F.n, i => ({ F, c: F.wings[i % F.wings.length], x: 0, y: 0, a: 0, tx: 0, ty: 0, wait: 0, ph: rnd() * TAU, k: 0 })));
    const birds = pool(S ? S.n : 0, () => ({ s: 0, x: 0, y: 0, z: 0, fx: 0, fy: 0, u: 0, d: 1, wait: 0, act: 0, at: 0, hop: 0, jolt: 0 }));   // s: 0 away, 1 coming, 2 on the ground, 3 leaving
    const lizards = pool(Z ? Z.n : 0, () => ({ x: 0, y: 0, a: 0, v: 0, wait: 0, wag: 0, k: 0 })), ball = { on: false, x: 0, y: 0, k: 0, roll: 0, wait: 3 };
    const prints = Array.from({ length: 28 }, () => ({ x: 0, y: 0, a: 0, F: null, t0: 0 })), puffs = Array.from({ length: 24 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 1, grow: 0, col: '', a: 0, t0: 0, life: 0, low: false }));
    const drift = still ? [] : (D.drift || []).map((d, i) => Object.assign({ i: i + 1 }, d)), cap = D.plants && D.plants.cap, tufts = D.plants && o.plants !== false;
    const puff = (x, y, vx, vy, r, grow, col, a, life, low) => { const p = puffs[nPuff++ % puffs.length]; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.r = r; p.grow = grow; p.col = col; p.a = a; p.t0 = t; p.life = life; p.low = low; };

    // ── stepping ──
    // A free spot of open ground in the view, away from people; false when a few tries find none.
    const spot = { x: 0, y: 0 }, find = (away, m) => { for (let i = 0; i < 9; i++) { spot.x = x0 + m + rnd() * (x1 - x0 - 2 * m); spot.y = y0 + m + rnd() * (y1 - y0 - 2 * m); if (open(spot.x, spot.y) && near(spot.x, spot.y) > away) return true; } return false; };
    function aim(f) { const l = f.F.lamp && lamps.length && night > 0.4 ? lamps[floor(rnd() * lamps.length)] : null; if (l && inView(l.x, l.y, 0)) { f.tx = l.x + (rnd() - 0.5) * 70; f.ty = l.y + 14 + rnd() * 26; } else for (let i = 0; i < 6; i++) { f.tx = f.x + (rnd() - 0.5) * 300; f.ty = f.y + (rnd() - 0.5) * 300; if (kind(f.tx, f.ty) !== 'bed' && inView(f.tx, f.ty, 20)) break; } f.wait = 2 + rnd() * 4; }
    function stepFlyer(f, dt) {
      f.wait -= dt; if (f.wait < 0 || hypot(f.tx - f.x, f.ty - f.y) < 14) aim(f); let want = atan2(f.ty - f.y, f.tx - f.x); const ax = f.x + cos(f.a) * 30, ay = f.y + sin(f.a) * 30;
      for (let i = 0; i < folk.length; i++) { const dx = f.x - folk[i].x, dy = f.y - folk[i].y; if (abs(dx) < 48 && dy > -30 && dy < 66) want = atan2(dy - 18, dx || 1); }   // round people, whose heads are at flying height
      if (kind(ax, ay) === 'bed') want = atan2(f.y - ay, f.x - ax) + 0.6; f.a += atan2(sin(want - f.a), cos(want - f.a)) * min(1, dt * 3.2); const v = 27 + 13 * sin(t * 1.3 + f.ph); f.x = wrap(f.x + cos(f.a) * v * dt, x0 - EDGE, x1 - x0 + 2 * EDGE); f.y = wrap(f.y + sin(f.a) * v * dt * 0.8, y0 - EDGE, y1 - y0 + 2 * EDGE); f.k = ease(f.k, when(f.F.when) * live * (kind(f.x, f.y) === 'bed' ? 0.4 : 1), dt * 1.5);
    }
    function send(b, hx) { b.s = 3; b.u = 0; b.fx = b.x; b.fy = b.y; b.d = b.x >= hx ? 1 : -1; b.jolt = 0; }
    function stepBird(b, dt) {
      if (b.s === 0) { b.wait -= dt; if (b.wait < 0) { b.wait = 2; if (night < 0.4 && live > 0.9 && find(150, 50)) { b.s = 1; b.u = 0; b.x = spot.x; b.y = spot.y; b.d = spot.x > (x0 + x1) / 2 ? -1 : 1; b.fx = b.x - b.d * (x1 - x0) * 0.75; b.fy = b.y - 60 + rnd() * 120; } } return; }
      if (b.s === 1) { b.u += dt / 2.4; const e = 1 - (1 - min(1, b.u)) ** 2; b.z = 130 * (1 - e); if (b.u >= 1) { b.s = 2; b.z = 0; b.at = 0; b.act = 0; b.wait = 0.6 + rnd(); } else if (near(b.x, b.y) < 90) { const px = b.fx + (b.x - b.fx) * e, py = b.fy + (b.y - b.fy) * e, z = b.z; b.x = px; b.y = py; send(b, folk[0].x); b.fz = z; } return; }
      if (b.s === 3) { b.u += dt / 1.9; if (b.u >= 1) { b.s = 0; b.wait = 7 + rnd() * 12; } return; }
      b.at += dt; b.hop = 0; const d = near(b.x, b.y); if (!inView(b.x, b.y, 130)) { b.s = 0; b.wait = 3 + rnd() * 5; return; }
      if (b.jolt > 0) { b.jolt -= dt; if (b.jolt <= 0) { b.fz = 0; send(b, folk[0].x); } return; } if (d < 112 || night > 0.6 || live < 0.5) { b.jolt = 0.02 + rnd() * 0.28; return; }
      if (b.act === 2) { const u = b.at / 0.26; if (u < 1) { b.hop = sin(u * PI) * 5; const nx = b.x + b.d * 52 * dt, ny = b.y + b.dy * 26 * dt; if (open(nx, ny)) { b.x = nx; b.y = ny; } return; } }
      if (b.at > b.wait) { b.at = 0; const q = rnd(); b.act = q < 0.3 ? 0 : q < 0.62 ? 1 : 2; b.wait = b.act === 1 ? 0.95 : b.act === 2 ? 0.45 : 0.7 + rnd() * 1.6; if (b.act === 2) { if (rnd() < 0.35) b.d = -b.d; b.dy = rnd() * 2 - 1; } }
    }
    function stepLizard(z, dt) {
      z.wait -= dt; z.k = ease(z.k, (1 - night) * live, dt * 3); const scare = near(z.x, z.y) < 84; if (scare && z.v < 100 && folk.length) { z.a = atan2(z.y - folk[0].y, z.x - folk[0].x) + (rnd() - 0.5) * 0.9; z.v = 185; z.wait = 0.45 + rnd() * 0.3; }
      if (z.wait < 0) { if (z.v > 0) { z.v = 0; z.wait = 1.4 + rnd() * 3.2; } else { z.a += (rnd() - 0.5) * 2.2; z.v = 88; z.wait = 0.16 + rnd() * 0.3; } }
      if (z.v > 0) { const nx = z.x + cos(z.a) * z.v * dt, ny = z.y + sin(z.a) * z.v * dt; if (open(nx, ny)) { z.x = nx; z.y = ny; z.wag += dt * z.v * 0.22; } else z.a += 1.9; }
      if (!inView(z.x, z.y, EDGE + 40)) { const left = rnd() < 0.5; z.x = left ? x0 - 24 : x1 + 24; z.y = y0 + rnd() * (y1 - y0); z.a = left ? 0 : PI; z.v = 0; z.wait = 2 + rnd() * 6; }
    }
    function stepBall(dt) {
      if (!ball.on) { ball.wait -= dt * wind; if (ball.wait < 0) { ball.on = true; ball.x = x0 - 30; ball.y = y0 + (0.15 + rnd() * 0.7) * (y1 - y0); ball.k = 0; } return; }
      const v = 62 + 26 * sin(t * 0.9); let vy = 6 * sin(t * 0.7); for (let i = 0; i < folk.length; i++) { const dx = folk[i].x - ball.x, dy = ball.y - folk[i].y; if (dx > -20 && dx < 110 && abs(dy) < 40) vy += dy < 0 ? -46 : 46; } ball.x += v * dt; ball.y += vy * dt; ball.roll += v * dt / 11; ball.k = ease(ball.k, open(ball.x + 18, ball.y) ? 1 : 0, dt * 4); if (ball.x > x1 + 40 || ball.x < x0 - 200 || ball.y < y0 - 90 || ball.y > y1 + 90) { ball.on = false; ball.wait = D.tumble * (0.6 + rnd() * 0.8); }
    }
    function step(dt, a, b, c, d, people, dark = 0) {
      const t0 = t; t += dt; x0 = a; y0 = b; x1 = c; y1 = d; folk = people || folk; night = clamp(dark, 0, 1); const fair = api.weather === 'clear'; live = ease(live, fair ? 1 : 0, dt * 0.8); wind = ease(wind, fair ? 1 : 1.9, dt * 0.8); if (!still) blow += dt * (0.6 + 0.4 * wind);
      if (!begun) { begun = true; for (const f of flyers) { f.x = x0 + rnd() * (x1 - x0); f.y = y0 + rnd() * (y1 - y0); f.a = rnd() * TAU; f.k = when(f.F.when); aim(f); } for (const q of birds) if (night < 0.4 && find(150, 50)) { q.s = 2; q.x = spot.x; q.y = spot.y; q.d = rnd() < 0.5 ? -1 : 1; q.wait = rnd() * 2; } else q.wait = 4 + rnd() * 8; for (const z of lizards) { if (find(110, 20)) { z.x = spot.x; z.y = spot.y; } else z.x = -1e6; z.a = rnd() * TAU; z.wait = rnd() * 2; z.k = 1 - night; } }
      for (let i = 0; i < flyers.length; i++) stepFlyer(flyers[i], dt); for (let i = 0; i < birds.length; i++) stepBird(birds[i], dt); for (let i = 0; i < lizards.length; i++) stepLizard(lizards[i], dt); if (D.tumble && !still) stepBall(dt);
      if (D.breath && !still) for (let i = 0; i < folk.length; i++) { const p = folk[i], q = i * 1.37; if (floor((t + q) / D.breath) === floor((t0 + q) / D.breath) || !inView(p.x, p.y, 0)) continue; const a = p.dir === undefined ? PI / 2 : p.dir; if (sin(a) < -0.5) continue; const u = cos(a) < 0 ? -1 : 1; const mx = p.x + u * (abs(cos(a)) > 0.4 ? 14 : 10); for (let k = 0; k < 4; k++) puff(mx + (k & 1) * u * 4, p.y - 40 - (k & 1) * 2, u * 10, -6, (k < 2 ? 2.6 : 1.7) - (k & 1) * 0.5, k < 2 ? 5 : 4.4, k < 2 ? '#8fabdc' : '#ffffff', k < 2 ? 0.4 : 0.75, 1.6, false); }
    }
    function foot(x, y, heading, side) {
      const F = D.foot[kind(x, y)]; if (!F) return; const c = cos(heading), s = sin(heading), px = x - s * side * 4.5, py = y + c * side * 3.5 - 1; if (F.print) { const p = prints[nPrint++ % prints.length]; p.x = px; p.y = py; p.a = atan2(s * 0.8, c); p.F = F; p.t0 = t; }
      if (!still && F.puff) for (let i = 0; i < 2; i++) puff(px + (rnd() - 0.5) * 7, py - 1, -c * 11 + (rnd() - 0.5) * 16, -s * 7 - 6 - rnd() * 6, 1.5 + rnd(), F.slow ? 2.4 : 4, F.puff, F.slow ? 0.7 : 0.5, F.slow ? 1.5 : 0.55, true);
    }

    // ── drawing ──
    const lean = (x, y, id) => { let l = (0.55 * sin(blow * 1.1 + x * 0.012 + y * 0.017) + 0.3 * sin(blow * 2.3 + id * TAU)) * 0.2 * wind; for (let i = 0; i < folk.length; i++) { const dx = x - folk[i].x, dy = y - folk[i].y; if (dx > -24 && dx < 24 && dy > -14 && dy < 14) l += (dx < 0 ? -1 : 1) * (1 - abs(dx) / 24) * 0.8; } return clamp(l, -1, 1); };   // the trees' own wind, plus feet pushing through
    function plant(g, tx, ty, id, lit) {
      const P = D.plants, bloom = P.bloom && hash(tx, ty, seed + 4) < P.bloom; if (lit && !(bloom && cap)) return; const x = (tx + 0.18 + hash(tx, ty, seed + 1) * 0.64) * TILE, y = (ty + 0.3 + hash(tx, ty, seed + 2) * 0.6) * TILE, h = P.h * (0.8 + hash(tx, ty, seed + 3) * 0.45), l = lean(x, y, id), hx = x + 1 + l * h * 0.95, hy = y - h * 1.12;
      if (lit) { g.globalAlpha = 0.25 + 0.55 * night; g.drawImage(halo(cap), x - 14 + l * 4, y - h * 0.7 - 14, 28, 28); return; }
      shade(g, x + 1, y, h * 0.55, h * 0.17, 0.16); g.globalAlpha = 1; for (let k = 0; k < 2; k++) { g.fillStyle = P.blades[k]; g.beginPath(); if (k) { blade(g, x - 2.6, y + 0.6, -h * 0.2, h * 0.78, l, 1.5); blade(g, x + 2.4, y + 0.6, h * 0.24, h * 0.68, l, 1.5); } else { blade(g, x, y, h * 0.04, h, l, 1.9); blade(g, x - 4.6, y, -h * 0.44, h * 0.62, l, 1.5); blade(g, x + 4.8, y, h * 0.46, h * 0.58, l, 1.5); } g.fill(); }
      if (P.tip) { g.fillStyle = P.tip; dot(g, x + h * 0.04 + l * h, y - h * (1 - abs(l) * 0.25) + 1.6, 1.4); } if (!bloom) return;
      if (P.cap) { const cx = x + l * 4, cy = y - h * 0.62; g.strokeStyle = '#efe6d2'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(cx, cy); g.stroke(); g.fillStyle = P.cap; g.beginPath(); g.arc(cx, cy, 4.6, PI, TAU); g.quadraticCurveTo(cx, cy + 2.2, cx - 4.6, cy); g.fill(); g.globalAlpha = 0.6; g.fillStyle = '#ffffff'; dot(g, cx - 1.6, cy - 2.4, 0.9); return; }
      g.strokeStyle = P.blades[0]; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * 0.6, hx, hy); g.stroke(); g.fillStyle = P.petals[floor(hash(tx, ty, seed + 5) * P.petals.length)]; g.beginPath(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + id * 9; g.moveTo(hx + cos(a) * 2.6 + 1.9, hy + sin(a) * 2.3); g.arc(hx + cos(a) * 2.6, hy + sin(a) * 2.3, 1.9, 0, TAU); } g.fill(); g.fillStyle = P.eye; dot(g, hx, hy, 1.5);
    }
    // Everything tied to a tile: plants, sparkles, warm air. The dice are the tile's own, so it stays put.
    function tiles(g, lit) {
      const P = tufts ? D.plants.p : 0, Q = D.glints || 0, tx1 = floor((x1 + 10) / TILE), ty1 = floor((y1 + 20) / TILE);
      for (let ty = floor((y0 - 4) / TILE); ty <= ty1; ty++) for (let tx = floor((x0 - 10) / TILE); tx <= tx1; tx++) {
        const h = hash(tx, ty, seed); if (h < P) { if (ground(tx, ty) === 'soft') plant(g, tx, ty, h / P, lit); }
        else if (h > 1 - Q) { const k = still ? 0.6 : sin(blow * 0.9 + h * 9000); if (k < 0.55 || ground(tx, ty) !== 'soft') continue; const q = (k - 0.55) / 0.45, x = (tx + hash(tx, ty, seed + 1)) * TILE, y = (ty + hash(tx, ty, seed + 2)) * TILE; if (!lit) { g.globalAlpha = q * 0.8; g.fillStyle = '#7fb2f2'; star(g, x, y, 3.4 + 4.6 * q); } g.globalAlpha = q * (lit ? 0.5 * night : 1); g.fillStyle = '#ffffff'; star(g, x, y, 2.2 + 3.2 * q); }   // blue rim, or white is lost on snow
        else if (!lit && D.haze && !still && h < D.haze && ground(tx, ty) === 'wet') { const u = (t / 3.6 + h * 40) % 1, x = (tx + 0.5) * TILE, y = (ty + 0.7 - u * 0.75) * TILE; g.globalAlpha = 0.2 * sin(u * PI); g.strokeStyle = '#ffd9a8'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let i = -1; i < 2; i++) { const a = x + i * 12; g.moveTo(a + sin(t * 2.2 + i) * 2, y + 9 + i * i * 4); g.quadraticCurveTo(a + 5 * sin(t * 2.2 + i + 1.5), y + 1 + i * i * 4, a + sin(t * 2.2 + i + 3) * 3, y - 8 + i * i * 4); } g.stroke(); }
      }
    }
    function specks(g, lit) {                                         // one life after another, each from a new place: nothing to keep
      const w = x1 - x0 + 2 * EDGE, h = y1 - y0 + 2 * EDGE, many = clamp(w * h / 460000, 0.7, 2.6);
      for (let j = 0; j < drift.length; j++) { const d = drift[j], n = d.n * many | 0, k = when(d.when) * live * d.a, glow = lit && d.glow && halo(d.col); if (k < 0.02 || lit && !glow) continue; for (let i = 0; i < n; i++) {
        const q = t / d.life + hash(i, d.i, seed + 7), c = floor(q), u = q - c, r = d.r * (0.75 + hash(i, d.i, seed + 8) * 0.6), x = wrap(hash(i * 64 + d.i, c, seed + 9) * 4096 + d.dx * u * wind + sin(t * 0.9 + i * 2.4) * d.sway, x0 - EDGE, w), y = wrap(hash(i * 64 + d.i, c, seed + 10) * 4096 + d.dy * u + cos(t * 0.7 + i * 1.7) * d.sway * 0.35, y0 - EDGE, h), a = k * min(1, sin(u * PI) * 1.8);
        if (lit) { const s = d.glow * (0.9 + 0.25 * sin(t * 2.1 + i * 1.9)); g.globalAlpha = a * (0.25 + 0.75 * night); g.drawImage(glow, x - s, y - s, s * 2, s * 2); continue; }
        g.globalAlpha = a; g.fillStyle = d.col; if (d.shape === 'leaf') { const s = sin(t * 1.7 + i * 2), b = t * 0.6 + i; g.beginPath(); const ex = cos(b) * r, ey = sin(b) * r * 0.8, nx = -sin(b) * r * 0.62 * s, ny = cos(b) * r * 0.62 * s; g.moveTo(x - ex, y - ey); g.quadraticCurveTo(x + nx, y + ny, x + ex, y + ey); g.quadraticCurveTo(x - nx, y - ny, x - ex, y - ey); g.fill(); }
        else if (d.shape === 'flake') { g.beginPath(); oval(g, x, y, r, r * (0.35 + 0.5 * abs(sin(t * 1.4 + i))), i); g.fill(); } else { dot(g, x, y, r); if (d.shape === 'fluff') { g.globalAlpha = a * 0.4; dot(g, x, y, r * 2.1); } }
      } }
    }
    function streamers(g) {
      const w = x1 - x0 + 2 * EDGE, h = y1 - y0 + 2 * EDGE; g.strokeStyle = '#fff3d0'; g.lineCap = 'round'; const n = D.wisps * clamp(w * h / 460000, 0.7, 2.6) | 0; for (let i = 0; i < n; i++) { const q = t * wind / 3.8 + hash(i, 3, seed), c = floor(q), u = q - c, bx = x0 - EDGE + hash(i, c, seed + 21) * w, x = bx + 150 * u, y = y0 + hash(i, c, seed + 22) * h; if (!open(bx, y) || !open(x, y) || !open(x - 60, y)) continue; g.globalAlpha = 0.5 * sin(u * PI); for (let k = 0; k < 2; k++) { const v = y + k * 7, l = 62 - k * 24; g.lineWidth = 2.4 - k * 0.8; g.beginPath(); g.moveTo(x - l, v + 3 * sin(x * 0.03)); g.bezierCurveTo(x - l * 0.6, v - 7, x - l * 0.35, v + 7, x + k * 8, v + 2 * sin(x * 0.05)); g.stroke(); } }
    }
    const steps = g => { for (let i = 0; i < prints.length; i++) { const p = prints[i], F = p.F; if (!F) continue; const u = (t - p.t0) / F.life; if (u > 1) continue; const a = F.a * min(1, (1 - u) * 2.5); for (let k = 0; k < 2; k++) { g.globalAlpha = k ? a : a * 0.7; g.fillStyle = k ? F.print : F.rim; const o = k ? 0 : 1.2, c = cos(p.a), s = sin(p.a); g.beginPath(); oval(g, p.x + c * 1.8 + o * 0.6, p.y + s * 1.8 + o, 3.1, 2.5, p.a); oval(g, p.x - c * 3.2 + o * 0.6, p.y - s * 3.2 + o, 2.2, 2, p.a); g.fill(); } } };
    const clouds = (g, low) => { for (let i = 0; i < puffs.length; i++) { const p = puffs[i], q = t - p.t0; if (p.low !== low || q >= p.life) continue; const u = q / p.life; g.globalAlpha = p.a * (1 - u) * min(1, u * 8 + 0.3); g.fillStyle = p.col; dot(g, p.x + p.vx * q * (1 - u * 0.4), p.y + p.vy * q * (1 - u * 0.4), p.r + p.grow * u); } };
    function below(g) {
      g.save(); steps(g); tiles(g, false); if (D.wisps && !still) streamers(g); clouds(g, true); for (let i = 0; i < flyers.length; i++) { const f = flyers[i]; if (f.k > 0.02) shade(g, f.x, f.y, 4.5, 1.8, 0.16 * f.k); }
      for (let i = 0; i < lizards.length; i++) { const z = lizards[i]; if (z.k < 0.02) continue; shade(g, z.x, z.y + 2, 9, 3.4, 0.2 * z.k); g.globalAlpha = z.k; lizard(g, z.x, z.y, z.a, Z, z.wag); }
      for (let i = 0; i < birds.length; i++) { const b = birds[i]; if (!b.s) continue; const e = b.s === 1 ? 1 - (1 - b.u) ** 2 : b.u, x = b.s === 1 ? b.fx + (b.x - b.fx) * e : b.s === 3 ? b.fx + b.d * (x1 - x0) * 0.95 * e * e : b.x, y = b.s === 1 ? b.fy + (b.y - b.fy) * e : b.y; b.px = x; b.py = y; if (b.s === 3) b.z = (b.fz || 0) + 170 * Math.pow(e, 0.8); shade(g, x, y, 8 - min(4, b.z * 0.03), 3, 0.24 * max(0.2, 1 - b.z / 150)); if (b.s === 2) { g.globalAlpha = 1; const u = b.at / 0.95; bird(g, x, y - b.hop, b.d, S, b.act === 1 && u < 1 ? max(0, sin(u * PI * 4)) : b.jolt > 0 ? -0.25 : 0, 0, 0); } }
      if (ball.on && ball.k > 0.02) { const z = abs(sin(ball.x * 0.035)) * 9; shade(g, ball.x, ball.y, 11 - z * 0.3, 4, 0.24 * ball.k); g.globalAlpha = ball.k; weed(g, ball.x, ball.y - 10 - z, 11, ball.roll); }
      g.restore();
    }
    function flyer(g, f, k) { if (f.k * k < 0.02) return; g.globalAlpha = f.k * k; const glide = sin(t * 0.8 + f.ph) > 0.55; wings(g, f.x, f.y - 27 - 5 * sin(t * 1.9 + f.ph), f.F.size, glide ? 0.85 : 0.5 + 0.5 * sin(t * 15 + f.ph), cos(f.a) * 0.45, f.c); }
    function above(g) {
      g.save(); for (let i = 0; i < flyers.length; i++) flyer(g, flyers[i], 1);
      for (let i = 0; i < birds.length; i++) { const b = birds[i]; if (b.s !== 1 && b.s !== 3 || b.px === undefined) continue; g.globalAlpha = b.s === 3 ? min(1, (1 - b.u) * 5) : min(1, b.u * 5); bird(g, b.px, b.py - b.z, b.d, S, 0, 1, b.s === 1 && b.u > 0.3 && b.u < 0.75 ? 0.35 : sin(t * 21 + i)); }
      specks(g, false); clouds(g, false); g.restore();
    }
    function glow(g) {
      g.save(); g.globalCompositeOperation = 'lighter'; specks(g, true); if (night > 0.02 && (D.glints || cap && tufts)) tiles(g, true); for (let i = 0; i < flyers.length; i++) if (flyers[i].F.lamp) flyer(g, flyers[i], 0.45 * night);   // moths catch the lamplight
      const bug = D.bugs && halo(D.bug), white = D.comet && halo('#dff4ff'); if (bug && night > 0.05) for (let i = 0; i < lamps.length; i++) { const l = lamps[i]; if (!inView(l.x, l.y, 40)) continue; for (let k = 0; k < D.bugs; k++) { const a = i * 2.3 + k * 1.9, q = still ? a * 7 : blow, x = l.x + cos(q * (0.43 + k * 0.06) + a) * (20 + 7 * k), y = l.y - (l.h || 40) + 8 + sin(q * (0.61 + k * 0.05) + a * 2) * (13 + 4 * k), b = night * live * (0.35 + 0.65 * max(0, sin(q * 1.5 + a * 3))); g.globalAlpha = b * 0.8; g.drawImage(bug, x - 8, y - 8, 16, 16); g.globalAlpha = b; g.fillStyle = '#fff6cf'; dot(g, x, y, 1.3); } }
      if (white && !still) { const q = t / D.comet + hash(1, 2, seed), c = floor(q), s = (q - c) * D.comet, w = x1 - x0, h = y1 - y0, a = 0.5 + hash(c, 5, seed) * 0.3, dx = cos(a), dy = sin(a), sx = x0 - 60 + hash(c, 6, seed) * w * 0.4, sy = y0 + hash(c, 7, seed) * h * 0.45, L = hypot(w, h) * 0.75;
        if (s < 1.5) { const u = s / 1.5, x = sx + dx * L * u, y = sy + dy * L * u; g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = (0.3 + 0.35 * night) * sin(u * PI); g.drawImage(white, -120, -17, 150, 34); g.drawImage(white, -26, -13, 40, 26); g.restore(); } g.fillStyle = '#e9f8ff'; for (let i = 1; i < 7; i++) { const u = s - i / 7 * 1.5; if (u < 0 || u > 0.9) continue; g.globalAlpha = (0.45 + 0.4 * night) * (1 - u / 0.9); star(g, sx + dx * L * i / 7 + (i % 2 ? 7 : -7), sy + dy * L * i / 7 + (i % 3 - 1) * 9, 4.5 * (1 - u * 0.6)); } }
      g.restore();
    }
    const api = { world, weather: 'clear', still, step, foot, below, above, glow, lamps, state: () => JSON.stringify([t, flyers.map(f => [f.x, f.y, f.a, f.k]), birds.map(b => [b.s, b.x, b.y, b.u, b.d]), lizards.map(z => [z.x, z.y, z.a]), ball, nPuff, nPrint]), flyers, birds, lizards };   // state and the lists: for the checks
    return api;
  }
  return { WORLDS, start, forget, TILE };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Ambient;
