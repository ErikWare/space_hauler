/*=== HARNESS:CONTENT:RESIDENTS ==============================================*/
// The people of the stations, one row each: the ten fixers, the three faction contacts, the four roaming fixers, and who else lives there. Data only.
//   key       how scenes (character.portrait), and jobs (mercNpc) name them
//   name      as it stands over what they say; the speaker of a scene line
//   role      fixer: gives the ten jobs of the station (game/station_merc.js); contact: gives the main jobs to the pilots
//             of the faction; roaming: brings one side job to any board (game/merc_quests.js); local: talks, in lines
//   station   where they live, an id of STATION_TABLE; faction: whose contact they are. A roaming fixer has neither
//   title     a fixer's job, shown on the jobs board and in the station room; a contact's rank in the story, which the
//             board calls Dock Contact
//   post      what a contact is at every station of the faction, in place of the title there
//   color     name and portrait card in talks, and a fixer's name on the jobs board
//   portrait  src, and pos and zoom where the picture needs framing on the 3:4 card (game/visual_novel.js);
//             the fixers' were made with storyline/prompts/gen_station_fixers.py, the locals' are close
//             pictures of their models
//   look      their model in game/char_rig.js; without one they are only seen as a portrait
//   lines     small talk, one after the other
//   blurb     a fixer in one sentence: on the board, and how they open a talk
const RESIDENT_TABLE = [
  { key: "fixer_brek", name: "BREK", role: "fixer", station: 0, title: "Berth Boss",    color: "#c8a96e", portrait: { src: "sprites/intro/fixer_brek.png" }, look: "crew_brek",
    lines: ["Bay four. Tow it, park it, get paid. Wipe your boots.", "You break the winch, you are the winch."],
    blurb: "Runs Mira's berths — wastes nothing, least of all words." },
  { key: "fixer_june", name: "JUNE", role: "fixer", station: 1, title: "Ash Broker",    color: "#e07a4a", portrait: { src: "sprites/intro/fixer_june.png" },
    blurb: "Vesper/Cinder ash-trade fixer. Counts slag like coin." },
  { key: "fixer_sol",  name: "SOL",  role: "fixer", station: 2, title: "Cinder Runner", color: "#ff8c4a", portrait: { src: "sprites/intro/fixer_sol.png" },
    blurb: "Runs heat and ore through Cinder's furnaces." },
  { key: "fixer_kith", name: "KITH", role: "fixer", station: 3, title: "Gate Clerk",    color: "#ff6a5e", portrait: { src: "sprites/intro/fixer_kith.png" },
    blurb: "Arix approach clerk who 'loses' paperwork for a fee." },
  { key: "fixer_yara", name: "YARA", role: "fixer", station: 4, title: "Ice Warden",    color: "#8fd0ff", portrait: { src: "sprites/intro/fixer_yara.png" }, look: "crew_yara",
    lines: ["Take your time deciding. The ice will not.", "I ask once. It is usually enough.", "Somebody drew a lane across my lake. Somebody will undraw it."],
    blurb: "Dusk ice-lane warden. Soft voice, hard contracts." },
  { key: "fixer_toll", name: "TOLL", role: "fixer", station: 5, title: "Claim Agent",   color: "#d8884a", portrait: { src: "sprites/intro/fixer_toll.png" }, look: "crew_toll",
    lines: ["Perfectly legal claim. Mostly legal. It's a claim.", "I never jumped a claim in my life. I stepped over one. Twice.", "Sign here. And here. Do not read that part, it is about sand."],
    blurb: "Sorn claim-jumper turned legitimate. Mostly." },
  { key: "fixer_niv",  name: "NIV",  role: "fixer", station: 6, title: "Tithe Broker",  color: "#b48aff", portrait: { src: "sprites/intro/fixer_niv.png" },
    blurb: "Halveth tithe-ship broker. Never says the whole price." },
  { key: "fixer_qen",  name: "QEN",  role: "fixer", station: 7, title: "Vault Liaison", color: "#9a86c4", portrait: { src: "sprites/intro/fixer_qen.png" },
    blurb: "Nox Prime vault liaison. Patience as a weapon." },
  { key: "fixer_gash", name: "GASH", role: "fixer", station: 8, title: "Scrap Broker",  color: "#9fd36a", portrait: { src: "sprites/intro/fixer_gash.png" }, look: "crew_gash",
    lines: ["Finders keepers, losers get invoiced! Ha! You in?", "I am the king of this heap. Ask the heap!", "Threaten me again, I liked it! Now, about the money."],
    blurb: "Wrecker's Anchorage scrap king. Free agent, free fire." },
  { key: "fixer_sil",  name: "SIL",  role: "fixer", station: 9, title: "Shrine Keeper", color: "#c9a8ff", portrait: { src: "sprites/intro/fixer_sil.png" },
    blurb: "Pale March shrine-keeper. Contracts that feel like rites." },

  { key: "krag_voss", name: "VOSS", role: "contact", faction: "krag", title: "Dockmaster", post: "Dock Foreman", color: "#ffb45e", portrait: { src: "sprites/krag_leader.png",       pos: "center 12%", zoom: "auto 230%" }, look: "crew_voss",
    lines: ["Boiler holds because I say it holds.", "The Combine built this deck. I keep it from remembering that."] },
  { key: "vex_dren",  name: "DREN", role: "contact", faction: "vex",  title: "Commodore", post: "Dock Foreman",  color: "#8fd0ff", portrait: { src: "sprites/station_commander.png", pos: "40% 12%",    zoom: "auto 160%" } },
  { key: "nox_sive",  name: "SIVE", role: "contact", faction: "nox",  title: "Handler", post: "Dock Foreman",    color: "#b48aff", portrait: { src: "sprites/nox_leader.png",        pos: "32% 8%",     zoom: "auto 140%" } },

  // The roaming fixers' colours sit outside every faction's palette, so they read as independent.
  // Old salvage broker, 40 years in the belt. Gruff, precise, short sentences.
  // Knows where every wreck is and why. Favours: salvage, collect, escort.
  { key: "harlan", name: "HARLAN", role: "roaming", color: "#c8a96e", portrait: { src: "sprites/intro/harlan.png" } },
  // Vex data broker, tracks anomalies for insurance clients. Curious, slightly
  // clinical. Frames everything as "data suggests…". Favours: blackbox, scan, sensor.
  { key: "zera",   name: "ZERA",   role: "roaming", color: "#7ec8e3", portrait: { src: "sprites/intro/zera.png" } },
  // Independent fixer working the Nox fringe. Knows too much about things they
  // shouldn't. Oblique, implies more than they say. Favours: bounty, sabotage, mystery.
  { key: "pell",   name: "PELL",   role: "roaming", color: "#b48aff", portrait: { src: "sprites/intro/pell.png" } },
  // Station security contractor, ex-Krag militia. Straight-ahead, tactical.
  // Mission-brief style: "objective is…", "threat level is…". Favours: clear, assault, rescue.
  { key: "oryn",   name: "ORYN",   role: "roaming", color: "#ff8c6e", portrait: { src: "sprites/intro/oryn.png" } },
  { key: "mira_hobb",  name: "HOBB",  role: "local", station: 0, title: "Barkeep",         color: "#e08a4a", portrait: { src: "sprites/intro/mira_hobb.png" }, look: "crew_hobb",
    lines: ["First one's free, friend! Well. First sip.", "That foot rail? A rib of the Ardent Claim. Finest survey ship that never came back. Rest your boot, no charge!", "Two for one tonight! You buy two, I drink one.", "There's a tug that tows its own overdue notices. Very committed. Drinks here Thursdays.", "Don't lean on the still, friend. It leans back."] },
  { key: "mira_tolva", name: "TOLVA", role: "local", station: 0, title: "Long-haul pilot", color: "#c8a070", portrait: { src: "sprites/intro/mira_tolva.png" }, look: "crew_tolva",
    lines: ["Eleven thousand hours. Nine of them were interesting.", "Six routes out of Mira. Four are honest. Ask the brass map in the market which.", "I counted the rivets in this wall. Two hundred and twelve. One is new.", "Warp is forty seconds of nothing. You learn to like nothing."] },
  { key: "mira_jory",  name: "JORY",  role: "local", station: 0, title: "Escort pilot",    color: "#7ea2c8", portrait: { src: "sprites/intro/mira_jory.png" }, look: "crew_jory",
    lines: ["I named my drones and then I lost one and it was Gerald!", "You have to give each drone a job and not all the same job because I did that and they all repaired each other!", "Is that your ship, the one on the chains, it is, isn't it, can I just look at it, I'm looking at it!", "Brek says I may wash the drone rack and I said is that a promotion and Brek said nothing for a very long time!"] },
  { key: "dusk_vigga", name: "VIGGA", role: "local", station: 4, title: "Barkeep",          color: "#d07a5a", portrait: { src: "sprites/intro/dusk_vigga.png" }, look: "crew_vigga",
    lines: ["Sit. Eat. You're thin. Who's been letting you fly thin?", "That stove was an engine once. It took nine people to the edge and brought nine back. So we kept it warm.", "Gloves off the table, spoon in the hand. Then you may talk.", "The convoy crews say the ice hums on the far lane. I say they skipped lunch.", "You leave when the bowl is empty. Not before. I can see the bowl."] },
  { key: "dusk_birk",  name: "BIRK",  role: "local", station: 4, title: "Ice hauler",       color: "#e0843c", portrait: { src: "sprites/intro/dusk_birk.png" }, look: "crew_birk",
    lines: ["Cold. Slow. Paid.", "Short lane. Bad ice. Long lane.", "Heavy load. Good. Holds you down.", "Map. There. Look."] },
  { key: "dusk_oona",  name: "OONA",  role: "local", station: 4, title: "Waits for Team 7", color: "#8ea6d8", portrait: { src: "sprites/intro/dusk_oona.png" }, look: "crew_oona",
    lines: ["They're late, that's all. I keep the lamp lit.", "Survey Team 7 likes their soup hot. So I tell Vigga: keep it hot.", "If you go out, look left at the second ridge. They always take the second ridge.", "People go missing. Then somebody goes and looks. It is on the board."] },
  { key: "sorn_rahim", name: "RAHIM", role: "local", station: 5, title: "Barkeep",          color: "#e0a040", portrait: { src: "sprites/intro/sorn_rahim.png" }, look: "crew_rahim",
    lines: ["This water, my guest, has crossed two deserts and one divorce.", "You ask for tea. I must first tell you of the kettle. The kettle had a brother.", "A caravan came in yesterday with one beast more than it left with. Nobody counts it. Nobody wants to.", "Sugar? There was a man who took no sugar. Sit, it is a short story, it takes until evening.", "The canyon was quiet for one whole hour last week. I dropped a glass, to be polite."] },
  { key: "sorn_ketch", name: "KETCH", role: "local", station: 5, title: "Caravan master",   color: "#c08a5a", portrait: { src: "sprites/intro/sorn_ketch.png" }, look: "crew_ketch",
    lines: ["Sixty. Fifty! Forty, and that's my last insult.", "I asked too little. No, wait. You said nothing. I asked too much!", "Good pots. Bad pots, same price. I am a fair person.", "You drive a hard bargain, standing there like that. Thirty-five!"] },
  { key: "sorn_mags",  name: "MAGS",  role: "local", station: 5, title: "Wind listener",    color: "#b890c4", portrait: { src: "sprites/intro/sorn_mags.png" }, look: "crew_mags",
    lines: ["Rust? No, dear, trust. The canyon says trust.", "The Ear only plays what the wind has already said. It is a gossip, not a prophet.", "Who built the Wind Archive? Somebody who wanted to be heard, dear. And had no neighbours.", "Speak up, dear. Not you. Behind you, the draught.", "It says a name some nights. Always the first half. I hum the rest."] },
  { key: "sorn_ludo",  name: "LUDO",  role: "local", station: 5, title: "Gambler",          color: "#7cb07a", portrait: { src: "sprites/intro/sorn_ludo.png" }, look: "crew_ludo",
    lines: ["Ten says you answer wrong. Twenty says you'll try anyway.", "I gave up jumping claims. Bet myself I couldn't. Lost, then won.", "Your left hand is worried. I play the left hand.", "Heads I win. Tails we talk about it."] },
  { key: "wreck_bettan", name: "BETTAN", role: "local", station: 8, title: "Barkeep",       color: "#c89a7a", portrait: { src: "sprites/intro/wreck_bettan.png" }, look: "crew_bettan",
    lines: ["Oh good, you. I'd just cleaned the floor.", "There's a fresh one drifting past the ash. Still warm, they say. You'd trip over it and miss it.", "This counter was a wing. It was more use as a wing. So were you.", "The jukebox plays half. You pay half. Nobody complains twice.", "Drink up, you look like something we'd cut."] },
  { key: "wreck_petra",  name: "PETRA",  role: "local", station: 8, title: "Wrecker",       color: "#c8783c", portrait: { src: "sprites/intro/wreck_petra.png" }, look: "crew_petra",
    lines: ["Gran cut up her mother ship. Lovely keel, that family.", "You don't scrap a ship. You see her off. Then you scrap her.", "The Marrow Queen, this one we live in. She had two sisters. Nobody has found the second.", "There's kin of hers out there in pieces. The board knows where. Be gentle."] },
  { key: "wreck_kolya",  name: "KOLYA",  role: "local", station: 8, title: "Ship dealer",   color: "#b07ac8", portrait: { src: "sprites/intro/wreck_kolya.png" }, look: "crew_kolya",
    lines: ["No brakes! Very sporty. Previous owner never complained again.", "One owner. Then a different one owner. Then several, quickly.", "The hole? Ventilation! On other ships you pay extra.", "She pulls to the left. You will see so much more of the left."] },
  { key: "wreck_dace",   name: "DACE",   role: "local", station: 8, title: "Bounty pilot",  color: "#a8acb4", portrait: { src: "sprites/intro/wreck_dace.png" }, look: "crew_dace",
    lines: ["...dead. You were going to ask how they were.", "...the eye. A door. Not a story.", "...yes. The board. The ones with a face on them.", "...nobody. I drink with nobody. Sit."] },
];
const RESIDENTS = Object.fromEntries(RESIDENT_TABLE.map(r => [r.key, r]));   // by key
