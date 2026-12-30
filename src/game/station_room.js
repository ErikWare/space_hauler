// station_room.js: the room behind a station's dock. You walk through it instead of starting in the menus.
//
// A station with an entry in STATIONS below has a room; every other station opens its tabs as ever, and so does every
// station without WebGL. In the room s.dockTab is 'room', so no panel shows; places and the quick menu open the same
// tabs, and the tabs' Room button (setDockTab('room')) leads back. Jobs, talks and rewards are the Jobs tab's own:
// this file only calls GAME._providerStatus and GAME.questDomAct and keeps nothing of its own.
//
// To give a station a room, add its entry. Nothing else has to change:
//   style      materials: RoomRig's STYLE (krag, or a world: mira, cinder, selene ...)
//   floor      a room in the form of RoomRig.ROOMS: size, door, start, high, things, hung, rugs. The pieces shipbay,
//              dronerack, storefront, jobsboard and starmap are the PLACES; all five are needed.
//   planet     colours of the world outside the window: [day side, night side], null: only stars
//   folk       the residents. look: a CharRig look; at: floor tile, or keeper: 1 for whoever stands behind the counter;
//              turn: where they look, radians, 0 = east, PI / 2 = south.
//              job: a provider of the Jobs tab ('station', 'main'). 'station' takes name, title and portrait from the
//              station's fixer. of: the faction whose players he deals with. lines: what is said when there is no job.
//
// The rest of the game knows five calls: enter() at the end of docking, leave() on launch, approach() in flight,
// back() for Escape, and tick / draw / tap while here() is true. Walking, people, taps and dialogs are OVERWORLD.visit().
const STATION_ROOM = (() => {
  const S = Math.PI / 2;
  const STATIONS = {
    0: {
      style: 'krag', planet: ['#5f9c57', '#142a3a'],
      floor: {
        size: [8, 11], door: 3, start: { x: 3, y: 7 }, high: 2.3,
        things: [['shipbay', 0, 0], ['starmap', 6, 0], ['counter', 4, 3, { s: 'bar', isle: 1 }], ['dronerack', 0, 5], ['round', 5, 5], ['storefront', 6, 7], ['jobsboard', 5, 9]],
        hung: [['viewport', 4, { w: 4.9, y: 0.68, h: 1.4 }]], rugs: [[2.85, 4.5, 1.3, 5.7]],
      },
      folk: [
        { id: 'brek', job: 'station', look: 'crew_brek', at: [1, 2], turn: S - 0.3 },
        { id: 'voss', job: 'main', of: 'krag', look: 'crew_voss', portrait: 'krag_voss', name: 'VOSS', sub: 'Krag contact', at: [1, 8], turn: 0.4 },
        { id: 'barkeep', look: 'crew_barkeep', name: 'Barkeep', sub: 'rumors', keeper: 1, turn: S, lines: HAIL_RUMORS },
        { id: 'pilot_a', look: 'crew_pilot_a', name: 'Pilot', at: [4, 5], turn: 0.5, lines: HAIL_LINES.hauler },
        { id: 'pilot_b', look: 'crew_pilot_b', name: 'Pilot', at: [6, 5], turn: Math.PI - 0.5, lines: HAIL_LINES.trader },
      ],
    },
  };
  // What the pieces are for, the same at every station: the tab each opens.
  const PLACES = {
    shipbay: { name: 'SHIP BAY', sub: 'loadout, ships', tab: 'loadout' },
    dronerack: { name: 'DRONE RACK', sub: 'hangar, fleet', tab: 'drones' },
    storefront: { name: 'STORE', tab: 'store' },
    jobsboard: { name: 'JOBS BOARD', tab: 'contracts' },
    starmap: { name: 'WARP MAP', sub: 'routes', tab: 'warp' },
    exit: { name: 'LAUNCH' },
  };
  const AHEAD = 3600, BUILD = 4;   // from how far away a room is built, units; ms of a frame spent on it
  const said = {}, faces = {}, ship = { key: '', pic: null };
  let held = false;                // pictures of a room are in memory

  for (const id in STATIONS) RoomRig.add('station_' + id, { name: 'Station', ...STATIONS[id].floor });
  const here = s => s.docked && s.dockTab === 'room';
  const tab = t => GAME.setDockTab(t);

  // ── the people ──
  function portrait(key) {
    if (!key || HEADLESS) return null;
    if (!faces[key]) { faces[key] = new Image(); faces[key].src = GAME._jobPortraitSrc(key); }
    return faces[key];
  }
  const deals = f => f.job && (!f.of || f.of === (GAME.state.playerFaction || 'krag'));
  const status = f => GAME._providerStatus(f.job, GAME.state.dockStationId);
  const jobOf = st => st.held || st.offer;
  const payable = (st, sid) => st.state === 'turnin' && st.held && st.held.stationId === sid;
  function mark(f) {
    if (!deals(f)) return null; const st = status(f);
    return payable(st, GAME.state.dockStationId) ? '✓' : st.offer ? '!' : null;
  }
  // One card per talk: the job he has for you or you have from him, as the Jobs tab knows it, or a line.
  function talk(n) {
    const f = n.def, name = f.name + (f.job ? ' · ' + f.sub : ''), bye = ['Leave', null];
    if (!f.job) { const i = said[f.id] = (said[f.id] === undefined ? 0 : said[f.id] + 1) % f.lines.length; return OVERWORLD.say(n, { name, text: f.lines[i], choices: [bye] }); }
    const board = ['Jobs board', () => { GAME.questDomAct({ dataset: { lact: 'select', provider: f.job } }); tab('contracts'); }];
    if (!deals(f)) return OVERWORLD.say(n, { name, text: 'Your main jobs come from ' + GAME._mainContactInfo().name + '.', choices: [board, bye] });
    const st = status(f), q = jobOf(st), act = (label, qact) => [label, () => GAME.questDomAct({ dataset: { qact, qid: String(q.id) } })];
    if (!q) return OVERWORLD.say(n, { name, text: st.note, choices: [board, bye] });
    const text = q.title + '\n' + (q.description || '') + '\n◇ ' + q.reward + 'cr' + (st.held ? ' · ' + GAME.questProgressText(q) : '');
    OVERWORLD.say(n, { name, text, choices: [...(st.offer ? [act('Take the job', 'accept')] : payable(st, GAME.state.dockStationId) ? [act('Turn in, +' + q.reward + 'cr', 'turnin')] : []), board, bye] });
  }

  // ── the window: the player's own ship on the pad ──
  // Drawn once, and again when the ship, the screen or the graphics context changes.
  function shipPic(width, scale) {
    const id = (GAME.activeShip() || {}).hullKey || 'vulture'; if (!ShipRig.SHIPS[id] || !ShipRig.available()) return null;
    const px = Math.ceil(scale * 2) / 2, key = [id, Math.round(width), px, CharRig.revived()].join();
    if (ship.key !== key && !ShipRig.prepareStep([id], BUILD, true)) {
      const r = ShipRig.create(id, { width, auto: false, cold: true, pitch: 0.5, persp: 0.12 }), c = document.createElement('canvas'), side = Math.ceil(width * 1.2); r.heading = -0.5; r.close = true;
      if (ShipRig.render([r], px)) { c.width = c.height = Math.ceil(side * px); const x = c.getContext('2d'); x.scale(px, px); r.draw(x, side / 2, side / 2); ship.key = key; ship.pic = { c, side }; }
    }
    return ship.pic;
  }
  const STARS = Array.from({ length: 70 }, (_, i) => { const r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }; return [r(1), r(2) * 0.75, 0.4 + r(3) * 0.8, r(4)]; });
  function view(planet, g, w, h, t) {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0b0e1c'); sky.addColorStop(1, '#1a2036'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (const [x, y, r, k] of STARS) { g.fillStyle = 'rgba(255,255,255,' + (0.35 + 0.5 * k) + ')'; g.fillRect(x * w, y * h, r, r); }
    if (planet) { const x = w * 0.84, y = h * 0.52, r = h * 0.62, q = g.createRadialGradient(x - r * 0.5, y - r * 0.5, r * 0.1, x, y, r); q.addColorStop(0, planet[0]); q.addColorStop(1, planet[1]); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    // the pad: a deck running out from under the window, its ring, lamps that blink in turn
    const y0 = h * 0.66, cx = w / 2, cy = h * 0.83; g.fillStyle = '#3d383f'; g.beginPath(); g.moveTo(w * 0.17, y0); g.lineTo(w * 0.83, y0); g.lineTo(w * 1.02, h); g.lineTo(-w * 0.02, h); g.fill(); g.fillStyle = '#5a5157'; g.fillRect(w * 0.17, y0 - 1.5, w * 0.66, 2);
    g.strokeStyle = '#d99a3e'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, w * 0.25, h * 0.13, 0, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 6; i++) { const u = i % 2 ? 1 : -1, d = (i >> 1) / 2, on = Math.floor(t * 1.5) % 3 === i >> 1; g.fillStyle = on ? '#ffcf6e' : '#7a5a34'; g.beginPath(); g.arc(cx + u * w * (0.31 + d * 0.13), y0 + 4 + d * (h - y0 - 10), 2, 0, Math.PI * 2); g.fill(); }
    const p = shipPic(h * 1.45, g.getTransform().a); g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(cx, cy, h * 0.5, h * 0.1, 0, 0, Math.PI * 2); g.fill();
    if (p) g.drawImage(p.c, cx - p.side / 2, cy - h * 0.24 - p.side / 2, p.side, p.side);
  }

  // What OVERWORLD.visit() asks of a room, made of one entry above.
  function host(id) {
    const R = STATIONS[id], st = ForgeWorld.getStations().find(q => q.id === id);
    const folk = R.folk.map(f => { const who = f.job === 'station' ? GAME._stationFixerInfo(id) : null; return { ...f, ...(who && { name: who.name, sub: who.title }), portrait: portrait(who ? who.portraitKey : f.portrait) }; });
    return { room: 'station_' + id, style: R.style, title: st.name.toUpperCase(), folk, places: PLACES, mark, talk, use: act => tab(PLACES[act].tab), leave: () => { input.closeMenu = true; }, view: (...a) => view(R.planet, ...a), button: ['☰ Quick menu', () => tab('loadout')] };
  }
  const has = (s, id) => !!STATIONS[id] && s.playMode !== 'battle' && RoomRig.available();
  // The tabs carry a way back only where there is a room to go back to.
  const sign = on => { if (!HEADLESS) document.body.classList.toggle('hasRoom', on); };

  return {
    STATIONS, PLACES, here,
    // Docked at a station: true when its room opens. false: the tabs do.
    enter(s) {
      const on = has(s, s.dockStationId); sign(on); if (!on) return false;
      s.dockTab = 'room'; held = true; OVERWORLD.visit(s, host(s.dockStationId)); return true;
    },
    leave() { sign(false); OVERWORLD.quit(); },
    // Every frame in flight: the room of the station ahead is built before anyone docks, and let go of when it is far behind.
    approach(s, station, dist) {
      if (station && dist < AHEAD && has(s, station.id)) { held = true; OVERWORLD.ready(host(station.id), BUILD); }
      else if (held && dist > AHEAD * 1.5) { held = false; RoomRig.forget(); }
    },
    // Escape: closes a talk, or leads from a tab back into the room. false: nothing to go back from.
    back(s) {
      if (here(s)) return OVERWORLD.hush();
      if (!s.docked || s.dockKind !== 'station' || !has(s, s.dockStationId)) return false;
      tab('room'); return true;
    },
    tick(dt, s) { if (GAME._vn) input.dock = false; OVERWORLD.tick(dt, s); },
    draw: (g, s) => OVERWORLD.draw(g, s),
    tap: (x, y, s) => OVERWORLD.tap(x, y, s),
    // Plays every room without a screen: walks to everything, and takes and pays a job. Returns the failures.
    selfTest() {
      const fails = [], ck = (c, m) => { if (!c) fails.push('FAIL: ' + m); }, was = RoomRig.available, run = (n, until) => { for (let i = 0; i < n && !until(); i++) GAME.update(1 / 30); return until(); };
      try {
        GAME.init(); const s = GAME.state; s.titleOpen = false; s.tutorialActive = false;
        GAME.openDock(0); ck(s.dockTab === 'loadout', 'without WebGL docking opens the tabs'); ck(!this.back(s), 'and Escape launches'); GAME.closeDock();
        RoomRig.available = () => true;
        const other = ForgeWorld.getStations().find(st => !STATIONS[st.id]); if (other) { GAME.openDock(other.id); ck(s.dockTab === 'loadout', other.name + ' has no room and opens its tabs'); GAME.closeDock(); }
        for (const key in STATIONS) {
          const id = +key, name = 'room ' + id + ': ', R = STATIONS[id], acts = Object.keys(PLACES).filter(a => a !== 'exit'); GAME.openDock(id); ck(here(s), name + 'docking starts in it');
          const w = OVERWORLD.visit(s, host(id)), floor = { x: w.player.x, y: w.player.y + 100, name: 'the free floor' }, order = e => ck(OVERWORLD.order(e), name + 'there is a way to ' + e.name);
          ck(acts.every(a => w.E.some(e => e.act === a)), name + 'has every place'); ck(R.folk.every(f => CharRig.LOOKS[f.look]) && new Set(R.folk.map(f => f.look)).size === R.folk.length, name + 'every resident has a look of their own');
          order(floor); ck(run(400, () => !w.player.path) && here(s), name + 'walks about');
          for (const a of acts) { const e = w.E.find(q => q.act === a); order(e); ck(run(400, () => s.dockTab === PLACES[a].tab), name + a + ' opens ' + PLACES[a].tab); ck(this.back(s) && here(s), name + 'and Escape leads back'); }
          for (const f of R.folk) { order(f.keeper ? w.E.find(e => e.counter) : w.byId[f.id]); ck(run(400, () => !!w.dlg) && w.dlg.npc.def.id === f.id, name + f.id + ' talks'); ck(this.back(s) && !w.dlg && here(s), name + 'Escape ends the talk'); }
          run(400, () => !!w.near); input.dock = true; ck(run(60, () => !!w.dlg), name + 'E talks to who is near'); this.back(s);
          // the jobs of the room are the jobs of the tab
          const f = R.folk.find(q => q.job === 'station'); GAME._vnSave().seen.onb_done = true; GAME.generateStationQuests(ForgeWorld.getStations().find(q => q.id === id), s); const q = GAME._providerStatus('station', id).offer;
          ck(!!q && mark(f) === '!', name + 'a job on offer shows'); order(w.byId[f.id]); run(400, () => !!w.dlg); const take = w.dlg.choices.find(c => c[0] === 'Take the job'); ck(!!take, name + 'and can be taken'); w.dlg = null; if (take) take[1]();
          ck(s.quests.includes(q) && GAME._providerStatus('station', id).held === q && mark(f) === null, name + 'the job taken in the room is the one in the Jobs tab');
          order(w.byId.exit); ck(run(400, () => !s.docked), name + 'the way out launches');
        }
      } catch (e) { fails.push('FAIL: exception ' + (e && e.stack || e)); }
      RoomRig.available = was; OVERWORLD.quit(); GAME.init(); return fails;
    },
  };
})();
if (typeof globalThis !== 'undefined') globalThis.STATION_ROOM = STATION_ROOM;   // headless runner (build.py --check)
