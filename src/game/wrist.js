// wrist.js: the console on the hero's wrist. Ship, quests, hold, fleet and map, from flight, a planet or a station room.
//
// It only looks. Every value comes from the state and functions the station screens read, and nothing here writes to the
// game. Nothing is paused: the console is a panel over part of the screen, and a touch beside it flies, walks and fires.
// When the ship is hit it folds to its title by itself, so the fight is in view; a tap on the title opens it at once, and it
// opens again after the quiet time that ends a fight for the repair drones. A hail talk folds it too: its answers lie below.
//
// main.js draws the button in flight and passes taps on; overworld.js has it in its top bar, on planets and in rooms. While
// the console is open a timer looks 4 times a second whether the text has changed; closed, there is no timer.
const WRIST = (() => {
  const EVERY = 250, BTN = { w: 56, h: 44 };   // ms between two looks; the button's touch target, logical px
  let el = null, timer = 0, open = false, tab = 'ship', folded = false, was = false, html = '';

  // ── the pages: state in, html out ──
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const tint = (text, col) => '<span style="color:' + col + '">' + esc(text) + '</span>';
  const row = (label, body) => '<div class="wrRow"><i>' + label + '</i><div>' + body + '</div></div>';
  const head = text => '<h3>' + text + '</h3>';
  const note = text => '<p>' + text + '</p>';
  const bar = (v, max, col) => '<span class="wrBar"><span style="background:' + col + ';width:' + Math.round(clamp(max > 0 ? v / max : 0, 0, 1) * 100) + '%"></span></span>';
  const chip = (text, col) => '<li' + (col ? ' style="color:' + col + '"' : '') + '>' + esc(text) + '</li>';
  const chips = (title, list) => list.length ? head(title) + '<ul>' + list.join('') + '</ul>' : '';

  const tier = d => DRONES.tiers[d.tier].name;
  const role = d => GAME.onWing(d) ? tint(GAME.droneLabel(d), FLEET.classes[GAME.droneClass(d)].col) + (withdrew(d) ? ' ○ mending' : ' ● ready') : esc(GAME.droneLabel(d));

  const CONTACT = { main: () => GAME._mainContactInfo(), station: q => GAME._stationFixerInfo(q.mercStationId), side: q => GAME._sideContactInfo(q), open: () => GAME._openContactInfo() };
  const giver = q => CONTACT[GAME.questProvider(q)](q).name;
  // Asked of a copy: some jobs note their progress on themselves when asked for it.
  function progress(quest) {
    const q = { ...quest }, st = GAME._questStation(q);
    return GAME.questCanTurnIn(q) ? tint('▸ turn in at ' + (st ? st.name : 'issuer'), '#7bd88f') : esc(GAME.questProgressText(q));
  }

  const PAGES = {
    ship(s) {
      const ship = GAME.activeShip(), guns = GAME.hullWeaponSlots(), wing = GAME.escorts(), q = s.quests.find(j => j.id === s.activeQuestId);
      const rack = (from, n) => { const on = ship.slots.slice(from, from + n).filter(Boolean).map(i => esc(i.name)), free = n - on.length; return on.concat(free ? (free > 1 ? free + ' ' : '') + 'empty' : []).join(' · '); };
      return '<div class="wrShip"><b>' + esc(ship.name) + '</b><span>hull ' + Math.round(s.hp.hull) + '/' + Math.round(s.hp.hullMax) + '</span>' + bar(s.hp.hull, s.hp.hullMax, '#7bd88f') + '</div>'
        + row('Guns', rack(0, guns)) + row('Systems', rack(guns, GAME.hullSystemSlots()))
        + row('Wing', wing.map(d => esc(tier(d)) + ' ' + role(d)).join('<br>') || 'empty')
        + head('Quest') + note(q ? esc(giver(q)) + ': ' + progress(q) : s.quests.length ? 'No job tracked.' : 'No jobs held.')
        + note('⚠ Changing modules needs a dock');
    },
    quests(s) {
      const card = (title, who, pay, on, text) => '<div class="wrCard' + (on ? ' on' : '') + '"><b>' + esc(title) + '</b><div>' + esc(who) + ' · ◇ ' + pay + 'cr' + (on ? ' · TRACKING' : '') + '</div><div>' + text + '</div></div>';
      return s.quests.map(q => card(q.title, giver(q), q.reward, q.id === s.activeQuestId, progress(q)))
        .concat(s.contracts.map(c => card(c.title, CONTACT.open().name, c.reward, false, esc(GAME.contractProgressText(c))))).join('') || note('No jobs held. Talk to someone at a station.');
    },
    hold(s) {
      const ore = CONFIG.rings.filter(r => s.ore[r.type] && s.ore[r.type].count > 0).map(r => chip((CONFIG.oreNames[r.type] || r.type) + ' ×' + s.ore[r.type].count, r.col));
      const bars = DRONES.barTypes.filter(t => s.refinedBars[t] > 0).map(t => chip(t + ' bars ×' + s.refinedBars[t]));
      const goods = Object.keys(s.planetCargo || {}).map(k => [OVERWORLD.GOODS[k] || OVERWORLD.SEEDS[k], s.planetCargo[k]]).filter(([d, n]) => d && d.sell > 0 && n > 0).map(([d, n]) => chip(d.em + ' ' + d.name + ' ×' + n));
      const same = new Map(); for (const { item } of GAME._invSortedForDisplay()) { const k = item.tier + '|' + item.name, have = same.get(k); if (have) have.n++; else same.set(k, { item, n: 1 }); }
      return (chips('Ore', ore) + chips('Bars', bars) + chips('Planet goods', goods) + chips('Modules', [...same.values()].map(({ item, n }) => chip(item.name + (n > 1 ? ' ×' + n : ''), GH_RARITY[item.tier])))) || note('cargo empty');
    },
    fleet(s) {
      const all = s.playerFleet, n = r => all.filter(d => d.role === r).length, wing = GAME.escorts().sort((a, b) => (a.formationIdx ?? 99) - (b.formationIdx ?? 99));
      const life = d => '<div class="wrLife">HP ' + Math.round(d.hp) + '/' + Math.round(d.maxHp) + bar(d.hp, d.maxHp, '#7bd88f') + 'SH ' + Math.round(d.shield) + '/' + Math.round(d.maxShield) + bar(d.shield, d.maxShield, '#57d1c9') + '</div>';
      const trip = d => d.role === 'trade' ? '<div>' + esc(GAME._stName(d.fromId) + ' → ' + GAME._stName(d.toId)) + ' · ETA ' + GAME._fmtEta((d.arriveMs - GAME._nowMs()) / 1000) + ' · +' + d.payout + 'cr</div>'
        : d.role === 'claim' ? '<div>+' + d.payout + 'cr waiting: claim it at a dock</div>' : '';
      return note('Owned ' + all.length + '/' + DRONES.ownedMax + ' · Wing ' + wing.length + '/' + GAME.escortCap() + ' · On trade runs ' + n('trade') + (n('claim') ? ' · Ready to claim ' + n('claim') : ''))
        + wing.concat(all.filter(d => !GAME.onWing(d))).map(d => '<div class="wrCard"><b>' + esc(tier(d)) + '</b> ' + role(d) + trip(d) + life(d) + '</div>').join('');
    },
  };

  // ── when and where ──
  const flying = s => !s.onPlanet && !s.docked;
  const may = s => !(s.titleOpen || s.victoryOpen || s.warpOverlay || s.galaxyMapOpen || s.dead || GAME._vn || s.playMode === 'battle' || (s.docked && !STATION_ROOM.here(s)));
  const hit = s => s.hp._sinceHit < CONFIG.mend.quiet;
  const busy = s => flying(s) && (hit(s) || !!s._hailTalk);
  // In flight left of the credits, where planets and rooms have it too.
  function button() { const k = Math.min(CONFIG.W / 390, CONFIG.H / 700); return { x: CONFIG.W - 116 * k - BTN.w, y: 0, ...BTN }; }
  // Logical px. In flight under the dock buttons and beside the mini-map, on a planet between the hero and the tool bar, in
  // a room over its upper half, for you come in below: no button or gauge lies under it, nor the ship. On a wide screen it
  // stands left of the ship or hero.
  function area(s) {
    const { W, H } = CONFIG, wide = W > H, w = Math.min(380, wide ? W / 2 - 60 : W - 24);
    if (!flying(s)) return !wide && s.docked ? { x: 12, y: 52, w, end: H / 2 - 40 } : { x: 12, y: wide ? 136 : H / 2 + 44, w, end: H - 108 };
    const { dock, map, quest } = GAME.gameButtons();
    return { x: 8, y: dock.y + dock.h + 6, w: Math.min(w, map.x - 16), end: wide ? quest.y - 6 : H / 2 - 34 };
  }

  // ── the panel ──
  function dom() {
    if (el) return el;
    el = document.getElementById('wristPanel'); el.body = document.getElementById('wrBody'); el.title_ = document.getElementById('wrTitle');
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) pick(b.dataset.tab); else if (b.id === 'wrClose') toggle(); else { folded = !folded; paint(); }
    });
    el.addEventListener('mousedown', e => e.preventDefault());                          // no button keeps the keyboard: keys go on flying the ship
    el.addEventListener('wheel', e => e.stopPropagation(), { passive: true });          // scrolls the page here, does not zoom the game
    return el;
  }
  function paint() {
    if (HEADLESS) return;
    const s = GAME.state, p = dom(), E = CONFIG.EDGE, a = area(s), k = innerWidth / (CONFIG.W + E.l + E.r), px = v => Math.round(v * k) + 'px';
    const css = 'left:' + px(E.l + a.x) + ';top:' + px(E.t + a.y) + ';width:' + px(a.w) + ';max-height:' + px(a.end - a.y);
    if (p.css !== css) p.style.cssText = p.css = css;
    p.classList.add('show'); p.classList.toggle('folded', folded);
    const title = (flying(s) && hit(s) ? '⚠ UNDER FIRE' : 'CONSOLE') + (folded ? ' ▾' : ''); if (p.title_.textContent !== title) p.title_.textContent = title;
    for (const b of p.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
    const now = folded ? html : PAGES[tab](s); if (now !== html) p.body.innerHTML = html = now;
  }
  function tick() {
    const s = GAME.state; if (!may(s)) return close();
    const b = busy(s); if (b !== was) folded = was = b;
    paint();
  }
  function close() {
    if (!open) return false;
    open = false; clearInterval(timer);
    if (!HEADLESS) dom().classList.remove('show');
    return true;
  }
  function toggle() {
    if (close()) return sfx('drop');
    const s = GAME.state; if (!may(s)) return;
    open = true; folded = false; was = busy(s); sfx('grab'); paint();
    if (!HEADLESS) timer = setInterval(tick, EVERY);
  }
  // MAP is the map of the place: the galaxy map in flight, the world's own map on a planet, the warp map in a station.
  function pick(t) {
    const s = GAME.state;
    if (t !== 'map') { tab = t; paint(); if (!HEADLESS) dom().body.scrollTop = 0; return; }
    close();
    if (s.onPlanet) OVERWORLD.map(); else if (s.docked) GAME.setDockTab(STATION_ROOM.PLACES.starmap.tab); else GAME.openGalaxyMap();
  }

  return {
    toggle, close, isOpen: () => open,
    // The button in flight.
    draw(g) {
      if (!may(GAME.state)) return;
      const r = button(); g.fillStyle = open ? '#57d1c9' : 'rgba(20,29,43,0.9)'; g.strokeStyle = '#333f50'; g.lineWidth = 1;
      g.beginPath(); g.roundRect(r.x, r.y + 8, r.w, r.h - 16, 8); g.fill(); g.stroke();
      g.fillStyle = open ? '#0d1017' : '#e8edf4'; g.font = 'bold 12px monospace'; g.textAlign = 'center'; g.fillText('CONSOLE', r.x + r.w / 2, r.y + r.h / 2 + 4); g.textAlign = 'left';
    },
    tap(x, y) {
      const r = button(); if (!may(GAME.state) || x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return false;
      toggle(); return true;
    },
    // Every page of a new game and of a full one, the save as it was before; the button, the fold and the map. Returns the failures.
    selfTest() {
      const fails = [], ck = (c, m) => { if (!c) fails.push('FAIL: ' + m); };
      const kept = () => JSON.stringify({ ...GAME.serializeGame(), savedAt: 0 });
      const pages = (s, name) => { const was = kept(), out = {}; for (const t in PAGES) { out[t] = PAGES[t](s); ck(out[t] && !/undefined|NaN|null|\[object/.test(out[t]), name + ': ' + t + ' says ' + out[t]); } ck(kept() === was, name + ': looking changes the save'); return out; };
      try {
        GAME.init(); let s = GAME.state; s.titleOpen = false; s.tutorialActive = false;
        let p = pages(s, 'new game'); ck(p.ship.includes('needs a dock') && p.quests.includes('No jobs held'), 'a new game has no jobs');
        const st = ForgeWorld.getStations()[0], job = GAME.makeTutorQuest('refine_drone', st), item = s.ships[0].slots.find(Boolean);
        s.quests = [job, ...Array.from({ length: 12 }, (_, i) => ({ ...GAME.makeTutorQuest('haul_gold', st), id: 900 + i, title: 'A LONG <TITLE> ' + 'OF MANY WORDS '.repeat(6) }))]; s.activeQuestId = job.id; job.have = 1;   // its progress as last noted, out of date by now
        s.ore.gold = { ...s.ore.gold, count: 7 }; s.refinedBars.silver = 4; s.planetCargo = { carrot: 9, old: 3 }; for (let i = 0; i < 200; i++) s.inventory.push(item);
        for (let i = 0; i < DRONES.ownedMax; i++) { const T = DRONES.tiers[i % 3]; s.playerFleet.push({ id: 700 + i, tier: i % 3, cls: 'attack', role: i ? 'hangar' : 'escort', formationIdx: i ? null : 0, state: 'follow', hp: T.maxHp, maxHp: T.maxHp, shield: 5, maxShield: T.maxShield, loadout: [], fuel: 1, maxFuel: 1 }); }
        Object.assign(s.playerFleet[1], { role: 'trade', fromId: 0, toId: 1, payout: 321, arriveMs: GAME._nowMs() + 9e4 });
        p = pages(s, 'full game');
        ck(p.ship.includes(esc(item.name)) && p.ship.includes('turn in at ' + st.name) && p.ship.includes('● ready'), 'the ship page has the rack, the job and the wing: ' + p.ship);
        ck(p.quests.split('wrCard').length === 14 && p.quests.includes(esc(GAME.questProgressText(s.quests[1]))) && !p.quests.includes('<TITLE>'), 'every job is listed, as text');
        ck(p.hold.includes('×200') && p.hold.includes('×7') && p.hold.includes('silver bars ×4') && p.hold.includes('×9'), 'the hold is all there: ' + p.hold);
        ck(p.fleet.includes('Owned ' + DRONES.ownedMax) && p.fleet.includes('+321cr') && p.fleet.split('wrCard').length === DRONES.ownedMax + 1, 'every drone is listed');
        const r = button(), press = () => this.tap(r.x + r.w / 2, r.y + r.h / 2); s.hp._sinceHit = 99;
        ck(!this.tap(r.x - 9, r.y + 9) && press() && open, 'one tap on the button opens it'); tick(); ck(open && !folded, 'it stays open in quiet flight');
        s.hp._sinceHit = 0; tick(); ck(open && folded, 'a hit folds it'); folded = false; tick(); ck(!folded, 'opened by hand it stays so in this fight'); s.hp._sinceHit = 99; tick(); s.hp._sinceHit = 0; tick(); s.hp._sinceHit = 99; tick(); ck(open && !folded, 'it opens again after a fight');
        press(); ck(!open, 'the second tap closes it'); press(); pick('map'); ck(!open && s.galaxyMapOpen, 'MAP opens the map'); ck(!press(), 'the map has no wrist button'); GAME.closeGalaxyMap();
        press(); s.docked = true; s.dockTab = 'store'; tick(); ck(!open, 'the station screens put it away');
      } catch (e) { fails.push('FAIL: exception ' + (e && e.stack || e)); }
      close(); tab = 'ship'; GAME.init(); return fails;
    },
  };
})();
if (typeof globalThis !== 'undefined') globalThis.WRIST = WRIST;   // headless runner (build.py --check)
