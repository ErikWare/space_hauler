// land_marks.js — what there is to do at a landmark besides looking at it: a few kinds, each run by a row of data. Data in, picture and sound
// out; it knows no game state. overworld.js says when it starts, what it gives, and keeps the hero still while it runs.
//
// The rows are `pastimes` in LANDS (content/<world>_land.js), by the landmark's name in the save. Spots [x, y] are px of the picture off the
// landmark's front step, y down, as it stands with turn 0; tiles are said to be tiles.
//   do      climb   the hero goes up along `way`, and the view widens to view: [zoom, up]; a tap brings him down
//           light   every tap lights the next of `lamps`, nearest first; what is lit stays lit until morning. beam: [x, y]: two beams go round from there
//           play    `notes` sound and shine where the finger falls; n of them and it is a tune
//           call    every tap at `notes`, or anywhere near, brings some of what lives there; n taps bring them all. at: [x, y, half width, half height] of their round
//           pass    walking through from `gate` to `to` (tiles) wakes the stones of `lamps`; it runs by itself whenever he goes through
//           swing   he stands on the swing of `piece`; every tap is a push, n of them take him high
//           leave   he lays down `piece` at the tile `to`, where it stays for good; the stones of `lamps` answer
//           look    through the eye: the view goes to every one of `spots` [x, y, name], tiles of the same area
//   ask     the choice in the talk · verb: what the sign over it says · hint: how it is done · done: said when it is done
//   gives   { credits, a good or a seed: how many }, once
//   way     [[x, y, 0 if unseen on the way there], ...] · look: what a lamp is ('lamp', 'flame', 'jet', 'star'), or who comes ('moth', 'song', 'eel')
//   voice   what it sounds like (VOICES in this file) · col: its colour, or one for each · turn: how far a tap turns its wheel
//
//   begin(row, at, from, view)   at: the front step, from: the hero, both in the picture; view: hall_view's. Returns the play q:
//     q.off     { x, y, a, hidden }: how far the hero is from where he stands, for the kinds that carry him · q.free: he may walk meanwhile
//     q.gaze    { zoom, up } or null · q.eye: [x, y] tiles the view is on, or null · q.by: the angle of what turns by hand
//     q.face    [x, y]: the way he looks, in the picture · q.moving · q.busy: he is using his hands · q.done: 1 once · q.over: it has ended
//   tap(q, x, y)     a finger on the picture: true if it was meant for this · next(q): the same without a finger
//   stop(q)          it ends; true if he needs a moment to come back
//   tick(q, dt, play)   play(name): a sound
//   gleam(col)       a soft spot of light in that colour, 64 px
//   below, above, lens   what is drawn under the people, over everything, and over the whole screen · stay(g, row, at, t): what is still lit today
const LandMarks = (() => {
  'use strict';
  const { sin, cos, min, max, hypot, abs, PI } = Math, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, rand = (i, k) => { const v = sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const NEAR = 64, CLIMB = 74, STOP = 3.4, GLIDE = 1.7, HOLDS = { climb: 1, swing: 1 };
  const VOICES = { organ: ['triangle', 98, 1.6, 0.11], ice: ['sine', 784, 0.7, 0.07], bone: ['triangle', 262, 0.22, 0.13], choir: ['sine', 330, 1.7, 0.08], bell: ['sine', 196, 2.6, 0.13], lamp: ['sine', 523, 0.4, 0.06], fire: ['triangle', 131, 0.5, 0.1], star: ['sine', 659, 1.1, 0.06], stone: ['sine', 165, 1.4, 0.09] };
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16], note = (voice, i) => 'mark_' + voice + '_' + i % SCALE.length;
  const colOf = (row, i) => Array.isArray(row.col) ? row.col[i % row.col.length] : row.col || '#ffd98a', swingOf = row => LandPieces.PIECES[row.piece].model.turn;

  function begin(row, at, from, view) {
    const q = { row, at, view, t: 0, lit: [], hits: [], came: 0, off: HOLDS[row.do] ? { x: 0, y: 0, a: 0, hidden: false } : null, free: row.do === 'pass', gaze: null, eye: null, by: 0, face: null, moving: false, busy: 0, done: 0, over: false, leg: 0, back: false, amp: 0.05, start: [from.x - at.x, from.y - at.y] };
    if (row.do === 'climb') { q.path = [q.start, ...row.way]; q.pos = q.start.slice(); q.leg = 1; }
    if (row.do === 'leave') q.busy = 1.1; return q;
  }
  const finish = q => { if (!q.done) q.done = 1; };
  function strike(q, i, play) { q.hits.push({ i, t: 0 }); q.busy = 0.7; q.count = (q.count || 0) + 1; q.want = [...(q.want || []), i]; }
  function tap(q, x, y) {
    const { row } = q, u = x - q.at.x, v = y - q.at.y, spots = row.lamps || row.notes || [], far = p => hypot(p[0] - u, p[1] - v), all = q.off ? [[q.off.x + q.start[0], q.off.y + q.start[1] - 40]] : [...spots, [0, -40]];
    if (q.free || q.back) return false; if (row.do === 'look' || row.do === 'leave') return next(q);
    if (row.do === 'climb') { if (q.leg < q.path.length) return true; const i = (row.notes || []).findIndex(p => far(p) < 44); if (i < 0) return false; strike(q, i); return true; }
    if (row.do === 'swing' ? far([q.off.x + q.start[0], q.off.y + q.start[1] - 40]) > 150 : min(...all.map(far)) > NEAR) return false;
    if (row.do === 'light') { const left = spots.map((p, i) => i).filter(i => !q.lit.includes(i)); if (left.length) { const i = left.sort((a, b) => far(spots[a]) - far(spots[b]))[0]; q.lit.push(i); strike(q, i); } else strike(q, spots.indexOf(spots.slice().sort((a, b) => far(a) - far(b))[0])); return true; }
    if (row.do === 'swing') { push(q); return true; } strike(q, row.notes ? row.notes.map((p, i) => i).sort((a, b) => far(row.notes[a]) - far(row.notes[b]))[0] : q.came); return true;
  }
  function next(q) {
    const { row } = q; if (q.free || q.back) return false; if (row.do === 'look') { if (q.leg >= row.spots.length) return false; q.t = max(q.t, (q.leg + 1) * STOP - GLIDE); return true; }
    if (row.do === 'swing') { push(q); return true; } if (row.do === 'leave') return true; if (row.do === 'climb') return q.leg < q.path.length; const l = row.lamps || row.notes || [[0, 0]], i = row.do === 'light' ? l.findIndex((p, i) => !q.lit.includes(i)) : (q.count || 0) % l.length; return i >= 0 && tap(q, q.at.x + l[i][0], q.at.y + l[i][1]);
  }
  function push(q) { q.amp = min(0.62, q.amp + 0.17); q.count = (q.count || 0) + 1; q.want = [2]; if (q.count >= q.row.n) finish(q); }
  function stop(q) {
    if (q.row.do === 'climb' || q.row.do === 'look') { if (!q.back) { q.back = true; q.moving = false; if (q.row.do === 'climb') q.leg = min(q.leg, q.path.length) - 1; else q.t = 0; q.gaze = null; } return true; }
    if (q.off) q.over = true; q.free = true; q.back = true; q.t = 0; return false;
  }
  function tick(q, dt, play) {
    const { row } = q; q.t += dt; q.busy = max(0, q.busy - dt); for (const h of q.hits) h.t += dt; q.hits = q.hits.filter(h => h.t < 2.4); const voice = row.voice || 'lamp'; for (const i of q.want || []) play(row.do === 'swing' ? 'ow_wind' : note(voice, row.tune ? row.tune[i] : i)); q.want = null;
    if (row.turn) q.by += ((q.count || 0) * row.turn - q.by) * min(1, dt * 3);
    if (row.do === 'climb') {
      const to = q.back ? q.path[q.leg] : q.path[min(q.leg, q.path.length - 1)], d = [to[0] - q.pos[0], to[1] - q.pos[1]], l = hypot(...d), go = CLIMB * (q.back ? 1.7 : 1) * dt; q.moving = l > 0.5;
      if (l <= go) { q.pos = [to[0], to[1]]; if (q.back) { if (--q.leg < 0) q.over = true; } else if (q.leg < q.path.length) { q.leg++; if (q.leg === q.path.length) { finish(q); q.gaze = { zoom: row.view[0], up: row.view[1] }; q.t = 0; if (row.notes) strike(q, 0); } } } else { q.pos[0] += d[0] / l * go; q.pos[1] += d[1] / l * go; q.face = d; }
      Object.assign(q.off, { x: q.pos[0] - q.start[0], y: q.pos[1] - q.start[1], hidden: q.moving && (q.back ? q.path[q.leg + 1] || to : to)[2] === 0 }); if (!q.moving && !q.back) q.face = [0, 1]; return;
    }
    if (row.do === 'swing') {
      const S = swingOf(row), p = q.view.px(S.at), W = q.view, U = HallView.UNIT, a = q.by = q.amp * sin(q.t * 2.3), vx = -sin(a) * S.len * U, vy = cos(a) * S.len * U; if (q.over) return;
      q.amp = max(0.05, q.amp - dt * 0.012); Object.assign(q.off, { x: p.x + W.right[0] * vx - q.start[0], y: p.y - W.up[0] * vx + W.up[1] * vy - q.start[1], a: a * 0.8 }); q.face = [-0.4, 1]; return;
    }
    if (row.do === 'look') { const { spots } = row, i = Math.floor(q.t / STOP); if (q.back) { q.over = q.t > 0.5; return; } if (i !== q.leg && i < spots.length) play(note(voice, i)); q.leg = i; q.gaze = { zoom: 0.8, up: 0 }; if (i >= spots.length) { finish(q); stop(q); return; } const b = spots[i], a = spots[i - 1] || row.from, k = ease((q.t - i * STOP) / GLIDE); q.eye = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; return; }
    if (row.do === 'leave') { if (q.t > 0.8 && !q.done) { finish(q); row.lamps.forEach((p, i) => q.hits.push({ i, t: -0.12 * i })); play(note(voice, 0)); play(note(voice, 4)); } q.over = q.t > 3; return; }
    if (row.do === 'pass') { const n = Math.floor(q.t / 0.16); if (n !== q.leg && n <= row.lamps.length) { q.leg = n; q.hits.push({ i: n - 1, t: 0 }); if (n % 2) play(note(voice, n >> 1)); } if (n >= row.lamps.length) finish(q); q.over = q.t > 5; return; }
    if (row.do === 'call') q.came = min(row.n, q.count || 0); if (!q.back && (row.do === 'light' ? q.lit.length >= row.lamps.length : (q.count || 0) >= row.n)) { if (!q.done) q.won = q.t; finish(q); } if (q.back) q.over = q.t > 1.6;
  }

  // ── the picture ──
  const pics = new Map();
  function gleam(col) { let c = pics.get(col); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, '#ffffff'); r.addColorStop(0.16, col); r.addColorStop(0.45, col + '66'); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); pics.set(col, c); return c; }
  const shine = (g, col, x, y, r, a) => { if (a <= 0.01) return; g.globalAlpha = min(1, a); g.drawImage(gleam(col), x - r, y - r, r * 2, r * 2); }, glowing = (g, run) => { g.save(); g.globalCompositeOperation = 'lighter'; run(); g.restore(); };
  const LAMPS = {
    lamp(g, x, y, s, c, t, i) { shine(g, c, x, y, 34 * s, 0.75 + 0.08 * sin(t * 3 + i)); shine(g, '#fff3cf', x, y, 12 * s, 0.9); },
    flame(g, x, y, s, c, t, i) { shine(g, c, x, y, 46 * s, 0.6 + 0.1 * sin(t * 9 + i * 2)); for (let k = 0; k < 7; k++) { const f = (t * (0.9 + 0.3 * rand(k, i)) + rand(k, 7 + i)) % 1; shine(g, f < 0.45 ? '#ffe08a' : c, x + (rand(k, 3) - 0.5) * 16 * s + sin(t * 5 + k) * 3, y - f * 46 * s, (11 - 7 * f) * s * 1.4, 1 - f); } },
    star(g, x, y, s, c, t, i) { const k = 0.8 + 0.2 * sin(t * 2.4 + i * 1.7); shine(g, c, x, y, 13 * s, 0.9 * k); g.globalAlpha = 0.9 * k; g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 6 * k, y); g.lineTo(x + 6 * k, y); g.moveTo(x, y - 6 * k); g.lineTo(x, y + 6 * k); g.stroke(); },
  };
  // Water flung up out of a pipe, over the picture as it is: [x, y, size, how far to the side].
  function jet(g, [x, y, s = 1, side = 0], t, i) { g.save(); for (let k = 0; k < 30; k++) { const f = (t * 0.9 + k / 30 + rand(k, i) * 0.03) % 1, u = (rand(k, 5 + i) - 0.5) * 34 * s + side, r = (2.4 + 2.4 * f) * s; g.globalAlpha = 0.85 * (1 - f * f); g.fillStyle = k % 3 ? '#bff0f8' : '#ffffff'; g.beginPath(); g.arc(x + u * f, y - 4 * 58 * s * f * (1 - f) + 26 * s * f * f, r, 0, TAU); g.fill(); } g.restore(); }
  const lampAt = (g, row, at, i, t) => { const [x, y, s = 1] = row.lamps[i]; if (row.look === 'jet') jet(g, [at.x + x, at.y + y, s, row.lamps[i][3]], t, i); else glowing(g, () => LAMPS[row.look || 'lamp'](g, at.x + x, at.y + y, s, colOf(row, i), t, i)); };
  function joined(g, row, at, lit, a) { if (row.look !== 'star' || lit.length < 2) return; g.save(); g.globalAlpha = a; g.strokeStyle = '#a8dcff'; g.lineWidth = 1.4; g.beginPath(); lit.forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](at.x + row.lamps[i][0], at.y + row.lamps[i][1])); g.stroke(); g.restore(); }
  function beams(g, row, at, t, a) { if (!row.beam) return; const [x, y] = row.beam; glowing(g, () => { for (let n = 0; n < 12; n++) { const d = t * 0.6 + (n % 2) * PI, c = cos(d), s = sin(d) * 0.5, L = 330, w = 0.03 + 0.028 * (n >> 1), G = g.createRadialGradient(at.x + x, at.y + y, 8, at.x + x, at.y + y, L); G.addColorStop(0, 'rgba(255,224,150,' + 0.13 * a + ')'); G.addColorStop(1, 'rgba(255,224,150,0)'); g.fillStyle = G; g.beginPath(); g.moveTo(at.x + x, at.y + y); g.lineTo(at.x + x + (c - s * w * 2) * L, at.y + y + (s + c * w) * L); g.lineTo(at.x + x + (c + s * w * 2) * L, at.y + y + (s - c * w) * L); g.closePath(); g.fill(); } }); }
  function stay(g, row, at, t) { if (row.do !== 'light') return; const all = row.lamps.map((p, i) => i); joined(g, row, at, all, 0.7); for (const i of all) lampAt(g, row, at, i, t); beams(g, row, at, t, 1); }
  function ringOut(g, x, y, t, col, big = 1) { const f = t / 0.9; if (t < 0 || f > 1) return; g.save(); g.globalAlpha = (1 - f) * 0.9; g.strokeStyle = col; g.lineWidth = 3 * (1 - f) + 0.6; g.beginPath(); g.ellipse(x, y, (8 + 46 * f) * big, (8 + 46 * f) * big * 0.62, 0, 0, TAU); g.stroke(); g.restore(); }
  // Those who are called, k from 0 to 1: how much of them is there.
  function moth(g, x, y, s, col, t) { const f = 0.25 + 0.75 * abs(sin(t * 11)); g.save(); g.translate(x, y); g.rotate(sin(t * 1.3) * 0.5); g.fillStyle = col; for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * 4.6 * f * s, -1.5 * s, 4.8 * f * s, 5.4 * s, d * 0.5, 0, TAU); g.ellipse(d * 3.4 * f * s, 4 * s, 3.2 * f * s, 3.6 * s, 0, 0, TAU); g.fill(); } g.fillStyle = '#3b2f4a'; g.fillRect(-0.8 * s, -4 * s, 1.6 * s, 9 * s); g.restore(); }
  function comers(g, q, t) {
    const { row, at } = q, [cx, cy, rx, ry] = row.at, per = row.per || 1; for (let i = 0; i < row.n * per; i++) {
      const at0 = (q.calls || [])[Math.floor(i / per)]; if (at0 == null) continue; const k = ease((t - at0 - (i % per) * 0.12) / 1.8) * (q.back ? max(0, 1 - q.t / 1.5) : 1), a = t * (0.5 + 0.35 * rand(i, 2)) + i * 2.4, far = 1 + (1 - k) * 1.6, wide = 0.45 + 0.55 * rand(i, 4), x = at.x + cx + cos(a) * rx * far * (row.look === 'song' ? 1 : wide), y = at.y + cy + sin(a) * ry * far * (row.look === 'song' ? 1 : wide) + sin(t * 2.6 + i) * 5; if (k <= 0) continue; const c = colOf(row, i);
      if (row.look === 'moth') { glowing(g, () => shine(g, c, x, y, 20, 0.5 * k)); g.save(); g.globalAlpha = k; moth(g, x, y, 1 + 0.5 * rand(i, 6), c, t + i); g.restore(); } else { g.save(); for (let n = 9; n >= 0; n--) { const b = a - n * 0.09; shine(g, c, at.x + cx + cos(b) * rx * far, at.y + cy + sin(b) * ry * far + sin((t - n * 0.05) * 2.6 + i) * 5, n ? 16 - n : 26, (n ? 0.8 - n * 0.07 : 1) * k); } g.restore(); }
    }
  }
  function eel(g, q, t) {   // long and dark, under the ice; with every knock it is nearer
    const { row, at } = q, [cx, cy, rx, ry] = row.at, k = ease((q.near || 0)) * (q.back ? max(0, 1 - q.t / 1.5) : 1); if (k <= 0.01) return; const on = n => { const a = t * 0.62 - n * 0.085; return [at.x + cx + cos(a) * rx * (1 + 0.06 * sin(a * 5)), at.y + cy + sin(a) * ry * (1 + 0.08 * sin(a * 4)), a]; };
    g.save(); g.fillStyle = '#0d1c46'; for (const [fat, dark] of [[1.35, 0.2], [1.15, 0.25], [0.9, 0.35]]) { g.globalAlpha = dark * k; g.beginPath(); for (let n = 0; n <= 50; n++) { const [x, y] = on(n / 2), r = (n < 6 ? 13 + n : 19 * (1 - n / 54)) * (0.7 + 0.3 * k) * fat; g.moveTo(x + r * 1.25, y); g.ellipse(x, y, r * 1.25, r * 0.72, 0, 0, TAU); } g.fill(); } g.restore();
    glowing(g, () => { for (let n = 2; n < 24; n += 3) { const [x, y] = on(n); shine(g, '#58d8ff', x, y, 7, 0.8 * k * (0.6 + 0.4 * sin(t * 4 - n))); } const [x, y, a] = on(0); for (const d of [-1, 1]) shine(g, '#fff0a8', x + cos(a + PI / 2) * 4 + d * 5, y + 2, 8, k); });
  }
  function below(g, q, t) { if (q.row.look !== 'eel') return; q.near = min((q.count || 0) / q.row.n, (q.near || 0) + 0.012); eel(g, q, t); }
  function above(g, q, t) {
    const { row, at } = q, spots = row.lamps || row.notes; if (row.do === 'call') { q.calls = q.calls || []; while (q.calls.length < min(row.n, q.count || 0)) q.calls.push(t); }
    if (row.do === 'light') { joined(g, row, at, q.lit, 0.9); for (const i of q.lit) lampAt(g, row, at, i, t); if (q.done) beams(g, row, at, t, ease(q.t - q.won)); }
    if (row.do === 'call' && row.look !== 'eel') comers(g, q, t);
    if (row.do === 'light' || row.do === 'play' || row.do === 'call' && row.notes) if (!q.back && !q.done) spots.forEach(([x, y], i) => { if (q.lit.includes(i)) return; const k = 0.5 + 0.5 * sin(t * 3 + i); g.save(); g.globalAlpha = 0.35 + 0.35 * k; g.strokeStyle = '#fff6dc'; g.lineWidth = 2; g.beginPath(); g.arc(at.x + x, at.y + y, 7 + 3 * k, 0, TAU); g.stroke(); g.restore(); });   // where a finger may go
    for (const h of q.hits) { const p = spots && spots[h.i] || [q.at && row.at ? row.at[0] : 0, row.at ? row.at[1] : 0], x = at.x + p[0], y = at.y + p[1], c = colOf(row, h.i), long = row.do === 'pass' || row.do === 'leave'; ringOut(g, x, y, h.t, c, row.do === 'pass' ? 0.6 : 1.1); if (row.do === 'climb' || row.look === 'eel') { ringOut(g, x, y, h.t - 0.3, c, 2.2); ringOut(g, x, y, h.t - 0.6, c, 3.4); }
      if (h.t >= 0 && row.do !== 'light') glowing(g, () => shine(g, c, x, y, long ? 34 : 44, long ? 1 - h.t / 2.4 : 1 - h.t / 1.1)); if ((row.do === 'play' || row.look === 'song' || row.do === 'climb') && h.t >= 0 && h.t < 1.5) { g.save(); g.globalAlpha = 1 - h.t / 1.5; g.fillStyle = c; g.strokeStyle = 'rgba(20,16,30,0.6)'; g.lineWidth = 3; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; const s = h.i % 2 ? '♪' : '♫', u = x + sin(h.t * 5) * 6, v = y - 18 - h.t * 40; g.strokeText(s, u, v); g.fillText(s, u, v); g.restore(); } }
    if (row.do === 'pass') { const k = min(1, q.t) * clamp(5 - q.t, 0, 1), [x0, y0] = row.wind || [0, -80]; g.save(); for (let i = 0; i < 26; i++) { const f = (t * (0.35 + 0.25 * rand(i, 1)) + rand(i, 2)) % 1, x = at.x + x0 - 190 + 380 * f, y = at.y + y0 + (rand(i, 3) - 0.5) * 190 + sin(f * 9 + i) * 14; g.globalAlpha = k * sin(f * PI) * 0.9; g.fillStyle = colOf(row, i); g.translate(x, y); g.rotate(f * 9 + i); g.beginPath(); g.ellipse(0, 0, 5.5, 2.6, 0, 0, TAU); g.fill(); g.rotate(-f * 9 - i); g.translate(-x, -y); } g.restore(); }
    if (row.do === 'leave') glowing(g, () => { for (let i = 0; i < 18; i++) { const f = (q.t * 0.5 + rand(i, 1)) % 1; if (q.t < 0.8) return; shine(g, colOf(row, i), at.x + row.rise[0] + (rand(i, 2) - 0.5) * 60 + sin(f * 7 + i) * 6, at.y + row.rise[1] - f * 190, 6 * (1 - f * 0.5), sin(f * PI) * min(1, (3 - q.t) * 2)); } });
  }
  // What one sees through the eye: a round of the land, the iris about it, and the name of what lies there.
  function lens(g, q, { x, y, w, h }) {
    if (q.row.do !== 'look') return; const k = q.back ? 1 - ease(q.t / 0.5) : ease(q.t / 0.7), cx = x + w / 2, cy = y + h * 0.45, R = max(w, h) * 0.75 + (min(w, h) * 0.43 - max(w, h) * 0.75) * k; g.save(); g.fillStyle = 'rgba(8,12,24,' + 0.96 * min(1, k * 2) + ')'; g.beginPath(); g.rect(x, y, w, h); g.arc(cx, cy, R, 0, TAU, true); g.fill();
    g.strokeStyle = '#7fdcf6'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, R + 5, 0, TAU); g.stroke(); g.lineWidth = 2; g.strokeStyle = 'rgba(127,220,246,0.7)'; g.beginPath(); for (let i = 0; i < 48; i++) { const a = i / 48 * TAU + q.t * 0.12, n = i % 4 ? 18 : 30; g.moveTo(cx + cos(a) * (R + 12), cy + sin(a) * (R + 12)); g.lineTo(cx + cos(a) * (R + 12 + n), cy + sin(a) * (R + 12 + n)); } g.stroke();
    const s = q.row.spots[min(q.leg, q.row.spots.length - 1)]; if (s && !q.back) { g.globalAlpha = ease((q.t % STOP - GLIDE * 0.7) / 0.4); g.fillStyle = '#dff6ff'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center'; g.fillText(s[2], cx, cy + R + 74); } g.restore();
  }
  return { begin, tap, next, stop, tick, below, above, lens, stay, gleam, VOICES, SCALE, note };
})();
if (typeof AUDIO !== 'undefined' && AUDIO.SOUNDS) for (const [voice, [type, f, dur, vol]] of Object.entries(LandMarks.VOICES)) LandMarks.SCALE.forEach((n, i) => { const f0 = f * 2 ** (n / 12); AUDIO.SOUNDS[LandMarks.note(voice, i)] = (a, t0) => { a._tone(t0, { type, f0, dur, vol }); a._tone(t0, { type: 'sine', f0: f0 * 2.01, dur: dur * 0.6, vol: vol * 0.35 }); }; });
if (typeof module !== 'undefined' && module.exports) module.exports = LandMarks;
