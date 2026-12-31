// station_walk.js — a station you walk through: several halls with doorways between them, played as visits of OVERWORLD.
// The station is data (content/mira_station.js); the halls are drawn by hall_rig.js. Nothing here knows the game: what a
// place or a person means is asked of the host, so the demo page and the game open the same station in their own ways.
//
// A part may also be open land, { name, land: a stretch of LandRig, folk, turn, beds, herd }: whatever stands on it with the name
// of another part as its act is that part's building, and its door the way in (rooms: inside_rig.js); so no part may have the name of an act. Then only the land and one
// room are held: the one that somebody is in, or whose door is nearest.
//
//   const W = STATION_WALK.create(station, host);
//   host: { button, title (what a tap on the name does; else it opens the list), hull(), portrait(key), mark(person), use(act, place, whoever stands behind a counter there), talk(npc, person) }
//   W.enter(s, part, beside)   beside: a place's act, a person's id, or nothing for the part's start
//   W.ready(part, ms)          works ahead on a part for up to ms; true: it opens at once
//   W.goTo(target)             walks to { part, act } or { part, id }, through as many doorways as it takes
//   W.jump(target)             stands beside it at once
//   W.tick(dt, s)              after OVERWORLD.tick: the doorways one walks into, the way on, the next halls built ahead
//   W.hush()                   closes the list or a talk; false when nothing was open
//   W.refit(part, room)       another room in place of that part; who is in it stands at its door again
//   W.targets()                every part, place and person: [{ part, act or id, name, kind }]
//
// A doorway needs no tap and no button: whoever is a step inside it is through, and comes walking out of the doorway back on the
// other side. It takes nobody in again before they have left it, or have stood in it for a while and mean it.
const STATION_WALK = (() => {
  'use strict';
  const T = 48, AHEAD = 4, IN = 0.35, FROM = 0.5, ON = 1.2, MEANT = 0.9, STEP = 0.3, NEAR = 0.6, PUSH = 0.12, SOON = 7, INK = '#f0dfbb', BRASS = '#d9a452';   // AHEAD: ms of a frame for the halls next door; IN: how deep in a doorway one is through; FROM, ON: where one comes out, and how far one walks on, tiles; MEANT: s. On land, before a house: STEP: where one comes out; NEAR: how close to the door one has to be, and PUSH: how long to push on, s, to go in; SOON: from how far its room is built, tiles
  function create(station, host) {
    const { places } = station, parts = { ...station.parts }, isPart = act => !!parts[act], roomOf = part => (station.key || 'walk') + '_' + part, isLand = id => !!parts[id].land, wide = Object.keys(parts).some(isLand), farms = {}; let S = null, part = null, way = null, stood = 0, list = false, busy = false, hull = null, held = null;
    const lay = id => { if (!isLand(id)) RoomRig.add(roomOf(id), { ...station.hall, ...parts[id], doors: parts[id].doors.map(d => ({ ...d, sign: parts[d.to].name.toUpperCase() })) }); }; for (const id in parts) lay(id);
    const planOf = id => !isLand(id) ? RoomRig.plan(roomOf(id)) : id === part ? OVERWORLD._world().room.plan : LandRig.plan(parts[id].land), thingsOf = id => isLand(id) ? parts[id].land.things : parts[id].things;
    const doorsOf = id => isLand(id) ? planOf(id).things.filter(t => isPart(t.o.act)).map(t => { const out = t.q ? [-1, 0] : [0, -1]; return { to: t.o.act, wide: t.P.gate || 1, out, mid: { x: t.door[0] + 0.5 + out[0], y: t.door[1] + 0.5 + out[1] } }; }) : planOf(id).doors, doorOf = (id, to) => doorsOf(id).find(d => d.to === to);
    const folkOf = id => (parts[id].folk || []).map((f, i) => { const who = RESIDENTS[f.id]; return { ...f, id: f.id || f.look + i, ...(who && { name: who.name, sub: who.post || who.title, look: who.look, faction: who.faction, lines: f.lines || who.lines, portrait: host.portrait(who.portrait && who.key) }), known: !!who }; });
    const allActs = id => thingsOf(id).map(t => t[3] && t[3].act).filter(Boolean), actsOf = id => allActs(id).filter(a => a !== 'talk' && !isPart(a)), nextTo = id => isLand(id) ? allActs(id).filter(isPart) : parts[id].doors.map(d => d.to);
    const targets = () => Object.keys(parts).flatMap(id => [{ part: id, name: parts[id].name, kind: 'part' }, ...actsOf(id).map(act => ({ part: id, act, name: places[act].name, kind: 'place' })), ...folkOf(id).filter(f => f.known).map(f => ({ part: id, id: f.id, name: f.name, kind: 'person' }))]);

    // The free tile beside a place or a person, and where one looks from there.
    function beside(id, what) {
      const plan = planOf(id), R = parts[id]; if (isLand(id)) { const t = plan.things.find(t => what && t.o.act === what); return t ? { x: t.door[0], y: t.door[1], turn: t.q ? Math.PI : -Math.PI / 2 } : { ...plan.start, turn: R.turn }; } if (!what) return { ...R.start, turn: -Math.PI / 2 };
      const u = plan.uses.filter(u => u.act === what); if (u.length) { const q = u[u.length >> 1]; return { x: q.x, y: q.y, turn: (q.turn ? 0 : Math.PI / 2) + Math.PI }; }
      const f = folkOf(id).find(f => f.id === what), at = f.keeper ? [plan.keeper.x, plan.keeper.y] : f.at, all = []; if (f.keeper) { const q = plan.uses.filter(u => plan.pieces[R.things[u.thing][0]].keeper); all.push(...q.map(u => [u.x, u.y])); } else for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, -1]]) all.push([at[0] + dx, at[1] + dy]);
      const taken = (x, y) => folkOf(id).some(q => q.at && q.at[0] === x && q.at[1] === y), near = q => Math.hypot(q[0] - at[0], q[1] - at[1]), [x, y] = all.filter(q => !plan.solid(...q) && !taken(...q)).sort((a, b) => near(a) - near(b))[0]; return { x, y, turn: Math.atan2(at[1] - y, at[0] - x) };
    }
    // A spot of a doorway, n tiles into the hall from the line where its floor ends, in tiles.
    const spot = (d, n) => ({ x: d.mid.x - d.out[0] * (0.5 + n), y: d.mid.y - d.out[1] * (0.5 + n) });
    const doors = Object.fromEntries(Object.keys(parts).map(id => [id, { name: parts[id].name, does: 'go in' }]));
    const visit = (id, start, going) => ({
      ...(isLand(id) ? { land: parts[id].land, beds: parts[id].beds || [], herd: parts[id].herd, save: farms[id] } : { room: roomOf(id) }), title: [(!wide ? station.name + ' · ' + parts[id].name : isLand(id) ? station.name : parts[id].name).toUpperCase() + (host.title ? '' : ' ▾'), host.title || (() => { list = !list; })], folk: folkOf(id), start, going, places: { ...places, ...doors },
      mark: f => f.job ? host.mark(f) : null, talk: n => host.talk(n, n.def), use: a => isPart(a) ? through(a) : host.use(a, places[a], folkOf(id).find(f => f.keeper)), button: 'button' in parts[id] ? parts[id].button : host.button, hud,
    });
    function open(id, start, going) { const w = OVERWORLD._world(); if (part && isLand(part) && w && w.host) farms[part] = w.sv; if (wide && !isLand(id)) hold(id); part = id; list = busy = false; stood = 0; HallRig.flies(hull = host.hull()); OVERWORLD.visit(S, visit(id, start, going)); }
    function enter(s, id, what) { S = s; way = null; open(id, beside(id, what)); }
    const hold = id => { if (held !== id) HallRig.keep([roomOf(held = id)]); };
    const ready = (id, ms) => { if (isLand(id)) return true; HallRig.flies(host.hull()); return OVERWORLD.ready(visit(id), ms); };
    const move = run => { if (busy) return; busy = true; OVERWORLD.fadeTo(run); };
    // Through a doorway: out of the one that leads back, walking on into the hall.
    const through = to => arrive(to, part), arrive = (to, from) => move(() => {
      const d = doorOf(to, from), a = spot(d, isLand(to) ? STEP : -FROM), b = spot(d, ON), steered = OVERWORLD.steered(); open(to, { x: a.x - 0.5, y: a.y - 0.75, turn: Math.atan2(-d.out[1], -d.out[0]) }, 1); if (way && way.part === to && follow()) return; if (way) way = way.part === to ? null : way;
      const w = OVERWORLD._world(); if (!steered) OVERWORLD.walk({ x: w.room.x + b.x * T, y: w.room.y + b.y * T });
    });

    function refit(id, room) { if (busy) return; const run = () => { parts[id] = room; lay(id); }; if (id !== part) return run(); move(() => { run(); busy = false; const d = planOf(id).doors[0], a = spot(d, 0.6); open(id, { x: a.x - 0.5, y: a.y - 0.75, turn: Math.atan2(-d.out[1], -d.out[0]) }); }); }

    // Closes the list or a talk. False when neither was open.
    function hush() { const open = list; list = false; return open || OVERWORLD.hush(); }

    // The next hall on the shortest way from one part to another.
    function doorTo(from, to) { const seen = { [from]: null }, open = [from]; for (const p of open) for (const a of nextTo(p)) if (!(a in seen)) { seen[a] = p; open.push(a); } let p = to; while (seen[p] !== from) p = seen[p]; return p; }
    const entity = what => { const w = OVERWORLD._world(); return w.E.find(e => e.act === what) || w.npcs.filter(n => n.id === what).map(n => n.keeper ? w.E.find(e => e.keeps) : n)[0]; };
    // One leg of the way: to the doorway, or to the target itself. False when there is nothing more to walk to.
    function follow() { const t = way; if (t.part !== part) return OVERWORLD.order(entity(doorTo(part, t.part))); way = null; const what = t.act || t.id; return !!what && OVERWORLD.order(entity(what)); }
    function goTo(t) { list = false; way = t; return follow() || t.part === part; }
    function jump(t) { way = null; list = false; move(() => open(t.part, beside(t.part, t.act || t.id))); }

    function tick(dt) {
      const w = OVERWORLD._world(); if (!w || busy) return; const p = w.player, at = { x: (p.x - w.room.x) / T, y: (p.y - w.room.y) / T };
      if (parts[part].ship && hull !== host.hull()) return open(part, { x: at.x - 0.5, y: at.y - 0.75, turn: p.heading });   // another ship hangs there now
      if (way && OVERWORLD.steered()) way = null; if (way && !p.path && !p.act && !w.fadeDir && !w.dlg && !follow()) way = null;
      if (isLand(part)) return outside(dt, w, p, at);
      const { x, y } = at, { plan } = w.room, d = plan.way(Math.floor(x), Math.floor(y)), deep = d ? Math.max(-x, -y, x - plan.w, y - plan.h) : 0;
      if (!d) stood = MEANT; else if (deep > IN && (stood += OVERWORLD.steered() ? dt : 0) >= MEANT) return through(d.to);
      if (!w.fadeDir && !w.sculpt) for (const a of nextTo(part).sort((a, b) => far(a, p, w) - far(b, p, w))) if (!ready(a, AHEAD)) break;
    }
    // On land: whoever pushes on against an open door is through; the room behind the nearest one is built ahead.
    function outside(dt, w, p, at) {
      const rel = d => ({ d, deep: (d.mid.x - at.x) * d.out[0] + (d.mid.y - at.y) * d.out[1] - 0.5, side: Math.abs((d.mid.x - at.x) * d.out[1] - (d.mid.y - at.y) * d.out[0]), far: Math.hypot(d.mid.x - at.x, d.mid.y - at.y) }), near = doorsOf(part).map(rel).sort((a, b) => a.far - b.far)[0]; if (!near || w.fadeDir) return;
      const { d, deep, side } = near, on = OVERWORLD.steered() && deep > 0 && deep < NEAR && side < d.wide / 2 && p.vx * d.out[0] + p.vy * d.out[1] > 0.5; stood = on ? stood + dt : 0; if (stood > PUSH) return through(d.to);
      if (near.far < SOON && !w.sculpt) { hold(d.to); ready(d.to, AHEAD); }
    }
    const far = (to, p, w) => { const m = doorOf(part, to).mid; return Math.hypot(m.x * T + w.room.x - p.x, m.y * T + w.room.y - p.y); };

    // ── on the screen: the doors that are out of sight, and the list behind the station's name ──
    function plate(g, x, y, w, h, on) { g.fillStyle = on ? 'rgba(74,46,24,.95)' : 'rgba(24,17,12,.9)'; g.beginPath(); g.roundRect(x, y, w, h, 5); g.fill(); g.strokeStyle = on ? BRASS : 'rgba(180,132,70,.55)'; g.lineWidth = 1.2; g.stroke(); }
    function hud(g, hit) {
      const W = CONFIG.W, H = CONFIG.H, w = OVERWORLD._world(), c = OVERWORLD._cam(); g.textBaseline = 'middle'; g.textAlign = 'center';
      if (list) return menu(g, hit, W, H);
      const px = (e, up = 0) => { const p = OVERWORLD.drawnAt(e); return [(p.x - c.x) * c.z + W / 2, (p.y - up - c.y) * c.z + H / 2]; }, used = [w.player, ...w.npcs].map(e => { const [x, y] = px(e); return e.sub ? [x, y - 6, 110, 140] : [x, y - 26, 84, 100]; }); g.font = 'bold 12px sans-serif'; for (const e of w.E) if (e.way || isPart(e.act) || e.act === 'launch' || (e.def && e.def.job)) {
        const d = e.way, [x, y] = d ? px({ x: e.x - d.out[0] * T / 2, y: e.y - d.out[1] * T / 2 }, 50) : px(e, 40); if (x > 16 && x < W - 16 && y > 60 && y < H - 80) continue;
        const name = isPart(e.act) ? parts[e.act].name : e.name, wd = g.measureText(name).width + 34, a = Math.atan2(y - H / 2, x - W / 2), X = Math.max(8 + wd / 2, Math.min(W - 8 - wd / 2, x)); const want = Math.max(78, Math.min(H - 104, y)), free = Y => Y > 70 && Y < H - 90 && !used.some(q => Math.abs(q[0] - X) < (q[2] + wd) / 2 + 2 && Math.abs(q[1] - Y) < (q[3] + 30) / 2 + 2); let Y = want; for (let i = 0; i < 40 && !free(Y); i++) Y = want + (i % 2 ? -1 : 1) * 12 * (i >> 1); used.push([X, Y, wd, 34]);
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
    return { enter, ready, goTo, jump, refit, tick, targets, part: () => part, roomOf, menu: on => { list = on; }, hush, busy: () => busy || !!way };
  }
  return { create };
})();
if (typeof globalThis !== 'undefined') globalThis.STATION_WALK = STATION_WALK;   // headless runner (build.py --check)
