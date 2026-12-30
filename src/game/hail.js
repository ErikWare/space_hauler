/*=== HARNESS:HAIL ===========================================================*/
// Hail / Attack toggle (button under mute). Hail = comms, no combat. Speech
// bubble uses the same card as on-mission wing chat; copy also hits the radio
// log. Mass-lane NPCs roll from type templates; a small named set can grant
// hail quests. Relics drop rarely from hail loot boxes (12 to open the gate).
const HAIL_RELICS = [
  { id: "broken_nav_core", name: "Broken Nav Core", art: "relic_broken_nav_core" },
  { id: "silent_comms_bead", name: "Silent Comms Bead", art: "relic_silent_comms_bead" },
  { id: "hull_saint_plate", name: "Hull-Saint Plate", art: "relic_hull_saint_plate" },
  { id: "ember_capacitor", name: "Ember Capacitor", art: "relic_ember_capacitor" },
  { id: "web_spinner_filament", name: "Web-Spinner Filament", art: "relic_web_spinner_filament" },
  { id: "null_flag", name: "Null-Flag", art: "relic_null_flag" },
  { id: "delegates_seal", name: "Delegate's Seal", art: "relic_delegates_seal" },
  { id: "miners_last_claim", name: "Miner's Last Claim Chip", art: "relic_miners_last_claim" },
  { id: "lane_ghost_transponder", name: "Lane Ghost Transponder", art: "relic_lane_ghost_transponder" },
  { id: "vampire_coil", name: "Vampire Coil", art: "relic_vampire_coil" },
  { id: "empyrean_fuse", name: "Empyrean Fuse", art: "relic_empyrean_fuse" },
  { id: "unlisted_twelfth", name: "Unlisted Twelfth", art: "relic_unlisted_twelfth" },
];
const HAIL_NAMED = [
  { id: "delegate_vesh", name: "Delegate Vesh", kind: "tug", elite: true },
  { id: "miner_cald", name: "Miner Cald", kind: "miner" },
  { id: "hauler_moth", name: "Hauler Moth", kind: "hauler" },
  { id: "patrol_kite", name: "Patrol Kite", kind: "trader" },
  { id: "lane_ghost", name: "Lane Ghost 7", kind: "trader" },
];
const HAIL_LINES = {
  miner: [
    "Rock's honest. People aren't.",
    "Claim's thin this week. Don't ask why.",
    "You haul, I dig. Keep the lane clear.",
    "Saw a dark hull with no flag. Didn't hail it.",
  ],
  hauler: [
    "Manifest's sealed. That's the whole story.",
    "Late, loaded, and not in the mood.",
    "Pirates like this stretch. I don't.",
    "Credits first. Then we talk weather.",
  ],
  trader: [
    "Prices move. I move faster.",
    "Not my cargo, not my problem.",
    "You buying or blocking the lane?",
    "Rumor is the outer dock's dry. Rumor's usually hungry.",
  ],
  tug: [
    "Escort's paid. You're not on the list.",
    "Delegate traffic. Eyes forward.",
    "This hull doesn't stop for curiosity.",
    "You hail nice. Keep it that way.",
  ],
  elite: [
    "Office hours are not a lane custom.",
    "I speak for people who don't hail back.",
    "You want work, you fly where I point.",
    "Don't shoot the courier. That's a whole other conversation.",
  ],
  drone: [
    "…beep. no voice. transponder only.",
    "Unmarked. Looping a dead nav ping.",
    "No reply — just a cold handshake.",
  ],
};

// Hail threads: each extra click goes deeper. Persona is rolled from hull id
// (elite tugs are always pompous). After a few probes a choice box opens;
// some beats pay, some hang up, some start a tiny radio game.
const HAIL_PERSONAS = {
  nice:    { col: "#7bd88f", think: [0.55, 0.95], hang: 8, tag: "friendly" },
  mean:    { col: "#ff7a6e", think: [0.85, 1.35], hang: 5, tag: "hostile" },
  nervous: { col: "#ffd27a", think: [0.35, 0.70], hang: 7, tag: "shaky" },
  pompous: { col: "#e8c36a", think: [1.25, 2.05], hang: 6, tag: "ambassador" },
  weird:   { col: "#b48aff", think: [0.90, 1.60], hang: 9, tag: "off-channel" },
  lonely:  { col: "#8fd0ff", think: [0.70, 1.20], hang: 10, tag: "lonely" },
  scammy:  { col: "#ff9a3c", think: [0.50, 1.00], hang: 6, tag: "sales" },
  mystic:  { col: "#57e6ff", think: [1.05, 1.80], hang: 8, tag: "seer" },
};
const HAIL_KIND_PERSONA = {
  miner:  ["lonely", "mean", "nervous", "mystic"],
  hauler: ["scammy", "mean", "nice", "lonely"],
  trader: ["weird", "scammy", "nice", "nervous"],
  tug:    ["pompous", "mean", "nice", "scammy"],
  elite:  ["pompous"],
  drone:  ["weird"],
};
const HAIL_FIRST = ["Bin","Pex","Jor","Nuli","Vesk","Drebb","Oat","Wix","Sarn","Puddle","Grit","Fenn","Yolo","Kepp","Rook","Moth"];
const HAIL_LAST  = ["Two-Bills","Damp Hold","Left-Engine","No-Manifest","of Bay 9","the Unbilled","Soft-Dock","After-Hours","Wrong Lane","Spare Fuse","Hold Four","the Invoice"];
const HAIL_TALK = {
  nice: {
    lines: [
      "Hey. You hail nicer than most guns.",
      "Still there? Good. Most people ping and run.",
      "Alright, I'll bite. What's on your mind, stranger?",
    ],
    hang: "Keep the lane kind. I'm out.",
  },
  mean: {
    lines: [
      "Don't.",
      "I said don't. You're why lanes have lawyers.",
      "Fine. One sentence. Make it count, junk-hauler.",
    ],
    hang: "Channel's closed. Fly into a rock.",
  },
  nervous: {
    lines: [
      "I-I'm on a clock. A real one. Not a crime clock.",
      "Why are you still hailing. Do you SEE something.",
      "Okay okay. Don't look at my hold. What do you want.",
    ],
    hang: "I was never here. You weren't either.",
  },
  pompous: {
    lines: [
      "You hail a diplomatic hull like it's a fruit stall.",
      "My time is allocated. You are… an overrun.",
      "Very well. Speak. I will pretend this is a briefing.",
    ],
    hang: "Escort one, paint them. Good day.",
  },
  weird: {
    lines: [
      "The static is coming from inside your radio.",
      "I dreamed you would hail. Then I billed the dream.",
      "Third ping. That's a ritual. Congratulations, accomplice.",
    ],
    hang: "The channel ate itself. Classic.",
  },
  lonely: {
    lines: [
      "Oh. A voice. I thought my radio died in the incident.",
      "You came back. I prepared weather facts. Don't leave.",
      "Stay on the line. I'll make it worth a minute. Maybe two.",
    ],
    hang: "…okay. I'll just talk to the cargo again.",
  },
  scammy: {
    lines: [
      "Friend! You look like someone who likes deals. And hulls.",
      "Still shopping. I respect the commitment to being fleeced.",
      "Last chance: once-in-a-lane opportunity. Mostly legal.",
    ],
    hang: "Your loss. I was going to throw in a fuse.",
  },
  mystic: {
    lines: [
      "The lane already knew your name. I just answer.",
      "Second hail. The relic-clock ticks when you do that.",
      "Ask. The black is listening, and it has a sense of humor.",
    ],
    hang: "The omen shrugs. Channel folds.",
  },
};
const HAIL_RUMORS = [
  "Station coffee is melted jump fuel. That's why warp tastes like regret.",
  "There's a tug that tows its own overdue notices. Very committed.",
  "If a miner hums, they found gold — or they're about to vent you. Same pitch.",
  "Delegate tips come printed on both sides of the IOU. That's the joke.",
  "Unmarked drones aren't lost. They're practicing being furniture.",
  "The outer dock isn't dry. It's just billing in a dead language.",
];
const HAIL_RIDDLES = [
  { q: "What's a pirate's favorite docking procedure?",
    a: ["Knock twice", "Invoice first", "Kick the airlock"], ok: 1,
    win: "Correct. That's why the berth smells like lawyers.",
    lose: "Wrong. You'd have been billed already." },
  { q: "I have a hold, no cargo, and I still charge you. What am I?",
    a: ["A tug", "A dock fee", "Your conscience"], ok: 1,
    win: "Dock fees don't even blink. Respect.",
    lose: "No. Conscience would have been cheaper." },
  { q: "How many captains does it take to change a fuse?",
    a: ["One, quietly", "Four, plus an invoice", "None — that's crew work"], ok: 2,
    win: "You get it. Captains only point at fuses.",
    lose: "Spoken like management." },
  { q: "What do you call a missile that missed?",
    a: ["A tourist", "An invoice", "A rumor"], ok: 0,
    win: "Tourists also miss, but they leave reviews.",
    lose: "Close. The tourist is the one who paid for the miss." },
];
const HAIL_NAMED_TALK = {
  delegate_vesh: {
    persona: "pompous",
    lines: [
      "You hail the delegate's tug like it's a fruit stall.",
      "My escorts are not a conversation piece. They are a warning.",
      "I speak for people who have never heard of you. That's the design.",
    ],
    choices: [
      { id: "flatter", label: "A pleasure, Delegate.", beat: "grovel" },
      { id: "work", label: "Any work for a nobody?", beat: "quest" },
      { id: "sass", label: "Cute escorts.", beat: "insult" },
    ],
  },
  miner_cald: {
    persona: "lonely",
    lines: [
      "Cald. Rock. That's the bio.",
      "You still there? Most haulers pretend I'm scenery.",
      "Claim's thin. I talk to the drill. It doesn't hail back.",
    ],
    choices: [
      { id: "probe", label: "What's thinning the claim?", beat: "rumor" },
      { id: "game", label: "Riddle you for a drink.", beat: "riddle" },
      { id: "flatter", label: "Drill's lucky.", beat: "fuel" },
    ],
  },
  hauler_moth: {
    persona: "nice",
    lines: [
      "Moth. Like the bug that eats manifests. That's the brand.",
      "Late, loaded, and somehow still answering strangers.",
      "You want weather or work? I have too much of one.",
    ],
    choices: [
      { id: "work", label: "Work. Always work.", beat: "quest" },
      { id: "probe", label: "Weather, then.", beat: "rumor" },
      { id: "pay", label: "Spot you 25cr.", beat: "tip" },
    ],
  },
  patrol_kite: {
    persona: "mean",
    lines: [
      "Patrol Kite. You hail like a person with a warrant.",
      "This is a lane, not a lounge. Make a point.",
      "Fine. I'm listening. Don't make it a confession.",
    ],
    choices: [
      { id: "flatter", label: "Just being neighborly.", beat: "payoff" },
      { id: "sass", label: "Warrant's in the mail.", beat: "insult" },
      { id: "game", label: "Quiz me, officer.", beat: "riddle" },
    ],
  },
  lane_ghost: {
    persona: "weird",
    lines: [
      "Seven. That's the hull. The rest of me is a rumor with a transponder.",
      "You clicked twice. That's how hauntings start, statistically.",
      "Third hail. We are now in a relationship. Don't tell traffic.",
    ],
    choices: [
      { id: "probe", label: "Are you… dead?", beat: "rumor" },
      { id: "game", label: "Prove you're real.", beat: "riddle" },
      { id: "work", label: "Got a box for me?", beat: "quest" },
    ],
  },
};

Object.assign(GAME, {
  initHail(s) {
    s = s || this.state;
    s.hailMode = !!s.hailMode;
    s._hailChat = s._hailChat || null;
    s._hailCd = s._hailCd || {};
    s._hailThreads = s._hailThreads || {};
    s._hailThink = s._hailThink || null;
    s._hailTalk = s._hailTalk || null;
    s._hailTalkHit = null;
    s.relics = Array.isArray(s.relics) ? s.relics : [];
    s.relicGate = !!s.relicGate;
    s.hailShips = Array.isArray(s.hailShips) ? s.hailShips : [];
    s._hailQuestSeq = s._hailQuestSeq || 1;
    this._ensureHailShips(s);
  },
  _ensureHailShips(s) {
    s = s || this.state;
    if (!s.hailShips) s.hailShips = [];
    if (s.hailShips.length >= HAIL_NAMED.length) return;
    const have = new Set(s.hailShips.map(h => h.namedId));
    const routes = this._npcRouteCatalog ? this._npcRouteCatalog() : [];
    for (let i = 0; i < HAIL_NAMED.length; i++) {
      const spec = HAIL_NAMED[i];
      if (have.has(spec.id)) continue;
      const rt = routes[i % Math.max(1, routes.length)] || null;
      const from = rt && rt.from, to = rt && rt.to;
      s.hailShips.push({
        id: "hail_" + spec.id,
        namedId: spec.id, name: spec.name, kind: spec.kind, elite: !!spec.elite,
        fromX: from ? from.x : 0, fromY: from ? from.y : 0,
        toX: to ? to.x : 800, toY: to ? to.y : 0,
        progress: 0.15 + i * 0.12, speed: 48, size: spec.elite ? 48 : 32,
        art: (typeof NPC_KINDS !== "undefined" && NPC_KINDS[spec.kind] && NPC_KINDS[spec.kind].art) || "npc_trader",
        hp: spec.elite ? 280 : 90, maxHp: spec.elite ? 280 : 90,
        shield: spec.elite ? 160 : 40, maxShield: spec.elite ? 160 : 40,
        dead: false, hostile: false, hailFirst: spec.elite,
        credits: spec.elite ? 220 : 80, cargo: ["copper"],
      });
    }
  },
  toggleHail() {
    const s = this.state;
    s.hailMode = !s.hailMode;
    toast(s.hailMode ? "HAIL — comms, no guns" : "ATTACK — tap to lock/fire",
      s.hailMode ? "#57e6ff" : "#ff9a3c", 1.8);
    sfx("grab");
    return s.hailMode;
  },
  _hailKindOf(t) {
    if (!t) return "trader";
    if (t.namedId || t.name && HAIL_NAMED.some(n => n.name === t.name)) {
      const spec = HAIL_NAMED.find(n => n.id === t.namedId || n.name === t.name);
      if (spec && spec.elite) return "elite";
    }
    if (t.elite) return "elite";
    if (t.kind === "miner") return "miner";
    if (t.kind === "hauler") return "hauler";
    if (t.kind === "tug") return "tug";
    if (t.kind === "drone" || t.unmarked) return "drone";
    return "trader";
  },
  _hailPickLine(t) {
    const kind = this._hailKindOf(t);
    const pool = HAIL_LINES[kind] || HAIL_LINES.trader;
    const key = String(t.id != null ? t.id : t.namedId || t.name);
    const s = this.state;
    s._hailSeen = s._hailSeen || {};
    const seen = s._hailSeen[key] || 0;
    s._hailSeen[key] = seen + 1;
    let idx = (seen + ((t.id || 1) * 7)) % pool.length;
    if (seen > 0 && pool.length > 1 && idx === (seen - 1) % pool.length)
      idx = (idx + 1) % pool.length;
    return pool[idx];
  },
  _hailKey(t) {
    if (!t) return "x";
    if (t.namedId) return "named:" + t.namedId;
    return "id:" + String(t.id != null ? t.id : t.name || "x");
  },
  _hailHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  },
  _hailName(t) {
    if (!t) return "UNKNOWN";
    if (t.name) return t.name;
    const th = this._hailThread(t);
    return (th && th.callsign) || (t.kind || "UNKNOWN").toUpperCase();
  },
  _hailPersonaOf(t) {
    if (!t) return "nice";
    if (t.namedId && HAIL_NAMED_TALK[t.namedId] && HAIL_NAMED_TALK[t.namedId].persona)
      return HAIL_NAMED_TALK[t.namedId].persona;
    if (t.elite || this._hailKindOf(t) === "elite") return "pompous";
    if (t.kind === "drone" || t.unmarked) return "weird";
    const pool = HAIL_KIND_PERSONA[t.kind] || HAIL_KIND_PERSONA.trader;
    const h = this._hailHash(this._hailKey(t));
    return pool[h % pool.length];
  },
  _hailThread(t) {
    const s = this.state;
    s._hailThreads = s._hailThreads || {};
    const key = this._hailKey(t);
    let th = s._hailThreads[key];
    if (th) return th;
    const persona = this._hailPersonaOf(t);
    const h = this._hailHash(key);
    th = {
      key, persona, kind: t.kind || "trader", elite: !!t.elite || this._hailKindOf(t) === "elite",
      namedId: t.namedId || null, shipId: t.id,
      callsign: t.name || (HAIL_FIRST[h % HAIL_FIRST.length] + " " + HAIL_LAST[(h >>> 8) % HAIL_LAST.length]),
      depth: 0, closed: false, paid: 0, games: 0, mood: 0,
    };
    s._hailThreads[key] = th;
    return th;
  },
  _hailFindShip(key) {
    const s = this.state;
    if (!key) return null;
    for (const t of (s.hailShips || [])) if (!t.dead && this._hailKey(t) === key) return t;
    for (const t of (s.npcTraders || [])) if (!t.dead && this._hailKey(t) === key) return t;
    return null;
  },
  _hailThinkDur(th) {
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    const [a, b] = spec.think;
    const h = this._hailHash(th.key + ":" + th.depth);
    return a + (b - a) * ((h % 1000) / 1000);
  },
  hailBubble(name, text, col) {
    const s = this.state;
    if (!s || !text) return;
    const c = col || "#8fd0ff";
    s._hailChat = { name: String(name || "UNKNOWN"), text: String(text), col: c, age: 0, life: 8 };
    if (this.radioPush) this.radioPush("local", String(name || "HAIL") + " — " + text, c, true);
  },
  updateHail(dt) {
    const s = this.state;
    if (!s) return;
    if (s.docked || s.onPlanet) {
      s._hailThink = null;
      if (s._hailTalk) s._hailTalk = null;
    }
    if (s._hailThink) {
      const live = this._hailFindShip(s._hailThink.key);
      if (!live) s._hailThink = null;
      else {
        s._hailThink.t = (s._hailThink.t || 0) + dt;
        if (s._hailThink.t >= (s._hailThink.dur || 0.8)) this._hailFinishThink();
      }
    }
    if (s._hailTalk) {
      const live = this._hailFindShip(s._hailTalk.key);
      if (!live) s._hailTalk = null;
      else s._hailTalk.ship = live;
    }
    if (s._hailChat) {
      s._hailChat.age = (s._hailChat.age || 0) + dt;
      if (s._hailChat.age > (s._hailChat.life || 8)) s._hailChat = null;
    }
    if (s._relicPickup) {
      s._relicPickup.age = (s._relicPickup.age || 0) + dt;
      if (s._relicPickup.age > (s._relicPickup.life || 5)) s._relicPickup = null;
    }
    if (s._hailCd) {
      for (const k of Object.keys(s._hailCd)) {
        s._hailCd[k] -= dt;
        if (s._hailCd[k] <= 0) delete s._hailCd[k];
      }
    }
    this._tickHailShips(dt);
    this._tickHailQuests(dt);
  },
  _tickHailShips(dt) {
    const s = this.state;
    if (!s || !s.hailShips) return;
    for (const t of s.hailShips) {
      if (t.dead) continue;
      t.progress = (t.progress || 0) + (t.speed || 48) * dt / Math.max(400, this.dist(t.fromX, t.fromY, t.toX, t.toY));
      if (t.progress >= 1) {
        t.progress = 0;
        const fx = t.fromX, fy = t.fromY;
        t.fromX = t.toX; t.fromY = t.toY; t.toX = fx; t.toY = fy;
      }
      t.x = t.fromX + (t.toX - t.fromX) * t.progress;
      t.y = t.fromY + (t.toY - t.fromY) * t.progress;
    }
  },
  hailTarget(t) {
    const s = this.state;
    if (!t || t.dead) return false;
    const key = this._hailKey(t);
    const name = this._hailName(t);
    const th = this._hailThread(t);
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;

    // Active hail-quest beats still take the channel (don't bury the job).
    const q = this._hailQuestForShip(t);
    if (q) return this._hailAdvanceQuest(q, t);

    if (s._hailThink && s._hailThink.key === key) {
      this.hailBubble(name, this._hailWaitLine(th), spec.col);
      return false;
    }
    if (s._hailTalk && s._hailTalk.key === key && ((s._hailTalk.choices && s._hailTalk.choices.length) || s._hailTalk.game)) {
      this.hailBubble(name, "I'm waiting on you, kid.", spec.col);
      return false;
    }
    if (th.closed) {
      this.hailBubble(name, (HAIL_TALK[th.persona] && HAIL_TALK[th.persona].hang) || "Channel's closed.", "#7f8ea6");
      return false;
    }
    s._hailCd = s._hailCd || {};
    if ((s._hailCd[key] || 0) > 0) {
      this.hailBubble(name, "…static. Give them a second.", "#7f8ea6");
      return false;
    }
    s._hailCd[key] = 0.45;
    if (s._hailThink && s._hailThink.key !== key) s._hailThink = null;
    const dur = (typeof HEADLESS !== "undefined" && HEADLESS) ? 0 : this._hailThinkDur(th);
    s._hailThink = { key, t: 0, dur, name, col: spec.col, persona: th.persona };
    this.hailBubble(name, this._hailWaitLine(th), spec.col);
    if (s._hailChat) s._hailChat.life = Math.max(s._hailChat.life || 8, dur + 3);
    if (this.radioPush) this.radioPush("local", "Hailing " + name + " — waiting…", spec.col, true);
    sfx("grab");
    if (dur <= 0) this._hailFinishThink();
    return true;
  },
  _hailWaitLine(th) {
    const n = 1 + (((this.state.t * 3) | 0) % 3);
    const dots = ".".repeat(n);
    if (th.persona === "pompous") return "Hold" + dots + " the office is considering you.";
    if (th.persona === "nervous") return "Wait wait" + dots;
    if (th.persona === "mean") return "Don't rush me" + dots;
    return "Considering" + dots;
  },
  _hailFinishThink() {
    const s = this.state, think = s._hailThink;
    s._hailThink = null;
    if (!think) return;
    const t = this._hailFindShip(think.key);
    if (!t || t.dead) return;
    const th = this._hailThread(t);
    if (th.closed) return;
    const q = this._hailQuestForShip(t);
    this._hailAdvanceTalk(th, t);
  },
  _hailAdvanceTalk(th, t) {
    const s = this.state;
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    const named = t.namedId && HAIL_NAMED_TALK[t.namedId];
    const pack = HAIL_TALK[th.persona] || HAIL_TALK.nice;
    const drone = t.kind === "drone" || t.unmarked;

    if (drone && th.depth >= 3) {
      th.closed = true;
      this._hailOpenTalk(th, t, "Handshake refused. Looping dead nav ping.", [], spec.col);
      return;
    }

    if (th.depth >= 3) {
      const hangAt = spec.hang || 6;
      if (th.depth >= hangAt) {
        th.closed = true;
        this._hailOpenTalk(th, t, pack.hang, [], spec.col);
        return;
      }
      const extra = this._hailPickLine(t);
      th.depth++;
      this._hailOpenTalk(th, t, extra, this._hailKeepChoices(th, t), spec.col);
      return;
    }

    const lines = (named && named.lines) || pack.lines;
    const line = lines[Math.min(th.depth, lines.length - 1)];
    th.depth++;
    const choices = th.depth >= 3 ? this._hailBuildChoices(th, t) : [];
    this._hailOpenTalk(th, t, line, choices, spec.col);
  },
  _hailOpenTalk(th, t, line, choices, col) {
    const s = this.state;
    const name = this._hailName(t);
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    s._hailTalk = {
      key: th.key, shipId: t.id, name, persona: th.persona, tag: spec.tag,
      elite: !!th.elite, line: String(line || ""), choices: choices || [],
      game: null, col: col || spec.col, closed: !!th.closed, ship: t,
    };
    this.hailBubble(name, line, col || spec.col);
    if (s._hailChat) s._hailChat.life = choices && choices.length ? 14 : 8;
  },
  _hailBuildChoices(th, t) {
    const named = t.namedId && HAIL_NAMED_TALK[t.namedId];
    const out = [];
    if (named && named.choices) {
      for (const c of named.choices) out.push({ id: c.id, label: c.label, beat: c.beat });
    } else {
      const by = {
        nice:    [{ id: "game", label: "Riddle you for luck.", beat: "riddle" },
                  { id: "probe", label: "What's the gossip?", beat: "rumor" },
                  { id: "flatter", label: "You run a clean lane.", beat: "payoff" }],
        mean:    [{ id: "sass", label: "Say that again.", beat: "insult" },
                  { id: "flatter", label: "Easy — just talking.", beat: "payoff" },
                  { id: "leave", label: "Fine, I'll leave.", beat: "goaway" }],
        nervous: [{ id: "flatter", label: "You're safe.", beat: "rumor" },
                  { id: "probe", label: "Spill it.", beat: "goaway" },
                  { id: "pay", label: "Need an escort?", beat: "payoff" }],
        pompous: [{ id: "flatter", label: "A pleasure, your eminence.", beat: "grovel" },
                  { id: "sass", label: "Cute hat.", beat: "insult" },
                  { id: "game", label: "Prove I'm sentient.", beat: "riddle" }],
        weird:   [{ id: "probe", label: "Are you real?", beat: "rumor" },
                  { id: "game", label: "What?", beat: "riddle" },
                  { id: "pay", label: "Need credits?", beat: "payoff" }],
        lonely:  [{ id: "flatter", label: "I've got time.", beat: "fuel" },
                  { id: "game", label: "Wanna play?", beat: "riddle" },
                  { id: "leave", label: "I should go.", beat: "goaway" }],
        scammy:  [{ id: "probe", label: "What's the angle?", beat: "bluff" },
                  { id: "pay", label: "I'll bite — 25cr.", beat: "tip" },
                  { id: "leave", label: "Not interested.", beat: "insult" }],
        mystic:  [{ id: "game", label: "Read my hull.", beat: "riddle" },
                  { id: "probe", label: "What's out there?", beat: "rumor" },
                  { id: "sass", label: "I'm not a believer.", beat: "insult" }],
      };
      const list = by[th.persona] || by.nice;
      for (const c of list) out.push({ id: c.id, label: c.label, beat: c.beat });
    }
    out.push({ id: "close", label: "Close channel.", beat: "close" });
    return out;
  },
  _hailKeepChoices(th, t) {
    const talk = this.state._hailTalk;
    if (talk && talk.choices && talk.choices.length) return talk.choices;
    return this._hailBuildChoices(th, t);
  },
  _hailPay(n, why) {
    const s = this.state;
    const amt = n | 0;
    if (!amt) return;
    s.credits = Math.max(0, (s.credits || 0) + amt);
    if (amt > 0) { toast((why || "+") + amt + "cr", "#7bd88f"); sfx("buy"); }
    else { toast((why || "") + amt + "cr", "#ff9a3c"); sfx("warn"); }
  },
  _hailFuel(n) {
    const s = this.state;
    const before = s.fuel || 0;
    s.fuel = Math.min(s.fuelMax || before, before + n);
    toast("+" + Math.round(s.fuel - before) + " fuel", "#57e6ff");
    sfx("grab");
  },
  hitHailTalk(sx, sy) {
    const s = this.state, layout = s && s._hailTalkHit;
    if (!layout || !s._hailTalk) return false;
    const inside = sx >= layout.x && sx <= layout.x + layout.w && sy >= layout.y && sy <= layout.y + layout.h;
    if (!inside) return false;
    if (layout.btns) for (const b of layout.btns) {
      if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
        this._hailPickChoice(b.id);
        return true;
      }
    }
    return true; // swallow taps on the card so they don't lock/pirate
  },
  _hailPickChoice(id) {
    const s = this.state, talk = s._hailTalk;
    if (!talk || talk.closed) return false;
    const t = this._hailFindShip(talk.key);
    if (!t) { s._hailTalk = null; return false; }
    const th = this._hailThread(t);
    if (talk.game) return this._hailResolveGame(th, t, id);
    const ch = (talk.choices || []).find(c => c.id === id);
    if (!ch) return false;
    sfx("grab");
    this._hailApplyBeat(th, t, ch.beat);
    return true;
  },
  _hailApplyBeat(th, t, beat) {
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    const name = this._hailName(t);
    if (beat === "close") {
      th.closed = true;
      this._hailOpenTalk(th, t, "Fair. Channel's yours to keep quiet.", [], spec.col);
      return;
    }
    if (beat === "insult") {
      th.closed = true;
      const line = th.persona === "pompous"
        ? "Escort one, paint them. This briefing is over."
        : (th.persona === "mean" ? "That's the last ping you get." : "Rude. Static loves rude.");
      this._hailOpenTalk(th, t, line, [], spec.col);
      return;
    }
    if (beat === "grovel") {
      const n = th.elite ? 80 : 45;
      th.paid += n; this._hailPay(n, "tip ");
      th.closed = true;
      this._hailOpenTalk(th, t, "A tip. Don't spend it on a better hull. You can't afford one.", [], spec.col);
      return;
    }
    if (beat === "payoff") {
      const n = th.persona === "mean" ? 12 : (th.elite ? 55 : 28);
      th.paid += n; this._hailPay(n);
      th.closed = true;
      this._hailOpenTalk(th, t, th.persona === "mean"
        ? "Go-away money. Use it. Go away."
        : "For the hail. Don't make it a habit.", [], spec.col);
      return;
    }
    if (beat === "goaway") {
      const n = 18;
      th.paid += n; this._hailPay(n, "go-away ");
      th.closed = true;
      this._hailOpenTalk(th, t, "Take it. Then stop existing on my radio.", [], spec.col);
      return;
    }
    if (beat === "fuel") {
      this._hailFuel(28);
      th.closed = true;
      this._hailOpenTalk(th, t, "Siphon's open. Don't tell the meter. It cries.", [], spec.col);
      return;
    }
    if (beat === "tip") {
      if ((this.state.credits || 0) < 25) {
        this._hailOpenTalk(th, t, "You don't even have 25. That's a lifestyle.", this._hailBuildChoices(th, t), spec.col);
        return;
      }
      this._hailPay(-25, "tipped ");
      th.mood += 1;
      const rumor = HAIL_RUMORS[this._hailHash(th.key + "tip") % HAIL_RUMORS.length];
      th.closed = true;
      this._hailOpenTalk(th, t, "For 25? Fine. " + rumor, [], spec.col);
      return;
    }
    if (beat === "rumor") {
      const rumor = HAIL_RUMORS[this._hailHash(th.key + "rumor" + th.depth) % HAIL_RUMORS.length];
      th.closed = true;
      this._hailOpenTalk(th, t, rumor, [], spec.col);
      return;
    }
    if (beat === "quest") {
      if (!this._hasHailQuest()) {
        const q = this.grantHailQuest(t);
        th.offeredQuest = true;
        if (q) {
          this._hailOpenTalk(th, t, "Box is on " + (q.hailName || "a friend") + ". Hail them. Don't start shooting.", [], spec.col);
          return;
        }
      }
      this._hailOpenTalk(th, t, "Job board's full. Try not shooting people.", [], spec.col);
      th.closed = true;
      return;
    }
    if (beat === "riddle") return this._hailStartRiddle(th, t);
    if (beat === "bluff") return this._hailStartBluff(th, t);
    this._hailOpenTalk(th, t, "…anyway.", [], spec.col);
    th.closed = true;
  },
  _hailStartRiddle(th, t) {
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    const r = HAIL_RIDDLES[this._hailHash(th.key + "r" + th.games) % HAIL_RIDDLES.length];
    th.games++;
    const choices = r.a.map((label, i) => ({ id: "r" + i, label, beat: "riddle" }));
    const talk = this._hailOpenTalk(th, t, r.q, choices, spec.col);
    this.state._hailTalk.game = { type: "riddle", ok: r.ok, win: r.win, lose: r.lose };
    return talk;
  },
  _hailStartBluff(th, t) {
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    const gold = (this._hailHash(th.key + "bluff") & 1) === 1;
    th.games++;
    const choices = [
      { id: "gold", label: "It's gold.", beat: "bluff" },
      { id: "copper", label: "It's copper.", beat: "bluff" },
    ];
    this._hailOpenTalk(th, t, "My hold is either copper or gold. Call it. No peeking.", choices, spec.col);
    this.state._hailTalk.game = { type: "bluff", gold };
  },
  _hailResolveGame(th, t, id) {
    const s = this.state, game = s._hailTalk && s._hailTalk.game;
    if (!game) return false;
    const spec = HAIL_PERSONAS[th.persona] || HAIL_PERSONAS.nice;
    if (game.type === "riddle") {
      const pick = parseInt(String(id).replace("r", ""), 10);
      const win = pick === game.ok;
      if (win) { this._hailPay(th.elite ? 40 : 22); th.mood += 1; }
      th.closed = true;
      this._hailOpenTalk(th, t, win ? game.win : game.lose, [], spec.col);
      return true;
    }
    if (game.type === "bluff") {
      const callGold = id === "gold";
      const win = callGold === !!game.gold;
      if (win) this._hailPay(35);
      else if ((s.credits || 0) >= 10) this._hailPay(-10, "wrong call ");
      th.closed = true;
      this._hailOpenTalk(th, t, win
        ? "Damn. Take the difference. Don't tell traffic."
        : "Ha. That's copper-colored ambition.", [], spec.col);
      return true;
    }
    return false;
  },
  _hasHailQuest() {
    const s = this.state;
    return (s.quests || []).some(q => q.kind === "hail" && (q.status === "held" || q.status === "ready"));
  },
  _hailQuestForShip(t) {
    const s = this.state;
    if (!t) return null;
    return (s.quests || []).find(q => q.kind === "hail" && q.hailShipId
      && (q.hailShipId === t.id || q.hailNamedId === t.namedId)
      && q.status !== "ready");
  },
  grantHailQuest(fromShip) {
    const s = this.state;
    if (!s) return null;
    this._ensureHailShips(s);
    const mark = s.hailShips.find(h => !fromShip || h.namedId !== fromShip.namedId) || s.hailShips[0];
    if (!mark) return null;
    const id = "hailq_" + (s._hailQuestSeq++);
    const q = {
      id, kind: "hail", action: "hail_retrieve", status: "held",
      stationId: s.dockStationId != null ? s.dockStationId : (ForgeWorld.getStations()[0] && ForgeWorld.getStations()[0].id),
      title: "LANE BOX",
      description: "Hail " + mark.name + " on the lane, then recover the box they dump. Don't shoot first.",
      reward: 420,
      hailShipId: mark.id, hailNamedId: mark.namedId, hailName: mark.name,
      hailPhase: "hail_mark",   // hail_mark → retrieve → ready
      hailFirst: true, shotClosed: false,
      collected: false, cacheX: null, cacheY: null,
      provider: "open",
    };
    s.quests = s.quests || [];
    s.quests.push(q);
    if (s.activeQuestId == null && this.setActiveQuest) this.setActiveQuest(q.id);
    this.hailBubble(fromShip && fromShip.name || "LANE",
      "Box is on " + mark.name + ". Hail them. Don't start shooting.");
    toast("QUEST: hail " + mark.name + ", then grab the box", "#57d1c9");
    sfx("buy");
    return q;
  },
  _hailAdvanceQuest(q, t) {
    if (!q || q.shotClosed) {
      this.hailBubble(t.name || "UNKNOWN", "Channel's closed. You already chose guns.");
      return false;
    }
    if (q.hailPhase === "hail_mark") {
      q.hailPhase = "retrieve";
      q.cacheX = t.x + 80; q.cacheY = t.y + 40;
      this.hailBubble(t.name || q.hailName, "Box is off my hip. Pick it up. Then we're done talking.");
      toast("loot box marked — recover it", "#ffd27a");
      return true;
    }
    if (q.hailPhase === "retrieve" && !q.collected) {
      this.hailBubble(t.name || q.hailName, "The box is still in the black. Grab it.");
      return true;
    }
    this.hailBubble(t.name || q.hailName, "You have it. Dock and file it.");
    return true;
  },
  _tickHailQuests(dt) {
    const s = this.state;
    if (!s || !s.quests) return;
    for (const q of s.quests) {
      if (q.kind !== "hail") continue;
      if (q.shotClosed) continue;
      if (q.hailPhase === "retrieve" && !q.collected && q.cacheX != null) {
        if (this.dist(s.x, s.y, q.cacheX, q.cacheY) < 180) {
          q.collected = true;
          q.hailPhase = "done";
          q.status = "ready";
          toast("+ lane box recovered", "#ffd27a"); sfx("grab");
          this._maybeDropRelic(q);
        }
      }
    }
  },
  hailQuestShot(t) {
    const s = this.state;
    if (!t) return;
    for (const q of (s.quests || [])) {
      if (q.kind !== "hail") continue;
      if (q.hailShipId !== t.id && q.hailNamedId !== t.namedId) continue;
      if (q.hailFirst && q.hailPhase === "hail_mark") {
        q.shotClosed = true;
        q.status = "held";
        this.hailBubble(t.name || "UNKNOWN", "You shot the contact. Tree's closed.");
        toast("hail job closed — you shot first", "#ff5060");
      }
    }
  },
  _maybeDropRelic() {
    const s = this.state;
    s.relics = s.relics || [];
    if (s.relics.length >= HAIL_RELICS.length) { s.relicGate = true; return; }
    if (rnd() > 0.18) return;
    const left = HAIL_RELICS.filter(r => s.relics.indexOf(r.id) < 0);
    if (!left.length) { s.relicGate = true; return; }
    const drop = left[(rnd() * left.length) | 0];
    s.relics.push(drop.id);
    s._relicPickup = { id: drop.id, name: drop.name, art: drop.art, age: 0, life: 5.5 };
    toast("★ relic: " + drop.name + " (" + s.relics.length + "/12)", "#ffd24a");
    if (s.relics.length >= HAIL_RELICS.length) {
      s.relicGate = true;
      toast("RELIC GATE — all twelve. Endgame unlocked.", "#ffd24a", 4);
    }
  },
  relicArtPath(id) {
    const spec = HAIL_RELICS.find(r => r.id === id);
    return spec ? ("sprites/relics/" + spec.art + ".png") : null;
  },
  drawRelicPickupHUD(g) {
    if (HEADLESS) return;
    const s = this.state, pk = s && s._relicPickup;
    if (!pk || s.docked || s.onPlanet) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const w = Math.min(220, CONFIG.W - 24), h = 88 * k;
    const x = (CONFIG.W - w) / 2, y = CONFIG.H * 0.22;
    const fade = Math.max(0.45, 1 - (pk.age || 0) / (pk.life || 5.5));
    g.globalAlpha = fade;
    g.fillStyle = "rgba(8,12,20,0.92)";
    g.strokeStyle = "#ffd24a"; g.lineWidth = 1.6;
    g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
    const spec = HAIL_RELICS.find(r => r.id === pk.id);
    const img = (typeof ART !== "undefined" && spec && ART.get) ? ART.get(spec.art) : null;
    const ix = x + 10, iy = y + 8, isz = h - 16;
    if (img) g.drawImage(img, ix, iy, isz, isz);
    else {
      g.fillStyle = "#2a3a52";
      g.beginPath(); g.arc(ix + isz / 2, iy + isz / 2, isz / 3, 0, TAU); g.fill();
    }
    g.fillStyle = "#ffd24a";
    g.font = `bold ${Math.max(10, 11 * k) | 0}px monospace`;
    g.textAlign = "left"; g.textBaseline = "top";
    g.fillText("RELIC", ix + isz + 8, y + 14);
    g.fillStyle = "#e8edf4";
    g.font = `${Math.max(9, 10 * k) | 0}px monospace`;
    g.fillText(pk.name, ix + isz + 8, y + 32);
    g.fillStyle = "#7f8ea6";
    g.fillText((s.relics || []).length + " / 12", ix + isz + 8, y + 50);
    g.globalAlpha = 1;
    g.textBaseline = "alphabetic";
  },
  drawHailTalkWorld(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (!s || s.docked || s.onPlanet) return;
    const z = s.cam.zoom;
    const think = s._hailThink;
    const ringShip = think ? this._hailFindShip(think.key) : (s._hailTalk && this._hailFindShip(s._hailTalk.key));
    if (ringShip && !ringShip.dead) {
      const pt = this.SF(ringShip.x, ringShip.y);
      const pulse = think ? (0.55 + 0.45 * Math.sin((think.t || 0) * 8)) : 0.85;
      const r = Math.max(14, (ringShip.size || 28) * 0.55 * z) * (0.9 + pulse * 0.25);
      g.save();
      g.strokeStyle = (think && think.col) || (s._hailTalk && s._hailTalk.col) || "#57e6ff";
      g.globalAlpha = 0.35 + pulse * 0.5;
      g.lineWidth = 1.6;
      g.setLineDash([4, 4]);
      g.beginPath(); g.arc(pt.x, pt.y, r, 0, TAU); g.stroke();
      g.setLineDash([]);
      if (think) {
        const ang = (think.t || 0) * 4;
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(pt.x, pt.y, r + 3, ang, ang + 0.7);
        g.stroke();
        g.fillStyle = g.strokeStyle;
        g.font = `bold ${Math.max(8, Math.round(10 * z))}px monospace`;
        g.textAlign = "center";
        const n = 1 + (((think.t * 3) | 0) % 3);
        g.fillText("…".slice(0, n) || "…", pt.x, pt.y - r - 8);
        g.textAlign = "left";
      }
      g.restore();
    }
    if (!s.hailMode) return;
    const near = [];
    for (const t of (s.npcTraders || [])) {
      if (t.dead || t.kind === "escort") continue;
      const dd = this.dist(s.x, s.y, t.x, t.y);
      if (dd > 900) continue;
      near.push({ t, dd });
    }
    near.sort((a, b) => a.dd - b.dd);
    for (let i = 0; i < Math.min(8, near.length); i++) {
      const t = near[i].t;
      const pt = this.SF(t.x, t.y);
      if (pt.x < -20 || pt.x > CONFIG.W + 20 || pt.y < -20 || pt.y > CONFIG.H + 20) continue;
      const nm = t.name || this._hailName(t);
      g.fillStyle = t.elite ? "#e8c36a" : "rgba(200,220,240,0.7)";
      g.font = `bold ${Math.max(7, Math.round(8 * z))}px monospace`;
      g.textAlign = "center";
      g.fillText(nm, pt.x, pt.y - (t.size || 28) * 0.4 * z - 6);
      g.textAlign = "left";
    }
  },
  drawHailTalkHUD(g) {
    if (HEADLESS) return;
    const s = this.state, talk = s && s._hailTalk;
    s._hailTalkHit = null;
    if (!talk || s.docked || s.onPlanet) return;
    const choices = (talk.game ? talk.choices : talk.choices) || [];
    if (!choices.length && !talk.game) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const W = CONFIG.W, H = CONFIG.H;
    const w = Math.min(300, W - 20);
    const pad = 8 * k;
    const btnH = 22 * k;
    const titleH = 16 * k;
    g.font = `${Math.max(8, 9 * k) | 0}px monospace`;
    const maxInner = w - 16;
    const wrap = (text) => {
      const words = String(text || "").split(/\s+/);
      const lines = []; let cur = "";
      for (const word of words) {
        const t = cur ? cur + " " + word : word;
        if (g.measureText(t).width > maxInner && cur) { lines.push(cur); cur = word; }
        else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    const body = wrap(talk.line);
    const lineH = 12 * k;
    const nBtn = choices.length;
    const h = pad + titleH + body.length * lineH + 6 * k + nBtn * (btnH + 4 * k) + pad;
    const x = (W - w) / 2;
    const y = Math.max(80, H * 0.42 - h / 2);
    g.fillStyle = "rgba(8,12,20,0.94)";
    g.strokeStyle = talk.col || "#8fd0ff";
    g.lineWidth = 1.6;
    g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
    g.fillStyle = talk.col || "#8fd0ff";
    g.font = `bold ${Math.max(9, 10 * k) | 0}px monospace`;
    g.textAlign = "left"; g.textBaseline = "top";
    const tag = talk.elite ? "ambassador" : (talk.tag || "lane");
    g.fillText(talk.name + "  ·  " + tag, x + 8, y + pad);
    g.fillStyle = "#e8edf4";
    g.font = `${Math.max(8, 9 * k) | 0}px monospace`;
    for (let i = 0; i < body.length; i++)
      g.fillText(body[i], x + 8, y + pad + titleH + i * lineH);
    const btns = [];
    let by = y + pad + titleH + body.length * lineH + 8 * k;
    for (let i = 0; i < nBtn; i++) {
      const c = choices[i];
      const bx = x + 8, bw = w - 16;
      g.fillStyle = "rgba(20,28,40,0.95)";
      g.strokeStyle = c.id === "close" ? "#7f8ea6" : (talk.col || "#8fd0ff");
      g.lineWidth = 1;
      g.beginPath(); g.roundRect(bx, by, bw, btnH, 5); g.fill(); g.stroke();
      g.fillStyle = c.id === "close" ? "#9aa6b4" : "#e8edf4";
      g.font = `${Math.max(8, 9 * k) | 0}px monospace`;
      g.fillText(c.label, bx + 8, by + 6 * k);
      btns.push({ id: c.id, x: bx, y: by, w: bw, h: btnH });
      by += btnH + 4 * k;
    }
    g.textBaseline = "alphabetic";
    s._hailTalkHit = { x, y, w, h, btns };
  },
  drawHailChatHUD(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (s._hailTalk && ((s._hailTalk.choices && s._hailTalk.choices.length) || s._hailTalk.game)) return;
    const ch = s && s._hailChat;
    if (!ch || s.docked || s.onPlanet) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    const gb = this.gameButtons && this.gameButtons();
    const qbox = (gb && gb.quest) || { x: 10, y: CONFIG.H - 218, w: 168, h: 40 };
    let baseY = qbox.y - 6;
    if (s._wingChat) baseY -= 50 * k;
    if (s._critChat) baseY -= 44 * k;
    const maxW = Math.min(Math.max(qbox.w + 40, 240), CONFIG.W - 20);
    g.font = `${Math.max(8, 9 * k) | 0}px monospace`;
    const words = (ch.name + ": " + ch.text).split(/\s+/);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (g.measureText(t).width > maxW - 14 && cur) { lines.push(cur); cur = w; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    const lineH = 12 * k;
    const boxH = 10 * k + lines.length * lineH;
    const y = baseY - boxH, x = qbox.x;
    const fade = Math.max(0.45, 1 - (ch.age || 0) / (ch.life || 8));
    g.globalAlpha = fade;
    g.fillStyle = "rgba(8,12,20,0.92)";
    g.strokeStyle = ch.col || "#8fd0ff";
    g.lineWidth = 1.4;
    g.beginPath(); g.roundRect(x, y, maxW, boxH, 6); g.fill(); g.stroke();
    g.fillStyle = ch.col || "#8fd0ff";
    g.textAlign = "left"; g.textBaseline = "top";
    for (let i = 0; i < lines.length; i++)
      g.fillText(lines[i], x + 7, y + 5 + i * lineH);
    g.globalAlpha = 1;
    g.textBaseline = "alphabetic";
  },
  drawHailShipsWorld(g) {
    if (HEADLESS) return;
    const s = this.state;
    if (!s.hailShips || !s.hailShips.length) return;
    const z = s.cam.zoom;
    for (const t of s.hailShips) {
      if (t.dead) continue;
      const pt = this.SF(t.x, t.y);
      if (pt.x < -40 || pt.x > CONFIG.W + 40 || pt.y < -40 || pt.y > CONFIG.H + 40) continue;
      const ang = Math.atan2(t.toY - t.fromY, t.toX - t.fromX);
      if (!FLIGHT.draw(g, t, pt.x, pt.y) && !ART.draw(g, t.art || "npc_trader", pt.x, pt.y, (t.size || 32) * z, ang)) {
        g.fillStyle = "#c8a96e";
        g.beginPath(); g.arc(pt.x, pt.y, 8 * z, 0, TAU); g.fill();
      }
      g.fillStyle = "#ffd24a"; g.font = `bold ${Math.max(7, Math.round(8 * z))}px monospace`;
      g.textAlign = "center";
      g.fillText(t.name, pt.x, pt.y - 14 * z);
      g.textAlign = "left";
    }
    for (const q of (s.quests || [])) {
      if (q.kind !== "hail" || q.hailPhase !== "retrieve" || q.collected || q.cacheX == null) continue;
      const p = this.SF(q.cacheX, q.cacheY);
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 5);
      g.strokeStyle = "#ffd27a"; g.globalAlpha = 0.5 + pulse * 0.5; g.lineWidth = 1.6;
      g.beginPath(); g.arc(p.x, p.y, 8 + pulse * 4, 0, TAU); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = "#ffd27a"; g.font = "bold 8px monospace"; g.textAlign = "center";
      g.fillText("BOX", p.x, p.y - 12);
      g.textAlign = "left";
    }
  },
  pickHailShipAt(sx, sy) {
    const s = this.state, z = s.cam.zoom, scan = (s.derived && s.derived.scanRange) || 1200;
    let best = null, bd = CONFIG.tapPickR;
    for (const t of (s.hailShips || [])) {
      if (t.dead) continue;
      if (this.dist(s.x, s.y, t.x, t.y) > scan) continue;
      const p = this.SF(t.x, t.y), dd = Math.hypot(p.x - sx, p.y - sy);
      const r = (t.size || 32) * 0.45 * z, hitR = Math.max(CONFIG.tapPickR, r);
      if (dd < hitR && dd < bd + r) { bd = dd; best = t; }
    }
    return best;
  },

  hailSelfTest() {
    const fails = [];
    const check = (c, m) => { if (!c) fails.push("FAIL: " + m); };
    try {
      if (!this.state) this.init();
      const s = this.state;
      this.initHail(s);
      check(HAIL_RELICS.length === 12, "12 relics");
      check(!!HAIL_RELICS.find(r => r.id === "unlisted_twelfth"), "unlisted twelfth present");
      check(HAIL_RELICS.every(r => r.art && r.art.indexOf("relic_") === 0), "each relic has an art key");
      if (typeof ART_MANIFEST !== "undefined")
        check(HAIL_RELICS.every(r => !!ART_MANIFEST[r.art]), "relic art keys registered in ART_MANIFEST");
      const mode0 = !!s.hailMode;
      this.toggleHail();
      check(s.hailMode !== mode0, "hail toggle flips");
      this.toggleHail();
      check(s.hailMode === mode0, "hail toggle restores");
      this._ensureHailShips(s);
      check(s.hailShips.length >= 1, "named hail ships stamp");
      const ship = s.hailShips[0];
      ship.x = s.x + 40; ship.y = s.y + 40;
      const q = this.grantHailQuest(ship);
      check(!!q && q.kind === "hail", "hail quest grants");
      check(q.hailPhase === "hail_mark", "starts on hail-mark");
      const mark = s.hailShips.find(h => h.id === q.hailShipId) || s.hailShips[1] || ship;
      mark.x = s.x; mark.y = s.y;
      if (s._hailCd) s._hailCd[mark.id] = 0;
      this.hailTarget(mark);
      check(q.hailPhase === "retrieve" && q.cacheX != null, "hail advances to retrieve: " + q.hailPhase);
      s.x = q.cacheX; s.y = q.cacheY;
      this._tickHailQuests(0.2);
      check(q.collected && q.status === "ready", "loot box retrieve completes");

      s.relics = HAIL_RELICS.map(r => r.id);
      this._maybeDropRelic();
      check(s.relicGate === true, "twelve relics set the endgame gate");
      s.relics = []; s.relicGate = false;

      // Conversation threads: each hail goes deeper, then a choice box.
      const civ = (s.npcTraders || []).find(n => n && !n.dead && n.kind === "trader") || (s.npcTraders || [])[0];
      check(!!civ, "need a civilian hull for hail talk");
      civ.x = s.x + 30; civ.y = s.y;
      const civKey = this._hailKey(civ);
      if (s._hailThreads) delete s._hailThreads[civKey];
      s._hailTalk = null; s._hailThink = null;
      if (s._hailCd) delete s._hailCd[civKey];
      const ping = () => {
        if (s._hailCd) delete s._hailCd[civKey];
        this.hailTarget(civ);
      };
      ping();
      const th = s._hailThreads[civKey];
      check(!!th && th.depth === 1, "first hail should speak depth 1, got " + (th && th.depth));
      check(!!s._hailTalk && s._hailTalk.line, "first hail opens talk");
      check(!(s._hailTalk.choices && s._hailTalk.choices.length), "choices should wait until depth 3");
      ping(); ping();
      check(th.depth === 3, "third hail reaches depth 3, got " + th.depth);
      check(s._hailTalk.choices && s._hailTalk.choices.length >= 3, "choice box after probing");
      check(s._hailTalk.choices.some(c => c.id === "close"), "always can close channel");
      const cr0 = s.credits;
      this._hailStartRiddle(th, civ);
      check(s._hailTalk.game && s._hailTalk.game.type === "riddle", "riddle mini-game");
      this._hailPickChoice("r" + s._hailTalk.game.ok);
      check(th.closed, "correct riddle should close the thread");
      check(s.credits > cr0, "winning a riddle should pay");

      const tug = (s.npcTraders || []).find(n => n && n.kind === "tug") || civ;
      tug.elite = true;
      const tugKey = this._hailKey(tug);
      if (s._hailThreads) delete s._hailThreads[tugKey];
      s._hailTalk = null; s._hailThink = null;
      if (s._hailCd) delete s._hailCd[tugKey];
      this.hailTarget(tug);
      const thT = s._hailThreads[tugKey];
      check(thT && thT.persona === "pompous", "elite tug is a pompous ambassador, got " + (thT && thT.persona));
      if (s._hailCd) delete s._hailCd[tugKey];
      this.hailTarget(tug); if (s._hailCd) delete s._hailCd[tugKey]; this.hailTarget(tug);
      check(s._hailTalk && s._hailTalk.choices && s._hailTalk.choices.some(c => c.beat === "grovel" || c.beat === "insult"),
        "ambassador offers grovel/insult");
      this._hailPickChoice("sass");
      check(thT.closed, "sass should hang up the ambassador");

      const vesh = (s.hailShips || []).find(h => h.namedId === "delegate_vesh") || s.hailShips[0];
      if (vesh) {
        if (s._hailThreads) delete s._hailThreads[this._hailKey(vesh)];
        check(this._hailPersonaOf(vesh) === "pompous", "Delegate Vesh is pompous");
      }
    } catch (e) {
      fails.push("FAIL: hailSelfTest threw: " + (e && e.message));
    }
    return fails;
  },
});

FLIGHT.from((G, see) => {
  if (G.state.playMode === "battle") return;
  for (const t of G.state.hailShips || []) {
    const q = !t.dead && see(t); if (!q) continue;
    q.id = t.art || "npc_trader"; q.width = (t.size || 32) * G.state.cam.zoom; q.heading = Math.atan2(t.toY - t.fromY, t.toX - t.fromX);
    q.thrust = 0.6; q.shield = t.shield || 0; q.hull = t.hp / t.maxHp;
  }
});
