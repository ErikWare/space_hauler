// station_walk.js — a station you walk through: several halls with doors between them, played as visits of OVERWORLD.
// The station is data (content/mira_station.js); the halls are drawn by hall_rig.js. Nothing here knows the game: what a
// place or a person means is asked of the host, so the demo page and the game open the same station in their own ways.
//
//   const W = STATION_WALK.create(station, host);
//   host: { style, button, hull, portrait(key), mark(person), use(act, place, whoever stands behind a counter there), talk(npc, person), moved(part) }
//   a place with `way` leads out of the halls: marked like a door, and opened by walking against it
//   W.enter(s, part, beside)   beside: a door's or place's act, a person's id, a spot { x, y, turn } in tiles, or nothing for the part's start
//   W.ready(part, ms)          works ahead on a part for up to ms; true: it opens at once
//   W.goTo(target)             walks to { part, act } or { part, id }, through as many doors as it takes
//   W.jump(target)             stands beside it at once
//   W.tick(dt, s)              after OVERWORLD.tick: doors one walks into, the way on, the next halls built ahead
//   W.targets()                every part, place and person: [{ part, act or id, name, kind }]
const STATION_WALK = (() => {
  'use strict';
  const T = 48, AHEAD = 3, PUSH = 0.12, INK = '#f0dfbb', BRASS = '#d9a452';   // AHEAD: ms of a frame for the halls next door; PUSH: how long one walks against a door before it opens
  function create(station, host) {
    const { parts, places } = station, isDoor = act => !!parts[act], leads = act => isDoor(act) || !!(places[act] && places[act].way), roomOf = part => 'walk_' + part; let S = null, part = null, way = null, push = 0, list = false, busy = false;
    for (const id in parts) RoomRig.add(roomOf(id), parts[id]);
    const folkOf = id => parts[id].folk.map((f, i) => { const who = PEOPLE[f.id]; return { ...f, id: f.id || f.look + i, ...(who && { name: who.name, sub: who.title, look: who.look, lines: who.lines, portrait: host.portrait(who.portrait && who.key) }), known: !!who }; });
    const actsOf = id => parts[id].things.map(t => t[3] && t[3].act).filter(a => a && a !== 'talk');
    const targets = () => Object.keys(parts).flatMap(id => [{ part: id, name: parts[id].name, kind: 'part' }, ...actsOf(id).filter(a => !isDoor(a)).map(act => ({ part: id, act, name: places[act].name, kind: 'place' })), ...folkOf(id).filter(f => f.known).map(f => ({ part: id, id: f.id, name: f.name, kind: 'person' }))]);

    // The free tile beside a door, a place or a person, and where one looks from there.
    function beside(id, what) {
      const plan = RoomRig.plan(roomOf(id)), R = parts[id]; if (!what) return { ...R.start, turn: -Math.PI / 2 }; if (what.x !== undefined) return what;
      const u = plan.uses.filter(u => u.act === what); if (u.length) { const q = u[u.length >> 1]; return { x: q.x, y: q.y, turn: (q.turn ? 0 : Math.PI / 2) + (leads(what) ? 0 : Math.PI) }; }
      const f = folkOf(id).find(f => f.id === what), at = f.keeper ? [plan.keeper.x, plan.keeper.y] : f.at, all = []; if (f.keeper) { const q = plan.uses.filter(u => R.things[u.thing] && plan.pieces[R.things[u.thing][0]].keeper); all.push(...q.map(u => [u.x, u.y])); } else for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, -1]]) all.push([at[0] + dx, at[1] + dy]);
      const taken = (x, y) => folkOf(id).some(q => q.at && q.at[0] === x && q.at[1] === y), near = q => Math.hypot(q[0] - at[0], q[1] - at[1]), [x, y] = all.filter(q => !plan.solid(...q) && !taken(...q)).sort((a, b) => near(a) - near(b))[0]; return { x, y, turn: Math.atan2(at[1] - y, at[0] - x) };
    }
    const visit = (id, start) => ({
      room: roomOf(id), style: host.style, title: [station.name.toUpperCase() + ' · ' + parts[id].name.toUpperCase() + ' ▾', () => { list = !list; }], folk: folkOf(id), start,
      places: Object.fromEntries(actsOf(id).map(a => [a, isDoor(a) ? { name: 'To the ' + parts[a].name.toLowerCase(), door: a } : { name: places[a].name }])),
      mark: f => f.job ? host.mark(f) : null, talk: n => host.talk(n, n.def), use: a => isDoor(a) ? through(a) : host.use(a, places[a], folkOf(id).find(f => f.keeper)), leave() {}, button: host.button, hud,
    });
    function enter(s, id, what) { S = s; part = id; list = busy = false; push = 0; HallRig.flies(host.hull()); OVERWORLD.visit(s, visit(id, beside(id, what))); host.moved && host.moved(id); }
    const ready = (id, ms) => OVERWORLD.ready(visit(id), ms);
    const move = (id, what) => { if (busy) return; busy = true; OVERWORLD.fadeTo(() => { enter(S, id, what); if (way && way.part === id && !follow()) way = null; }); };
    const through = to => move(to, part);

    // The next door on the shortest way from one part to another.
    function doorTo(from, to) { const seen = { [from]: null }, open = [from]; for (const p of open) for (const a of actsOf(p)) if (isDoor(a) && !(a in seen)) { seen[a] = p; open.push(a); } let p = to; while (seen[p] !== from) p = seen[p]; return p; }
    const entity = what => { const w = OVERWORLD._world(); return w.E.find(e => e.act === what) || w.npcs.filter(n => n.id === what).map(n => n.keeper ? w.E.find(e => e.keeps) : n)[0]; };
    // One leg of the way: to the door, or to the target itself.
    function follow() { const t = way; if (t.part !== part) return OVERWORLD.order(entity(doorTo(part, t.part))); way = null; const what = t.act || t.id; return what ? OVERWORLD.order(entity(what)) : true; }
    function goTo(t) { list = false; way = t; return follow(); }
    function jump(t) { way = null; list = false; move(t.part, t.act || t.id); }

    function tick(dt, s) {
      const w = OVERWORLD._world(); if (!w || busy) return; const p = w.player, near = w.near;
      if (way && !p.path && !p.act && !w.fadeDir && !w.dlg) follow();
      const box = near && near.kind === 'thing' && w.room.plan.boxes[near.i], against = box && (box.turn ? p.vx : p.vy) < -0.3;   // walking on against the wall a door is in
      if (against && !p.path && !w.dlg && leads(near.act) && p.speed < 60) { if ((push += dt) > PUSH) { push = -1; isDoor(near.act) ? through(near.act) : host.use(near.act, places[near.act]); } } else push = 0;
      if (!w.fadeDir && !w.sculpt) for (const a of actsOf(part)) if (isDoor(a) && !ready(a, AHEAD)) break;
    }

    // ── on the screen: the doors that are out of sight, and the list behind the station's name ──
    function plate(g, x, y, w, h, on) { g.fillStyle = on ? 'rgba(74,46,24,.95)' : 'rgba(24,17,12,.9)'; g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); g.strokeStyle = on ? BRASS : 'rgba(180,132,70,.55)'; g.lineWidth = 1.2; g.stroke(); }
    function hud(g, hit) {
      const W = CONFIG.W, H = CONFIG.H, w = OVERWORLD._world(), c = OVERWORLD._cam(); g.textBaseline = 'middle'; g.textAlign = 'center';
      if (list) return menu(g, hit, W, H);
      const px = (e, up = 0) => { const p = OVERWORLD.drawnAt(e); return [(p.x - c.x) * c.z + W / 2, (p.y - up - c.y) * c.z + H / 2]; }, used = [w.player, ...w.npcs].map(e => { const [x, y] = px(e); return e.sub ? [x, y - 6, 110, 140] : [x, y - 26, 84, 100]; }); g.font = 'bold 12px sans-serif'; for (const e of w.E) if (leads(e.act) || e.act === 'launch' || (e.def && e.def.job)) {
        const [x, y] = px(e, 40); if (x > 24 && x < W - 24 && y > 70 && y < H - 80) continue;
        const name = isDoor(e.act) ? parts[e.act].name : e.name, wd = g.measureText(name).width + 34, a = Math.atan2(y - H / 2, x - W / 2), X = Math.max(8 + wd / 2, Math.min(W - 8 - wd / 2, x)); const want = Math.max(78, Math.min(H - 104, y)), free = Y => Y > 70 && Y < H - 90 && !used.some(q => Math.abs(q[0] - X) < (q[2] + wd) / 2 + 2 && Math.abs(q[1] - Y) < (q[3] + 30) / 2 + 2); let Y = want; for (let i = 0; i < 40 && !free(Y); i++) Y = want + (i % 2 ? -1 : 1) * 12 * (i >> 1); used.push([X, Y, wd, 34]);
        plate(g, X - wd / 2, Y - 15, wd, 30); g.fillStyle = INK; g.fillText(name, X + 9, Y + 1); g.save(); g.translate(X - wd / 2 + 14, Y); g.rotate(a); g.fillStyle = BRASS; g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -5); g.lineTo(-3, 0); g.lineTo(-6, 5); g.fill(); g.restore(); hit({ x: X - wd / 2 - 4, y: Y - 20, w: wd + 8, h: 40 }, () => { way = null; OVERWORLD.order(e); });
      }
      g.textBaseline = 'alphabetic';
    }
    function menu(g, hit, W, H) {
      const wd = Math.min(W - 24, 366), x0 = 12, all = targets(), rows = Object.keys(parts).map(id => [all.find(t => t.part === id && t.kind === 'part'), all.filter(t => t.part === id && t.kind !== 'part')]); let y = 56;
      const lines = rows.map(([, q]) => Math.ceil(q.length / 3)), high = lines.reduce((n, l) => n + 44 + l * 44, 0) + 34; g.fillStyle = 'rgba(8,5,3,.62)'; g.fillRect(0, 0, W, H); plate(g, x0, y - 6, wd, high); g.font = '12px sans-serif'; g.fillStyle = 'rgba(240,223,187,.75)'; g.fillText('Tap: you stand there at once', x0 + wd / 2, y + 10); y += 24;
      const box = (t, x, y, w, on) => { plate(g, x, y + 3, w, 38, on); g.fillStyle = t.kind === 'person' ? '#f2c078' : INK; g.font = (t.kind === 'part' ? 'bold 14px' : 'bold 12px') + ' sans-serif'; g.textAlign = 'center'; g.fillText(t.name, x + w / 2, y + 23); hit({ x, y, w, h: 44 }, () => jump(t)); };
      rows.forEach(([head, q], i) => { box(head, x0 + 8, y, wd - 16, head.part === part); y += 44; const w3 = (wd - 16 - 12) / 3; q.forEach((t, j) => box(t, x0 + 8 + (j % 3) * (w3 + 6), y + Math.floor(j / 3) * 44, w3)); y += lines[i] * 44; });
      hit({ x: x0, y: 50, w: wd, h: high }, () => {}); hit({ x: 0, y: 0, w: W, h: H }, () => { list = false; }); g.textBaseline = 'alphabetic';
    }
    return { enter, ready, goTo, jump, tick, targets, beside, doorTo, part: () => part, parts, roomOf, menu: on => { list = on; }, busy: () => busy || !!way };
  }
  return { create };
})();
if (typeof globalThis !== 'undefined') globalThis.STATION_WALK = STATION_WALK;   // headless runner (build.py --check)
