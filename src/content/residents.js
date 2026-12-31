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
//   lines     small talk, one after the other; after: { seen, lines }: what they say instead once a chapter of the story is seen
//   rumour    a barkeep's: puts one real place on the map, %s; the next once that one is found
//   riddles   plays the riddles of the radio
//   errand    { flag, steps: [{ at, ask, does, says }] }: a step is on offer while the story flag stands at `at`, and moves it on by
//             one. Two people with one flag hand something on
//   blurb     a fixer in one sentence: on the board, and how they open a talk
const RESIDENT_TABLE = [
  { key: "fixer_brek", name: "BREK", role: "fixer", station: 0, title: "Berth Boss",    color: "#c8a96e", portrait: { src: "sprites/intro/fixer_brek.png" }, look: "crew_brek",
    lines: ["Bay four. Tow it, park it, get paid. Wipe your boots.", "You break the winch, you are the winch."],
    blurb: "Runs Mira's berths — wastes nothing, least of all words." },
  { key: "fixer_june", name: "JUNE", role: "fixer", station: 1, title: "Ash Broker",    color: "#e07a4a", portrait: { src: "sprites/intro/fixer_june.png" }, look: "crew_june",
    lines: ["Ash is forty a ton. Sympathy is extra.", "That on my face? Two crowns' worth. I will wash it off when the price drops.", "Everything burns down to a number. I sell the number."],
    blurb: "Vesper/Cinder ash-trade fixer. Counts slag like coin." },
  { key: "fixer_sol",  name: "SOL",  role: "fixer", station: 2, title: "Cinder Runner", color: "#ff8c4a", portrait: { src: "sprites/intro/fixer_sol.png" }, look: "crew_sol",
    lines: ["It's hot, it's heavy, it left an hour ago. Move!", "You are standing. Why are you standing? Stand on a ship!", "I had a break once. Eleven minutes. Never again, everything went cold."],
    blurb: "Runs heat and ore through Cinder's furnaces." },
  { key: "fixer_kith", name: "KITH", role: "fixer", station: 3, title: "Gate Clerk",    color: "#ff6a5e", portrait: { src: "sprites/intro/fixer_kith.png" }, look: "crew_kith",
    lines: ["Your form appears to be lost. Such things can be found, for a consideration.", "The queue is four days long. There is also a shorter queue. It is not written down.", "I regret that the stamp is out of ink. I have heard that ink is not expensive."],
    blurb: "Arix approach clerk who 'loses' paperwork for a fee." },
  { key: "fixer_yara", name: "YARA", role: "fixer", station: 4, title: "Ice Warden",    color: "#8fd0ff", portrait: { src: "sprites/intro/fixer_yara.png" }, look: "crew_yara",
    lines: ["Take your time deciding. The ice will not.", "I ask once. It is usually enough.", "Somebody drew a lane across my lake. Somebody will undraw it."],
    blurb: "Dusk ice-lane warden. Soft voice, hard contracts." },
  { key: "fixer_toll", name: "TOLL", role: "fixer", station: 5, title: "Claim Agent",   color: "#d8884a", portrait: { src: "sprites/intro/fixer_toll.png" }, look: "crew_toll",
    lines: ["Perfectly legal claim. Mostly legal. It's a claim.", "I never jumped a claim in my life. I stepped over one. Twice.", "Sign here. And here. Do not read that part, it is about sand."],
    blurb: "Sorn claim-jumper turned legitimate. Mostly." },
  { key: "fixer_niv",  name: "NIV",  role: "fixer", station: 6, title: "Tithe Broker",  color: "#b48aff", portrait: { src: "sprites/intro/fixer_niv.png" }, look: "crew_niv",
    lines: ["It costs very little. We can discuss the rest afterwards.", "The tithe is only a word. So is late.", "You were going to say yes. The wall behind you is already glowing."],
    blurb: "Halveth tithe-ship broker. Never says the whole price." },
  { key: "fixer_qen",  name: "QEN",  role: "fixer", station: 7, title: "Vault Liaison", color: "#9a86c4", portrait: { src: "sprites/intro/fixer_qen.png" }, look: "crew_qen",
    lines: ["You have a question. I have all year.", "The vault does not refuse you. It has simply not heard of you yet.", "I will wait."],
    blurb: "Nox Prime vault liaison. Patience as a weapon." },
  { key: "fixer_gash", name: "GASH", role: "fixer", station: 8, title: "Scrap Broker",  color: "#9fd36a", portrait: { src: "sprites/intro/fixer_gash.png" }, look: "crew_gash",
    lines: ["Finders keepers, losers get invoiced! Ha! You in?", "I am the king of this heap. Ask the heap!", "Threaten me again, I liked it! Now, about the money."],
    blurb: "Wrecker's Anchorage scrap king. Free agent, free fire." },
  { key: "fixer_sil",  name: "SIL",  role: "fixer", station: 9, title: "Shrine Keeper", color: "#c9a8ff", portrait: { src: "sprites/intro/fixer_sil.png" }, look: "crew_sil",
    lines: ["Go out empty. Return with it. That is the whole prayer.", "Every pilot leaves one ship here. Fold carefully.", "Nobody is late to the end of the road."],
    blurb: "Pale March shrine-keeper. Contracts that feel like rites." },

  { key: "krag_voss", name: "VOSS", role: "contact", faction: "krag", title: "Dockmaster", post: "Dock Foreman", color: "#ffb45e", portrait: { src: "sprites/krag_leader.png",       pos: "center 12%", zoom: "auto 230%" }, look: "crew_voss",
    lines: ["Boiler holds because I say it holds.", "The Combine built this deck. I keep it from remembering that."],
    after: { seen: "krag_act3", lines: ["The patch? Took it off. The coat is warmer without it.", "Same deck, same boiler. I know now who sent the bill.", "Halves are what got us here. So: whole shifts, whole truths. Mind the step."] } },
  { key: "vex_dren",  name: "DREN", role: "contact", faction: "vex",  title: "Commodore", post: "Dock Foreman",  color: "#8fd0ff", portrait: { src: "sprites/station_commander.png", pos: "40% 12%",    zoom: "auto 160%" }, look: "crew_dren",
    lines: ["I signed the log here at nine. And at Cinder at nine. And at Arix. I have filed a complaint.", "Somebody is using my signature. It is a very good one. It is mine.", "Welcome! Have we met today? I ask everyone. I have to."] },
  { key: "nox_sive",  name: "SIVE", role: "contact", faction: "nox",  title: "Handler", post: "Dock Foreman",    color: "#b48aff", portrait: { src: "sprites/nox_leader.png",        pos: "32% 8%",     zoom: "auto 140%" }, look: "crew_sive",
    lines: ["I have been here the whole time.", "We never left.", "You came back. We thought you would. We had thought it already."] },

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
    lines: ["First one's free, friend! Well. First sip.", "That foot rail? A rib of the Ardent Claim. Finest survey ship that never came back. Rest your boot, no charge!", "Two for one tonight! You buy two, I drink one.", "There's a tug that tows its own overdue notices. Very committed. Drinks here Thursdays.", "Don't lean on the still, friend. It leans back."],
    rumour: "First one's free, friend! So is this: a tug came in light last week. Swears there's something at %s. No charge!" },
  { key: "mira_tolva", name: "TOLVA", role: "local", station: 0, title: "Long-haul pilot", color: "#c8a070", portrait: { src: "sprites/intro/mira_tolva.png" }, look: "crew_tolva",
    lines: ["Eleven thousand hours. Nine of them were interesting.", "Six routes out of Mira. Four are honest. Ask the brass map in the market which.", "I counted the rivets in this wall. Two hundred and twelve. One is new.", "Warp is forty seconds of nothing. You learn to like nothing."] },
  { key: "mira_jory",  name: "JORY",  role: "local", station: 0, title: "Escort pilot",    color: "#7ea2c8", portrait: { src: "sprites/intro/mira_jory.png" }, look: "crew_jory",
    lines: ["I named my drones and then I lost one and it was Gerald!", "You have to give each drone a job and not all the same job because I did that and they all repaired each other!", "Is that your ship, the one on the chains, it is, isn't it, can I just look at it, I'm looking at it!", "Brek says I may wash the drone rack and I said is that a promotion and Brek said nothing for a very long time!"] },
  { key: "vesper_corvin", name: "CORVIN", role: "local", station: 1, title: "Barkeep", color: "#d8dce4", portrait: { src: "sprites/intro/vesper_corvin.png" }, look: "crew_corvin",
    lines: ["One drink. One refill. Sign for the glass.", "Ration four is the good one. Ration four is finished. You will have ration two.", "The night patrol came back one ship heavier. Nobody signed for it. I checked.", "The helmets? Each of them hesitated at the trials. We hang them facing the bar, so that they can watch us hurry.", "That thud is practice. When it stops, get under the table. By the numbers."],
    rumour: "Patrol report, unofficial. Contact at %s. Nobody was sent. Sign for the glass, not for this." },
  { key: "vesper_runa", name: "RUNA", role: "local", station: 1, title: "Gunnery sergeant", color: "#e0584a", portrait: { src: "sprites/intro/vesper_runa.png" }, look: "crew_runa",
    lines: ["Again! Again! ...That one was fine.", "You shoot like you apologise. Stop apologising!", "Stand closer. The range does not bite. I bite.", "I had a corporal who never missed. Then one day there was no corporal. We do not discuss it. Again!"],
    errand: { flag: "orla_letter", steps: [
      { at: 1, ask: "What is that? A letter? I do not get letters! Who writes letters!", does: "Give Runa Orla's letter", says: "...Basil. In the helmet. (folds it, twice, very exactly) Tell the corporal: that one was fine. Now get off my range. Again! Everybody! Again!" }] } },
  { key: "vesper_perrin", name: "PERRIN", role: "local", station: 1, title: "Failed officer candidate", color: "#9ab0d0", portrait: { src: "sprites/intro/vesper_perrin.png" }, look: "crew_perrin",
    lines: ["Rule nine: never hesitate. I think. Yes. Nine.", "My helmet is the third from the left. They did not even scorch it properly.", "The manual says a pilot learns by doing. It also says do not touch anything. Both are on page four.", "I know all the rules. That was never the problem. It was choosing one."] },
  { key: "cinder_ferro", name: "FERRO", role: "local", station: 2, title: "Barkeep", color: "#e08040", portrait: { src: "sprites/intro/cinder_ferro.png" }, look: "crew_ferro",
    lines: ["People crack like castings do. Cooled too quick.", "Thirty years at the ladle. The arm went into furnace six. Good steel, that year.", "Furnace nine burns blue at night. Nobody feeds it. Nobody asks. I ask, slowly.", "Drink it warm. Cold things here are only waiting.", "A quiet person is an alloy. You do not know what is in it until it is hot."],
    rumour: "Ore came in with a strange grain. Not from our fields. The hauler said %s. Then he said he had said nothing." },
  { key: "cinder_dottie", name: "DOTTIE", role: "local", station: 2, title: "Forge hand", color: "#f0a040", portrait: { src: "sprites/intro/cinder_dottie.png" }, look: "crew_dottie",
    lines: ["Only sixty-one years left on my contract, love!", "That cannon of yours will blow! Not today though! Probably not today!", "They lost my file and started my years again! Lovely chance to do them better!", "Hear the hammer? If it stops we all run! It's never stopped! Isn't that nice!"] },
  { key: "cinder_zeb", name: "ZEB", role: "local", station: 2, title: "Payroll clerk", color: "#d07060", portrait: { src: "sprites/intro/cinder_zeb.png" }, look: "crew_zeb",
    lines: ["Terribly sorry. Breathing is itemised from Tuesday.", "Your purchase carries a small fee for the fee. I did argue. The arguing was also charged.", "I owe ninety-one thousand myself. I process it every morning. It is very accurate.", "Please do not thank me. There is a line for it on the form, and a price in the line."] },
  { key: "arix_lorne", name: "LORNE", role: "local", station: 3, title: "Barkeep", color: "#f0b070", portrait: { src: "sprites/intro/arix_lorne.png" }, look: "crew_lorne",
    lines: ["Long flight? Alone? And who told you that was safe?", "Did you see the grey container on the outer ring? Eleven weeks, is it now? And why does nobody ask for it?", "Shall I pour, or do you want to say it first?", "What do you hear when the cable changes its note? The same as me, do you think?", "If a clerk loses a paper three times, is it lost?"],
    rumour: "Would you ask why three cargoes turned round near %s? Would you ask it here, aloud?" },
  { key: "arix_nessa", name: "NESSA", role: "local", station: 3, title: "Tether rigger", color: "#f08a3c", portrait: { src: "sprites/intro/arix_nessa.png" }, look: "crew_nessa",
    lines: ["Bolts lie. Welds lie. A bowline never lied to anyone.", "Your ship's hanging in my knots now. Safest she's been all week.", "The floor moves. Good. The day it stands still, hold on to me.", "Crew mended two seams on your belly. I'd have tied them."] },
  { key: "arix_tibor", name: "TIBOR", role: "local", station: 3, title: "Signal listener", color: "#8ab4e4", portrait: { src: "sprites/intro/arix_tibor.png" }, look: "crew_tibor",
    lines: ["Every ninety years it... shh. No. That was the kettle.", "It is not a song. A song stops where you expect it. Listen... there. You see?", "My grandmother heard it once and wrote down one line. I have the paper. It is mostly the word 'again'.", "They say Arix is a gate. Nobody has asked what for. Shh."] },
  { key: "dusk_vigga", name: "VIGGA", role: "local", station: 4, title: "Barkeep",          color: "#d07a5a", portrait: { src: "sprites/intro/dusk_vigga.png" }, look: "crew_vigga",
    lines: ["Sit. Eat. You're thin. Who's been letting you fly thin?", "That stove was an engine once. It took nine people to the edge and brought nine back. So we kept it warm.", "Gloves off the table, spoon in the hand. Then you may talk.", "The convoy crews say the ice hums on the far lane. I say they skipped lunch.", "You leave when the bowl is empty. Not before. I can see the bowl."],
    rumour: "Eat first. Then look at %s, will you? A boy came back from there and would not finish his soup." },
  { key: "dusk_birk",  name: "BIRK",  role: "local", station: 4, title: "Ice hauler",       color: "#e0843c", portrait: { src: "sprites/intro/dusk_birk.png" }, look: "crew_birk",
    lines: ["Cold. Slow. Paid.", "Short lane. Bad ice. Long lane.", "Heavy load. Good. Holds you down.", "Map. There. Look."] },
  { key: "dusk_oona",  name: "OONA",  role: "local", station: 4, title: "Waits for Team 7", color: "#8ea6d8", portrait: { src: "sprites/intro/dusk_oona.png" }, look: "crew_oona",
    lines: ["They're late, that's all. I keep the lamp lit.", "Survey Team 7 likes their soup hot. So I tell Vigga: keep it hot.", "If you go out, look left at the second ridge. They always take the second ridge.", "People go missing. Then somebody goes and looks. It is on the board."] },
  { key: "sorn_rahim", name: "RAHIM", role: "local", station: 5, title: "Barkeep",          color: "#e0a040", portrait: { src: "sprites/intro/sorn_rahim.png" }, look: "crew_rahim",
    lines: ["This water, my guest, has crossed two deserts and one divorce.", "You ask for tea. I must first tell you of the kettle. The kettle had a brother.", "A caravan came in yesterday with one beast more than it left with. Nobody counts it. Nobody wants to.", "Sugar? There was a man who took no sugar. Sit, it is a short story, it takes until evening.", "The canyon was quiet for one whole hour last week. I dropped a glass, to be polite."],
    rumour: "A caravan, my guest, went the long way round, and round, and round, and at the end of it they saw %s. They did not stop. They tell it as if they did." },
  { key: "sorn_ketch", name: "KETCH", role: "local", station: 5, title: "Caravan master",   color: "#c08a5a", portrait: { src: "sprites/intro/sorn_ketch.png" }, look: "crew_ketch",
    lines: ["Sixty. Fifty! Forty, and that's my last insult.", "I asked too little. No, wait. You said nothing. I asked too much!", "Good pots. Bad pots, same price. I am a fair person.", "You drive a hard bargain, standing there like that. Thirty-five!"] },
  { key: "sorn_mags",  name: "MAGS",  role: "local", station: 5, title: "Wind listener",    color: "#b890c4", portrait: { src: "sprites/intro/sorn_mags.png" }, look: "crew_mags",
    lines: ["Rust? No, dear, trust. The canyon says trust.", "The Ear only plays what the wind has already said. It is a gossip, not a prophet.", "Who built the Wind Archive? Somebody who wanted to be heard, dear. And had no neighbours.", "Speak up, dear. Not you. Behind you, the draught.", "It says a name some nights. Always the first half. I hum the rest."] },
  { key: "sorn_ludo",  name: "LUDO",  role: "local", station: 5, title: "Gambler",          color: "#7cb07a", portrait: { src: "sprites/intro/sorn_ludo.png" }, look: "crew_ludo",
    lines: ["Ten says you answer wrong. Twenty says you'll try anyway.", "I gave up jumping claims. Bet myself I couldn't. Lost, then won.", "Your left hand is worried. I play the left hand.", "Heads I win. Tails we talk about it."],
    riddles: 1 },
  { key: "wreck_bettan", name: "BETTAN", role: "local", station: 8, title: "Barkeep",       color: "#c89a7a", portrait: { src: "sprites/intro/wreck_bettan.png" }, look: "crew_bettan",
    lines: ["Oh good, you. I'd just cleaned the floor.", "There's a fresh one drifting past the ash. Still warm, they say. You'd trip over it and miss it.", "This counter was a wing. It was more use as a wing. So were you.", "The jukebox plays half. You pay half. Nobody complains twice.", "Drink up, you look like something we'd cut."],
    rumour: "Fresh one, they say. By %s. If you die there I'm selling your stool." },
  { key: "wreck_petra",  name: "PETRA",  role: "local", station: 8, title: "Wrecker",       color: "#c8783c", portrait: { src: "sprites/intro/wreck_petra.png" }, look: "crew_petra",
    lines: ["Gran cut up her mother ship. Lovely keel, that family.", "You don't scrap a ship. You see her off. Then you scrap her.", "The Marrow Queen, this one we live in. She had two sisters. Nobody has found the second.", "There's kin of hers out there in pieces. The board knows where. Be gentle."] },
  { key: "wreck_kolya",  name: "KOLYA",  role: "local", station: 8, title: "Ship dealer",   color: "#b07ac8", portrait: { src: "sprites/intro/wreck_kolya.png" }, look: "crew_kolya",
    lines: ["No brakes! Very sporty. Previous owner never complained again.", "One owner. Then a different one owner. Then several, quickly.", "The hole? Ventilation! On other ships you pay extra.", "She pulls to the left. You will see so much more of the left."] },
  { key: "wreck_dace",   name: "DACE",   role: "local", station: 8, title: "Bounty pilot",  color: "#a8acb4", portrait: { src: "sprites/intro/wreck_dace.png" }, look: "crew_dace",
    lines: ["...dead. You were going to ask how they were.", "...the eye. A door. Not a story.", "...yes. The board. The ones with a face on them.", "...nobody. I drink with nobody. Sit."] },
  { key: "halveth_nerin", name: "NERIN", role: "local", station: 6, title: "Barkeep", color: "#7ae0d0", portrait: { src: "sprites/intro/halveth_nerin.png" }, look: "crew_nerin",
    lines: ["This one tastes of forgiving a sister. Sip slowly.", "The tithe-ships came in heavy, and quiet. One had a passenger nobody had counted.", "That is a Tuesday, with a little regret. It is popular.", "The pod has turned to you twice. I would drink something honest."],
    rumour: "The tithe-ships slow down near %s. They call it respect. It tastes more like worry." },
  { key: "halveth_isolde", name: "ISOLDE", role: "local", station: 6, title: "Tithe-ship pilot", color: "#a890e0", portrait: { src: "sprites/intro/halveth_isolde.png" }, look: "crew_isolde",
    lines: ["We leave at the ninth pulse. We have never left late.", "Low tide at the outer nest. Four pulses. Then the drones go out.", "Eleven runs. Eleven returns. The twelfth is at the ninth pulse.", "Send your drones where the pulse goes. They come back with it."] },
  { key: "halveth_garrick", name: "GARRICK", role: "local", station: 6, title: "Stranded trader", color: "#e08a50", portrait: { src: "sprites/intro/halveth_garrick.png" }, look: "crew_garrick",
    lines: ["Ha! Slept? Not since the storm! Talk to me, anything!", "I came for one night! They're lovely people! Nobody makes a sound! Ever!", "I saw it, you know. All of them in a ring, humming, and the floor went bright. Nobody told me what for. I clapped. Nobody claps here.", "Buy something! Loudly!"] },
  { key: "prime_lull", name: "LULL", role: "local", station: 7, title: "Barkeep", color: "#b8a8f0", portrait: { src: "sprites/intro/prime_lull.png" }, look: "crew_lull",
    lines: ["Yes. No. The clear one. And it was not your fault.", "A ship will be found by the ash, still warm. You will say that you were only passing.", "You will knock that over in a moment. It is all right.", "Not today. Ask me what you came to ask me, tomorrow. I have already answered."],
    rumour: "You will find %s. You will ask why I did not tell you sooner. I am telling you now, sooner." },
  { key: "prime_anouk", name: "ANOUK", role: "local", station: 7, title: "Vault counter", color: "#a090c0", portrait: { src: "sprites/intro/prime_anouk.png" }, look: "crew_anouk",
    lines: ["Four thousand and six... you... four thousand and eight.", "One box more than yesterday. Nobody brought one. I count again.", "Do not stand between nine and ten.", "It is not that I cannot see. It is that I would lose my place."] },
  { key: "prime_cass", name: "CASS", role: "local", station: 7, title: "Salvager", color: "#f0944a", portrait: { src: "sprites/intro/prime_cass.png" }, look: "crew_cass",
    lines: ["Two of us went in. Three of us... never mind. Drink?", "So the vault door says to me... no. It did not say anything. Forget it.", "Great pay, vault work. You come back with more than you... ha. Yes.", "My hair? It was a very long afternoon."] },
  { key: "shrine_ummi", name: "UMMI", role: "local", station: 9, title: "Barkeep", color: "#d890c0", portrait: { src: "sprites/intro/shrine_ummi.png" }, look: "crew_ummi",
    lines: ["Holy water? It's tea, sweetheart. Same kettle, though.", "A pilgrim told me there's a light where no beacon stands. Then he had cake. Good man.", "They walk for ninety days and then ask me where the toilet is. I love them.", "The bell? I've lived here thirty years. I say 'come in' when it rings. Works every time."],
    rumour: "A pilgrim got lost, sweetheart, and found %s instead. He says it was a sign. I say it was a left turn." },
  { key: "shrine_orla", name: "ORLA", role: "local", station: 9, title: "Deserter", color: "#e07a5a", portrait: { src: "sprites/intro/shrine_orla.png" }, look: "crew_orla",
    lines: ["Nothing to report. Forty days. It's... nice, actually.", "Post at the door: quiet. Post at the tea: quiet. I have stopped writing it down.", "I hesitated once, on purpose. My helmet is not on that wall. I kept it. I grow basil in it.", "At ease. Sorry. Habit. Sit where you like."],
    errand: { flag: "orla_letter", steps: [
      { at: 0, ask: "Pilot. You pass Vesper sometimes? There is a sergeant on the drill deck. Runa. I have a letter. It is not a report.", does: "Take the letter", says: "Thank you. If Runa shouts, that is normal. If Runa does not shout, stay a moment." },
      { at: 2, ask: "You gave it to Runa. And? ...Not one word? No shouting?", does: "Tell Orla what Runa said", says: "'That one was fine.' (looks at the bell for a long time) At ease, pilot. At ease." }] } },
  { key: "shrine_tace", name: "TACE", role: "local", station: 9, title: "Tends the beacons", color: "#6ac8d8", portrait: { src: "sprites/intro/shrine_tace.png" }, look: "crew_tace",
    lines: ["(rings once) (looks at you) (rings twice, disappointed)", "(points at the beacon, then at the dark, then at you)", "(holds up four fingers) (folds one) (looks worried)", "(rings very softly, and nods, as if you had said it)"] },
];
const RESIDENTS = Object.fromEntries(RESIDENT_TABLE.map(r => [r.key, r]));   // by key
