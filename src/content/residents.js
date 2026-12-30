/*=== HARNESS:CONTENT:RESIDENTS ==============================================*/
// The people of the stations, one row each: the ten fixers, the three faction contacts, the four roaming fixers. Data only.
//   key       how scenes (character.portrait), jobs (mercNpc) and stations (fixer) name them
//   name      as it stands over what they say; the speaker of a scene line
//   role      fixer: gives the ten jobs of the station (game/station_merc.js); contact: gives the main jobs to the pilots
//             of the faction; roaming: brings one side job to any board (game/merc_quests.js); local: talks, in lines
//   station   where they live, an id of STATION_TABLE; faction: whose contact they are. A roaming fixer has neither
//   title     a fixer's job, shown on the jobs board and in the station room; a contact's rank in the story, which the
//             board calls Dock Contact
//   color     name and portrait card in talks, and a fixer's name on the jobs board
//   portrait  src, and pos and zoom where the picture needs framing on the 3:4 card (game/visual_novel.js);
//             the fixers' were made with storyline/prompts/gen_station_fixers.py
//   look      their model in game/char_rig.js; without one they are only seen as a portrait
//   lines     small talk, one after the other
//   blurb     a fixer in one sentence: on the board, and how they open a talk
const RESIDENT_TABLE = [
  { key: "fixer_brek", name: "BREK", role: "fixer", station: 0, title: "Berth Boss",    color: "#c8a96e", portrait: { src: "sprites/intro/fixer_brek.png" }, look: "crew_brek",
    lines: ["Bay four. Tow it, park it, get paid. Wipe your boots.", "You break the winch, you are the winch."],
    blurb: "Mira's berth boss — wastes nothing, least of all words." },
  { key: "fixer_june", name: "JUNE", role: "fixer", station: 1, title: "Ash Broker",    color: "#e07a4a", portrait: { src: "sprites/intro/fixer_june.png" },
    blurb: "Vesper/Cinder ash-trade fixer. Counts slag like coin." },
  { key: "fixer_sol",  name: "SOL",  role: "fixer", station: 2, title: "Cinder Runner", color: "#ff8c4a", portrait: { src: "sprites/intro/fixer_sol.png" },
    blurb: "Runs heat and ore through Cinder's furnaces." },
  { key: "fixer_kith", name: "KITH", role: "fixer", station: 3, title: "Gate Clerk",    color: "#ff6a5e", portrait: { src: "sprites/intro/fixer_kith.png" },
    blurb: "Arix approach clerk who 'loses' paperwork for a fee." },
  { key: "fixer_yara", name: "YARA", role: "fixer", station: 4, title: "Ice Warden",    color: "#8fd0ff", portrait: { src: "sprites/intro/fixer_yara.png" },
    blurb: "Dusk ice-lane warden. Soft voice, hard contracts." },
  { key: "fixer_toll", name: "TOLL", role: "fixer", station: 5, title: "Claim Agent",   color: "#d8884a", portrait: { src: "sprites/intro/fixer_toll.png" },
    blurb: "Sorn claim-jumper turned legitimate. Mostly." },
  { key: "fixer_niv",  name: "NIV",  role: "fixer", station: 6, title: "Tithe Broker",  color: "#b48aff", portrait: { src: "sprites/intro/fixer_niv.png" },
    blurb: "Halveth tithe-ship broker. Never says the whole price." },
  { key: "fixer_qen",  name: "QEN",  role: "fixer", station: 7, title: "Vault Liaison", color: "#9a86c4", portrait: { src: "sprites/intro/fixer_qen.png" },
    blurb: "Nox Prime vault liaison. Patience as a weapon." },
  { key: "fixer_gash", name: "GASH", role: "fixer", station: 8, title: "Scrap Broker",  color: "#9fd36a", portrait: { src: "sprites/intro/fixer_gash.png" },
    blurb: "Wrecker's Anchorage scrap king. Free agent, free fire." },
  { key: "fixer_sil",  name: "SIL",  role: "fixer", station: 9, title: "Shrine Keeper", color: "#c9a8ff", portrait: { src: "sprites/intro/fixer_sil.png" },
    blurb: "Pale March shrine-keeper. Contracts that feel like rites." },

  { key: "krag_voss", name: "VOSS", role: "contact", faction: "krag", title: "Dockmaster", color: "#ffb45e", portrait: { src: "sprites/krag_leader.png",       pos: "center 12%", zoom: "auto 230%" }, look: "crew_voss",
    lines: ["Boiler holds because I say it holds.", "The Combine built this deck. I keep it from remembering that."] },
  { key: "vex_dren",  name: "DREN", role: "contact", faction: "vex",  title: "Commodore",  color: "#8fd0ff", portrait: { src: "sprites/station_commander.png", pos: "40% 12%",    zoom: "auto 160%" } },
  { key: "nox_sive",  name: "SIVE", role: "contact", faction: "nox",  title: "Handler",    color: "#b48aff", portrait: { src: "sprites/nox_leader.png",        pos: "32% 8%",     zoom: "auto 140%" } },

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
];
// Who has no portrait yet and so is only met in person: rows of the same form. With its picture a row moves up.
const LOCAL_TABLE = [
  { key: "mira_hobb",  name: "HOBB",  role: "local", station: 0, title: "Barkeep",         color: "#e08a4a", look: "crew_hobb",
    lines: ["First one's free, friend! Well. First sip.", "That foot rail? A rib of the Ardent Claim. Finest survey ship that never came back. Rest your boot, no charge!", "Two for one tonight! You buy two, I drink one.", "There's a tug that tows its own overdue notices. Very committed. Drinks here Thursdays.", "Don't lean on the still, friend. It leans back."] },
  { key: "mira_tolva", name: "TOLVA", role: "local", station: 0, title: "Long-haul pilot", color: "#c8a070", look: "crew_tolva",
    lines: ["Eleven thousand hours. Nine of them were interesting.", "Six routes out of Mira. Four are honest. Ask the brass map in the market which.", "I counted the rivets in this wall. Two hundred and twelve. One is new.", "Warp is forty seconds of nothing. You learn to like nothing."] },
  { key: "mira_jory",  name: "JORY",  role: "local", station: 0, title: "Escort pilot",    color: "#7ea2c8", look: "crew_jory",
    lines: ["I named my drones and then I lost one and it was Gerald!", "You have to give each drone a job and not all the same job because I did that and they all repaired each other!", "Is that your ship, the one on the chains, it is, isn't it, can I just look at it, I'm looking at it!", "Brek says I may wash the drone rack and I said is that a promotion and Brek said nothing for a very long time!"] },
];
const RESIDENTS = Object.fromEntries(RESIDENT_TABLE.map(r => [r.key, r]));   // by key
const PEOPLE = Object.fromEntries([...RESIDENT_TABLE, ...LOCAL_TABLE].map(r => [r.key, r]));   // everyone one can stand in front of
