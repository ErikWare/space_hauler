// station_room.js: the station behind a dock. You walk through it instead of starting in the menus.
//
// Every station has its halls in STATION_HALLS (content/), each in the form of mira_station.js, walked by station_walk.js; without
// WebGL a station opens its tabs. In the halls
// s.dockTab is 'room', so no panel shows; places and the quick menu open the same tabs, and the tabs' Room button
// (setDockTab('room')) leads back to where one stood. Jobs, talks and rewards are the Jobs tab's own: this file only calls
// GAME._providerStatus and GAME.questDomAct. What people have besides (residents.js: rumour, riddles, errand) is kept among the
// flags of the story.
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
    if (step(f)) return '!'; if (!deals(f)) return null; const st = status(f);
    return payable(st, GAME.state.dockStationId) ? '✓' : st.offer ? '!' : null;
  }
  function line(f) { const { after } = RESIDENTS[f.id] || {}, L = after && GAME._vnSave().seen[after.seen] ? after.lines : f.lines; return L[said[f.id] = (said[f.id] === undefined ? 0 : said[f.id] + 1) % L.length]; }

  // ── what someone has besides a line ──
  const flags = () => GAME._vnSave().flags;
  const step = f => { const { errand: e } = RESIDENTS[f.id] || {}; return e && e.steps.find(q => q.at === (flags()[e.flag] | 0)); };
  // The place a barkeep has heard of: a site nobody has found, near the station. One at a time, until it is found.
  function heard(f) {
    const last = GAME.siteById(flags()['rumour_' + f.id]); if (last && !last.discovered) return null;
    const st = ForgeWorld.getStations().find(q => q.id === GAME.state.dockStationId), to = GAME._siteToPointAt({ x: st.pos.x, y: st.pos.y, dangerLevel: GAME._stationDanger(st) }); return to && !to.marked ? to : null;
  }
  function tell(n, name, to) {
    const s = GAME.state; flags()['rumour_' + n.def.id] = to.id; to.marked = true; if (!s.navWaypoint) s.navWaypoint = { x: to.x, y: to.y }; toast('⌖ ' + to.name + ' is on your map', '#7fdfff', 2.6);
    OVERWORLD.say(n, { name, text: RESIDENTS[n.def.id].rumour.replace('%s', to.name), choices: [['Leave', null]] });
  }
  function riddle(n, name) {
    const i = said.riddle = ((said.riddle | 0) + 1) % HAIL_RIDDLES.length, r = HAIL_RIDDLES[i], again = ['Another', () => riddle(n, name)], bye = ['Leave', null];
    OVERWORLD.say(n, { name, text: r.q, choices: r.a.map((a, j) => [a, () => OVERWORLD.say(n, { name, text: j === r.ok ? r.win : r.lose, choices: [again, bye] })]) });
  }
  function besides(n, name) {
    const f = n.def, { rumour, riddles } = RESIDENTS[f.id] || {}, to = rumour && heard(f); return [...(to ? [['Heard anything?', () => tell(n, name, to)]] : []), ...(riddles ? [['Try a riddle', () => riddle(n, name)]] : [])];
  }
  // One card per talk: the job he has for you or you have from him, as the Jobs tab knows it, or a line.
  function talk(n) {
    const f = n.def, name = f.name + (f.job ? ' · ' + f.sub : ''), bye = ['Leave', null];
    const e = step(f); if (e) return OVERWORLD.say(n, { name, text: e.ask, choices: [[e.does, () => { flags()[RESIDENTS[f.id].errand.flag] = e.at + 1; OVERWORLD.say(n, { name, text: e.says, choices: [bye] }); }], bye] });
    if (!f.job) { const p = f.offers && placesOf()[f.offers]; return OVERWORLD.say(n, { name, text: line(f), choices: [...(p ? [[p.name, () => tab(p.tab)]] : []), ...besides(n, name), bye] }); }
    const board = ['Jobs board', () => { GAME.questDomAct({ dataset: { lact: 'select', provider: f.job } }); tab('contracts'); }];
    if (!deals(f)) return OVERWORLD.say(n, { name, text: line(f) + '\nYour main jobs come from ' + GAME._mainContactInfo().name + '.', choices: [board, bye] });
    const st = status(f), q = jobOf(st), act = (label, qact) => [label, () => GAME.questDomAct({ dataset: { qact, qid: String(q.id) } })];
    if (!q) return OVERWORLD.say(n, { name, text: line(f) + '\n' + st.note, choices: [board, bye] });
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
  const has = s => s.playMode !== 'battle' && RoomRig.available();
  const hold = id => { if (held !== null && held !== id) RoomRig.forget(); held = id; };
  // The tabs carry a way back only where there is a room to go back to.
  const sign = on => { if (!HEADLESS) document.body.classList.toggle('hasRoom', on); };

  return {
    STATIONS, here,
    // Docked at a station: true when one stands in it, beside the ship. false: the tabs open.
    enter(s) {
      const on = has(s); sign(on); if (!on) return false;
      s.dockTab = 'room'; hold(s.dockStationId); walkOf(s).enter(s, STATIONS[s.dockStationId].start); return true;
    },
    // Of the halls only the first stays, for the next time.
    leave() { const s = GAME.state, id = s.dockStationId; sign(false); OVERWORLD.quit(); if (held === id) HallRig.keep([walks[id].roomOf(STATIONS[id].start)]); },
    // Every frame in flight: the first hall of the station ahead is built before anyone docks, and let go of when it is far behind.
    approach(s, station, dist) {
      if (station && dist < AHEAD && has(s)) { hold(station.id); walks[station.id].ready(STATIONS[station.id].start, BUILD); }
      else if (held !== null && dist > AHEAD * 1.5) hold(null);
    },
    // Escape: closes the list or a talk, or leads from a tab back into the room. false: nothing to go back from.
    back(s) {
      if (here(s)) return walkOf(s).hush();
      if (!s.docked || s.dockKind !== 'station' || !has(s)) return false;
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
        ck(ForgeWorld.getStations().every(st => STATIONS[st.id]), 'every station has its halls');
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
        // what people have besides a line: a letter from one to the other, a place on the map, a riddle; and all of it after a load
        const ask = key => { const R = RESIDENTS[key], f = { id: key, name: R.name, lines: R.lines }; GAME.openDock(R.station); still(); talk({ def: f }); return { f, says: () => OVERWORLD._world().dlg.text, pick: t => { const c = OVERWORLD._world().dlg.choices.find(c => c[0] === t); if (c) c[1](); return !!c; } }; };
        const still = () => run(200, () => !OVERWORLD._world().fadeDir), load = () => { GAME.closeDock(); const d = JSON.parse(JSON.stringify(GAME.serializeGame())); GAME.init(); GAME.applySaveData(d); GAME.state.titleOpen = false; }, [orla, runa] = ['shrine_orla', 'vesper_runa'], O = RESIDENTS[orla].errand.steps, R = RESIDENTS[runa].errand.steps[0];
        let q = ask(runa); ck(!q.pick(R.does) && !mark(q.f), 'without the letter Runa expects none'); q = ask(orla); ck(mark(q.f) === '!' && q.pick(O[0].does) && q.says() === O[0].says && !mark(q.f), 'Orla gives the letter once'); load();
        q = ask(runa); ck(mark(q.f) === '!' && q.pick(R.does) && q.says() === R.says, 'Runa takes it, after a load too'); load(); q = ask(orla); ck(q.pick(O[1].does) && !mark(q.f), 'and Orla hears of it'); q = ask(orla); ck(!q.pick(O[0].does) && !q.pick(O[1].does), 'the letter is done');
        for (const { key, station } of RESIDENT_TABLE.filter(r => r.rumour)) {
          const known = new Set(GAME.state.sites.filter(t => t.marked).map(t => t.id)); q = ask(key); ck(q.pick('Heard anything?'), key + ' has a rumour'); const to = GAME.state.sites.find(t => t.marked && !known.has(t.id));
          ck(to && !to.discovered && q.says().includes(to.name), key + ' at ' + station + ' puts a place nobody found on the map'); load(); q = ask(key); ck(GAME.siteById(to.id).marked && !q.pick('Heard anything?'), key + ': one at a time, after a load too'); GAME.siteById(to.id).discovered = true; q = ask(key); ck(q.pick('Heard anything?'), key + ': the next once it is found');
        }
        q = ask('sorn_ludo'); for (const _ of HAIL_RIDDLES) { ck(q.pick('Try a riddle') || q.pick('Another'), 'Ludo has a riddle'); const now = HAIL_RIDDLES.find(x => x.q === q.says()); ck(now && q.pick(now.a[now.ok]) && q.says() === now.win, 'and knows the answer'); } GAME.closeDock();
      } catch (e) { fails.push('FAIL: exception ' + (e && e.stack || e)); }
      [RoomRig.available, HallRig.prepareStep, HallRig.room] = was; OVERWORLD.quit(); GAME.init(); return fails;
    },
  };
})();
if (typeof globalThis !== 'undefined') globalThis.STATION_ROOM = STATION_ROOM;   // headless runner (build.py --check)
