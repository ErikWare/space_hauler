// station_room.js: the station behind a dock. You walk through it instead of starting in the menus.
//
// A station with an entry in STATION_HALLS (content/) has halls (its data beside it, in the form of mira_station.js, walked by
// station_walk.js); every other station opens its tabs as ever, and so does every station without WebGL. In the halls
// s.dockTab is 'room', so no panel shows; places and the quick menu open the same tabs, and the tabs' Room button
// (setDockTab('room')) leads back to where one stood. Jobs, talks and rewards are the Jobs tab's own: this file only calls
// GAME._providerStatus and GAME.questDomAct and keeps nothing of its own.
//
// To give a station halls, write its data and add it there. Nothing else has to change.
//
// The rest of the game knows five calls: enter() at the end of docking, leave() on launch, approach() in flight,
// back() for Escape, and tick / draw / tap while here() is true.
const STATION_ROOM = (() => {
  const STATIONS = STATION_HALLS;
  const AHEAD = 3600, BUILD = 4;   // from how far away the first hall is built, units; ms of a frame spent on it
  const said = {}, faces = {}, walks = {};
  let held = null;                 // the station whose halls are in memory

  const here = s => s.docked && s.dockTab === 'room';
  const tab = t => GAME.setDockTab(t), walkOf = s => walks[s.dockStationId], placesOf = () => STATIONS[GAME.state.dockStationId].places;

  // ── the people ──
  function portrait(key) {
    if (!key || HEADLESS) return null;
    if (!faces[key]) { faces[key] = new Image(); faces[key].src = GAME._jobPortraitSrc(key); }
    return faces[key];
  }
  const deals = f => f.job && (!f.faction || f.faction === (GAME.state.playerFaction || 'krag'));
  const status = f => GAME._providerStatus(f.job, GAME.state.dockStationId);
  const jobOf = st => st.held || st.offer;
  const payable = (st, sid) => st.state === 'turnin' && st.held && st.held.stationId === sid;
  function mark(f) {
    if (!deals(f)) return null; const st = status(f);
    return payable(st, GAME.state.dockStationId) ? '✓' : st.offer ? '!' : null;
  }
  const line = f => f.lines[said[f.id] = (said[f.id] === undefined ? 0 : said[f.id] + 1) % f.lines.length];
  // One card per talk: the job he has for you or you have from him, as the Jobs tab knows it, or a line.
  function talk(n) {
    const f = n.def, name = f.name + (f.job ? ' · ' + f.sub : ''), bye = ['Leave', null];
    if (!f.job) { const p = f.offers && placesOf()[f.offers]; return OVERWORLD.say(n, { name, text: line(f), choices: [...(p ? [[p.name, () => tab(p.tab)]] : []), bye] }); }
    const board = ['Jobs board', () => { GAME.questDomAct({ dataset: { lact: 'select', provider: f.job } }); tab('contracts'); }];
    if (!deals(f)) return OVERWORLD.say(n, { name, text: 'Your main jobs come from ' + GAME._mainContactInfo().name + '.', choices: [board, bye] });
    const st = status(f), q = jobOf(st), act = (label, qact) => [label, () => GAME.questDomAct({ dataset: { qact, qid: String(q.id) } })];
    if (!q) return OVERWORLD.say(n, { name, text: st.note, choices: [board, bye] });
    const text = q.title + '\n' + (q.description || '') + '\n◇ ' + q.reward + 'cr' + (st.held ? ' · ' + GAME.questProgressText(q) : '');
    OVERWORLD.say(n, { name, text, choices: [...(st.offer ? [act('Take the job', 'accept')] : payable(st, GAME.state.dockStationId) ? [act('Turn in, +' + q.reward + 'cr', 'turnin')] : []), board, bye] });
  }

  // What a walk asks of the game.
  const host = {
    button: ['☰ Quick menu', () => tab('loadout')], portrait, mark, talk,
    hull: () => { const id = (GAME.activeShip() || {}).hullKey; return ShipRig.SHIPS[id] ? id : 'vulture'; },
    use(act, place) { if (place.tab) tab(place.tab); else if (place.lines) OVERWORLD.say(null, { name: place.name, text: line({ id: act, lines: place.lines }), choices: [['Leave', null]] }); else input.closeMenu = true; },
  };
  for (const id in STATIONS) walks[id] = STATION_WALK.create(STATIONS[id], host);
  const has = (s, id) => !!STATIONS[id] && s.playMode !== 'battle' && RoomRig.available();
  const hold = id => { if (held !== null && held !== id) RoomRig.forget(); held = id; };
  // The tabs carry a way back only where there is a room to go back to.
  const sign = on => { if (!HEADLESS) document.body.classList.toggle('hasRoom', on); };

  return {
    STATIONS, here,
    // Docked at a station: true when one stands in it, beside the ship. false: the tabs open.
    enter(s) {
      const on = has(s, s.dockStationId); sign(on); if (!on) return false;
      s.dockTab = 'room'; hold(s.dockStationId); walkOf(s).enter(s, STATIONS[s.dockStationId].start); return true;
    },
    // Of the halls only the first stays, for the next time.
    leave() { const s = GAME.state, id = s.dockStationId; sign(false); OVERWORLD.quit(); if (held === id) HallRig.keep([walks[id].roomOf(STATIONS[id].start)]); },
    // Every frame in flight: the first hall of the station ahead is built before anyone docks, and let go of when it is far behind.
    approach(s, station, dist) {
      if (station && dist < AHEAD && has(s, station.id)) { hold(station.id); walks[station.id].ready(STATIONS[station.id].start, BUILD); }
      else if (held !== null && dist > AHEAD * 1.5) hold(null);
    },
    // Escape: closes the list or a talk, or leads from a tab back into the room. false: nothing to go back from.
    back(s) {
      if (here(s)) return walkOf(s).hush();
      if (!s.docked || s.dockKind !== 'station' || !has(s, s.dockStationId)) return false;
      tab('room'); return true;
    },
    tick(dt, s) { if (GAME._vn) input.dock = false; OVERWORLD.tick(dt, s); if (here(s)) walkOf(s).tick(dt, s); },
    draw: (g, s) => OVERWORLD.draw(g, s),
    tap: (x, y, s) => OVERWORLD.tap(x, y, s),
    // Plays every station without a screen: walks to everything, and takes and pays a job. Returns the failures.
    selfTest() {
      const fails = [], ck = (c, m) => { if (!c) fails.push('FAIL: ' + m); }, was = [RoomRig.available, HallRig.prepareStep, HallRig.room], run = (n, until) => { for (let i = 0; i < n && !until(); i++) GAME.update(1 / 30); return until(); };
      try {
        GAME.init(); const s = GAME.state; s.titleOpen = false; s.tutorialActive = false;
        GAME.openDock(0); ck(s.dockTab === 'loadout', 'without WebGL docking opens the tabs'); ck(!this.back(s), 'and Escape launches'); GAME.closeDock();
        RoomRig.available = () => true; HallRig.prepareStep = () => 0; HallRig.room = () => null;
        const other = ForgeWorld.getStations().find(st => !STATIONS[st.id]); if (other) { GAME.openDock(other.id); ck(s.dockTab === 'loadout', other.name + ' has no halls and opens its tabs'); GAME.closeDock(); }
        for (const key in STATIONS) {
          const id = +key, name = 'station ' + id + ': ', { places, start, parts } = STATIONS[id], W = walks[id], world = () => OVERWORLD._world(), still = () => run(200, () => !W.busy() && !world().fadeDir); s.quests = [];   // one job of a fixer at a time, wherever it is from
          GAME.openDock(id); ck(here(s) && W.part() === start && !!parts[start].ship, name + 'docking starts beside the ship'); still();
          const all = W.targets(); ck(Object.keys(places).every(a => all.some(t => t.act === a) || Object.values(parts).some(p => p.folk.some(f => f.offers === a))), name + 'has every place, as a thing or with someone');
          for (const t of all) {
            W.goTo(t); const place = t.act && places[t.act];
            if (t.kind === 'part') ck(run(1200, () => W.part() === t.part), name + 'a way to ' + t.name);
            else if (t.id) { ck(run(1200, () => !!world().dlg) && world().dlg.npc.def.id === t.id, name + t.name + ' talks'); const f = Object.values(parts).flatMap(p => p.folk).find(f => f.id === t.id); if (f.offers) { world().dlg.choices[0][1](); ck(s.dockTab === places[f.offers].tab, name + t.name + ' takes one on to ' + f.offers); this.back(s); world().dlg = null; } else ck(this.back(s) && !world().dlg && here(s), name + 'Escape ends the talk'); }
            else if (place.tab) { ck(run(1200, () => s.dockTab === place.tab), name + t.act + ' opens ' + place.tab); ck(this.back(s) && here(s), name + 'and Escape leads back'); }
            else if (place.lines) { ck(run(1200, () => !!world().dlg) && this.back(s) && !world().dlg && here(s), name + t.name + ' answers, and Escape ends it'); }
            still();
          }
          // the jobs of the people are the jobs of the tab
          const giver = Object.values(parts).flatMap(p => p.folk).find(f => f.job === 'station'), f = { ...giver, faction: RESIDENTS[giver.id].faction }; GAME._vnSave().seen.onb_done = true; GAME.generateStationQuests(ForgeWorld.getStations().find(q => q.id === id), s); const q = GAME._providerStatus('station', id).offer;
          ck(!!q && mark(f) === '!', name + 'a job on offer shows'); W.goTo(all.find(t => t.id === giver.id)); run(1200, () => !!world().dlg); const take = world().dlg.choices.find(c => c[0] === 'Take the job'); ck(!!take, name + 'and can be taken'); world().dlg = null; if (take) take[1]();
          ck(s.quests.includes(q) && GAME._providerStatus('station', id).held === q && mark(f) === null, name + 'the job taken from a person is the one in the Jobs tab');
          W.goTo(all.find(t => t.act && !places[t.act].tab && !places[t.act].lines)); ck(run(1200, () => !s.docked), name + 'the way out launches');
          GAME.openDock(id); ck(here(s) && W.part() === start, name + 'docking again starts beside the ship again'); GAME.closeDock();
        }
      } catch (e) { fails.push('FAIL: exception ' + (e && e.stack || e)); }
      [RoomRig.available, HallRig.prepareStep, HallRig.room] = was; OVERWORLD.quit(); GAME.init(); return fails;
    },
  };
})();
if (typeof globalThis !== 'undefined') globalThis.STATION_ROOM = STATION_ROOM;   // headless runner (build.py --check)
