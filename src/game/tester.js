// tester.js: the tester view: pick a world, stand on it at once, one tap back to the list. Not in a store build (build.py --store leaves this file
// out), so nothing else in the game names it: it adds its own entry to the title, and reads its own address.
//   ?tester                        the list
//   ?qa_land=<world>[&farm=full]   lands there: a new game, or a full farm. With &tester a button on the world, and the launch, lead back to the list
// Every choice opens the page anew, so it always starts fresh. A page with such an address keeps its run and its settings in memory: the
// player's own are neither read nor written.
const TESTER = (() => {
  'use strict';
  const WORLDS = {
    mira:   ['Mira', 'Green farmland. Just water and wait'],
    vesper: ['Vesper', 'Jungle. Vines creep over the beds'],
    cinder: ['Cinder', 'Lava. Ash falls on the beds at night'],
    dusk:   ['Dusk', 'Long nights. Crops want lantern light'],
    sorn:   ['Sorn', 'Desert. The beds dry at noon'],
    selene: ['Selene', 'The moon. Crops grow under domes'],
  };
  const CSS = '#testerPage{width:min(340px,84vw);gap:8px}#testerPage .teRow{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #2a3a52;border-radius:12px;background:rgba(10,16,26,.85)}' +
    '#testerPage b{font-size:14px;letter-spacing:1.5px;color:#8fd0ff}#testerPage p{margin:3px 0 7px;font-size:12px;line-height:1.35;color:#9aa7b8}#testerPage .teRow div{display:flex;gap:8px}#testerPage .ghBtn{flex:1;min-height:44px;font-size:13px}' +
    '#titlePanel.tester{align-items:flex-start}#titlePanel.tester :is(#titleLogo,#titleSub,#titleLegal){display:none}#titlePanel.tester #titleBox{margin:auto;padding:12px 14px}';
  // The same page with another address; what else stands in it (v=) stays.
  const open = want => { const q = new URLSearchParams(location.search); for (const k of ['tester', 'qa_land', 'farm']) q.delete(k); for (const k in want) q.set(k, want[k]); location.search = q.toString(); };
  const button = (text, run, go) => { const b = document.createElement('button'); b.className = 'ghBtn' + (go ? ' go' : ''); b.textContent = text; b.addEventListener('click', run); return b; };

  function showList() {
    const page = document.createElement('div'), head = document.createElement('div'); page.id = 'testerPage'; page.className = 'titlePage'; head.className = 'titleHead'; head.textContent = 'TESTER: PICK A WORLD'; page.append(head);
    for (const [key, [name, about]] of Object.entries(WORLDS)) {
      const row = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'), two = document.createElement('div'); row.className = 'teRow'; row.dataset.world = key; b.textContent = name; p.textContent = about;
      two.append(button('New game', () => open({ tester: 1, qa_land: key })), button('Full farm', () => open({ tester: 1, qa_land: key, farm: 'full' }), true)); row.append(b, p, two); page.append(row);
    }
    page.append(button('\u25C2 BACK', () => open({}))); GAME._titlePage('tester'); document.getElementById('titlePanel').classList.add('tester'); document.getElementById('titleBox').append(page);
  }

  // ── a full farm ──
  // A farm of twelve days, the same on every world, made in three landings of a few hundredths of a second: the first shows what land is for sale, the second,
  // with that bought, where one can dig; the third is the one that counts, from that save like any other.
  const DAY = 12, FIELD = 3, GOODS = { wood: 60, stone: 60, ore: 30, crystal: 30, plank: 20, brick: 20, fertilizer: 6, berry: 12, jam: 4 };
  const seenAll = cells => 'f'.repeat(Math.ceil(cells / 4)), cellsOf = d => Math.ceil(d.w / 4) * Math.ceil(d.h / 4);
  function fullFarm(s, key) {
    const { crops } = OVERWORLD.WORLD_DEFS[key], { folk, quests } = OVERWORLD.CONTENT[key], land = () => { OVERWORLD.land(s, key); return OVERWORLD._world(); };
    Object.assign(s, { credits: 60000, tools: { hoe: 3, can: 3, axe: 3, pick: 3 }, seedBag: Object.fromEntries(crops.map(k => [k, 20])) });
    // The jobs of the town are done but for the lost core, so the freighter and the vault are still to be found.
    const sv = (s.overworld = {})[key] = { day: DAY, time: 8, can: 20, house: 3, town: { lamps: 4, stall: 6, road: 9 }, inv: { ...GOODS, ...Object.fromEntries(crops.map(k => [k, 15])) }, chest: { wood: 40, stone: 40 },
      flags: { welcomed: 1, seeded: true, rules: 1, map_50: 1, map_100: 1 }, friend: Object.fromEntries(folk.map(f => [f.id, 15])), quests: Object.fromEntries(Object.keys(quests).filter(q => q !== 'q_core_' + key).map(q => [q, 2])) };
    let w = land(); for (const p of w.plots) sv.plots[p.id] = p.kind === 'homestead' ? 2 : 1; sv.barn = herd(w);
    w = land(); plantHome(w); if (w.areas) ownLand(w); land();
  }
  // The animals of a barn; they have eaten, and one has something ready.
  const herd = w => OVERWORLD.ANIMALS[w.key].names.map((name, i) => ({ name, fed: DAY - 1, due: 0, ready: i ? 0 : 1, love: 5 }));
  // What stands in the middle of three by three beds: what the crops of the world need, else a sprinkler. n: the how manieth it is.
  const middle = (key, n) => key === 'selene' ? 'domes' : key === 'dusk' && n % 2 === 0 ? 'lanterns' : 'sprinklers', stages = [9, 1, 0], crop = (def, n) => ({ sp: def.crops[n % 3], prog: stages[(n + (n / 3 | 0)) % 3], wet: 1 });
  function plantHome(w) {
    const { sv, def, farmable, solid } = w, W = w.plan.size[0], [fx, fy] = w.farm; let n = 0;
    for (const [x0, y0, x1, y1] of [[fx, fy, fx + 7, fy + 5], ...w.plots.map(p => p.kind === 'homestead' ? [p.r[0], p.r[1] + 2, p.r[2], p.r[3]] : p.r)])
      for (let y = y0; y + FIELD - 1 <= y1; y += FIELD) for (let x = x0; x + FIELD - 1 <= x1; x += FIELD) {
        const beds = []; for (let i = 0; i < 9; i++) beds.push((y + (i / 3 | 0)) * W + x + i % 3); if (beds.some(i => !farmable[i] || solid[i])) continue;
        const at = middle(w.key, n); sv[at][beds[4]] = 1; sv.tilled.push(...beds); for (const i of beds) if (i !== beds[4] || at === 'domes') sv.crops[i] = crop(def, n); n++;
      }
    sv.seen = seenAll(w.seen.length);
  }
  // The land beside home, with two power stations and a site left for the third, a barn, a collector, a cottage and two fields; every made area and the first of the wilds on the map.
  function ownLand(w) {
    const { sv, def, areas: { L } } = w, all = Object.values(L.areas), { id } = all.find(d => d.sites), d = LandAreas.area(L, id, sv), plan = LandRig.plan(d, []), mid = [d.w >> 1, d.h >> 1];
    for (const q of [...all.filter(q => !q.cave), LandAreas.area(L, 'wild_0_0', sv)]) (sv.areas[q.id] = sv.areas[q.id] || {}).seen = seenAll(cellsOf(q));
    const rec = sv.areas[id], t = LandBuild.open(d, rec, sp => OVERWORLD.SEEDS[sp].days); LandBuild.claim(t, rec);
    const { nodes } = LandBuild.survey(t, plan, DAY); for (const q of nodes) if (Math.hypot(q.x0 - mid[0], q.y0 - mid[1]) < 11 || t.bare.sites.some(b => q.x0 >= b.x0 - 1 && q.x0 <= b.x1 && q.y0 >= b.y0 - 1 && q.y0 <= b.y1 + 1)) LandBuild.fell(t, q.o.find.node, q.x0, q.y0);
    for (const n of [1, 2]) LandBuild.put(t, plan, DAY, n, 0, 0, 0); const spots = []; for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) spots.push([x, y]); spots.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1]));
    for (const what of ['beds', 'beds', 'collector', 'barn', 'cottage', 'bench', 'lamp', 'flowers', 'seedling']) {
      const at = spots.find(([x, y]) => { const f = LandBuild.fits(t, plan, DAY, what, x, y, 0, d.ways.home); return !f.why && (what !== 'beds' || f.tiles.length === 9); }); if (!at) continue;
      LandBuild.put(t, plan, DAY, what, ...at, 0, what === 'barn' ? herd(w) : what === 'seedling' ? DAY : null); if (what === 'beds' && w.key !== 'selene') LandBuild.put(t, plan, DAY, 'sprinkler', ...at, 0);
    }
    t.tilled.forEach((i, n) => { if (!t.sprinklers[i]) t.crops[i] = crop(def, n / 9 | 0); }); LandBuild.keep(t);
  }

  // ── landing ──
  // For scripts: __LANDING_QA_READY once some frames have been drawn, or __LANDING_QA_ERROR.
  function landOn(key, full, back) {
    const s = GAME.state; s.titleOpen = false; GAME._hideTitle(); s.docked = false; s.playerFaction = 'krag'; s.playerPortraitId = PLAYER_PORTRAITS[0].id;
    if (full) fullFarm(s, key); else OVERWORLD.land(s, key);
    const w = OVERWORLD._world(); if (w && back) w.wayBack = () => open({ tester: 1 });
    let frames = 0; const paint = () => { if (frames++ < 24 || !ART.ready) { requestAnimationFrame(paint); return; } Object.assign(window, { __LANDING_QA_READY: true, __LANDING_QA_PLANET: key, __LANDING_QA_ONPLANET: !!s.onPlanet }); }; requestAnimationFrame(paint);
  }

  if (!HEADLESS) {
    const q = new URLSearchParams(location.search), key = (q.get('qa_land') || '').toLowerCase(), list = q.has('tester');
    if (key || list) { const box = new Map(); GAME._ownStore = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => { box.set(k, String(v)); }, removeItem: k => { box.delete(k); } }; }   // before main.js reads the settings
    setTimeout(() => {   // main.js has started the game and shows the title
      document.head.appendChild(document.createElement('style')).textContent = CSS; const entry = button('TESTER', () => open({ tester: 1 })); entry.id = 'titleTester'; document.getElementById('titleHome').append(entry);
      try { if (WORLDS[key]) landOn(key, q.get('farm') === 'full', list); else if (list) showList(); else if (key) console.warn('qa_land: unknown planet', key); }
      catch (e) { console.error('qa_land failed', e); window.__LANDING_QA_ERROR = String(e && e.message || e); }
    }, 0);
  }
  return { WORLDS, fullFarm };
})();
