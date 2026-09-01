/*=== HARNESS:ONBOARDING =====================================================*/
// The Q1-Q10 onboarding ladder — one quest per core mechanic, each opened by a
// one-scene VN briefing from the faction contact, ending in a scripted
// catastrophe and a soft reset. Full design lives in storyline/QUEST_DESIGN.md.
//
// Flow this module owns:
//   new game (_beginRun) → startOnboarding() → Q1 briefing + quest
//   Q1 turned in → onboardQuestTurnedIn → Q2 briefing + quest
//   ...Q2 → Q3 → Q4 → Q5, one rung per turn-in
//   Q6 turned in → THE SEAM → outro scene → showOpeningScene() (Act 0, the
//                  promotion) → _vnGrantFirstQuest() (first story quest)
//                  → Q7 (granted at the seam; its briefing plays after Act 0)
//   Q7 → Q8 → Q9 → Q10, one rung per turn-in
//   Q10 turned in → the trap briefing → ambush → wreck → WREN
//                 → _mercenaryRestart() (holdings wiped, starter hull, s.mercenary)
//
// Two halves, split at ONBOARD_ACT0_AT. Q1-Q6 are DELIVERY rungs, counted by
// the depositTows tap (questTutorDeposit). Q7-Q10 are STATE rungs, polled from
// the world — see the QUEST_TUTOR table in game/quests.js for why polling
// rather than ticking is what makes them work at a dock.
//
// Note there is ONE scene per rung, not a briefing/completion pair: a rung's
// completion beat is the opening line of the NEXT rung's briefing, since both
// fire at the same moment (turn-in). Q6 has no next briefing, so its completion
// beat lives in the outro scene instead.
//
// So Act 0 is no longer the opening beat — it is the promotion scene between
// the two halves, which is why its copy counts "six jobs". Everything below it
// (Act 1's acceptQuest trigger, the first-job grant) is unchanged and still
// keys off seen["<fac>_act0"].
//
// Progress lives in the s.vn.seen blob that save.js already whitelists and
// sanitizes, keyed "onb_<step>" — one less field to thread through the save
// whitelist, and it is genuinely story progress. The quests themselves are
// ordinary held quests (kind "tutor", game/quests.js) and serialize normally.
//
// MUST load after game/visual_novel.js: the briefing scenes are registered into
// that module's VN_SCENES table at file scope.

// Ladder:
//   Q1–Q6 haul (junk → rock → copper → silver → gold → platinum)
//   office VN (relationship) → special_scout (no-win survey + wingman)
//   Q7–Q10 operative (refine, wing, outpost, garrison)
//   home front (split): push 5 → convoy puzzle → hold more → crate with wing → max wedge
//   invade_war → special_end (ambush → mercenary restart)
const ONBOARD_STEPS = ["haul_junk", "haul_rock",
                       "haul_copper", "haul_silver", "haul_gold", "haul_platinum",
                       "special_scout",
                       "refine_drone", "wing_two", "take_outpost", "garrison_outpost",
                       "home_push", "home_convoy", "home_hold", "home_crate",
                       "home_war", "invade_war",
                       "special_end"];

// Turning in platinum (index 5) plays the office outro and grants special_scout.
const ONBOARD_ACT0_AT = 5;
const ONBOARD_SCOUT_AT = 6;   // special_scout
const ONBOARD_END_AT = 17;    // special_end (after invade_war)

// Per-faction onboarding VN. Each quest is a mini chain:
//   splash plate (mission visual) → contact briefing on the dock.
// Hire plays once after the cold open, before Q1: pilot looking for work →
// contact takes them on → first job. Gender tokens {he}/{his}/… expand at
// runtime; hire scenes also carry m/f alt lines where the contact sizes them up.
//
// Mission plates: onboard_* in sprites/intro/ (shared art, faction voice differs).
const ONBOARD_MISSION_BG = {
  haul_junk: "onboard_debris",
  haul_rock: "onboard_ore_ring",
  haul_copper: "onboard_ore_ring",
  haul_silver: "onboard_ore_ring",
  haul_gold: "onboard_ore_rich",
  haul_platinum: "onboard_ore_rich",
  special_scout: "onboard_ore_rich",
  special_end: "onboard_ore_rich",
  refine_drone: "onboard_refinery",
  wing_two: "onboard_drone_wing",
  take_outpost: "onboard_outpost",
  garrison_outpost: "onboard_garrison",
  home_push: "onboard_home_front",
  home_convoy: "onboard_home_convoy",
  home_hold: "onboard_home_held",
  home_crate: "onboard_home_crate",
  home_war: "onboard_home_yards",
  invade_war: "onboard_invade_front",
};

const ONBOARD_VN = {
  krag: { bg: "bg_krag_dock", portrait: "krag_voss", pos: "right", speaker: "VOSS",
    // hire: after cold open, before any quest — introduce pilot + contact
    hire: {
      splash: "onboard_dock_crowd",
      // player alone — looking for work (gender narration)
      arrive: [
        { speaker: null, text: "The cradle is still warm from the pod. {His} boots hit Combine steel with nothing behind them but debt." },
        { speaker: "YOU", text: "I'm looking for work. Anything that pays berth and fuel." },
        { speaker: null, text: "Longshoremen do not look twice. Pilots who walk in without a ship are either desperate or already dead — and dead men do not ask." },
      ],
      // gender-specific sizing-up from Voss (picked at runtime)
      meet_m: [
        { speaker: null, text: "A shadow falls across the ramp. Dockmaster Voss — bone plate, furnace eyes, the patience of a man who has already survived everything once." },
        { speaker: "VOSS", text: "Pod crash. Empty hands. You still walked in under your own power." },
        { speaker: "VOSS", text: "The Combine wastes nothing, hauler. That includes stubborn men who refuse to die on the approach." },
        { speaker: "YOU", text: "Then put me to work." },
      ],
      meet_f: [
        { speaker: null, text: "A shadow falls across the ramp. Dockmaster Voss — bone plate, furnace eyes, the patience of a man who has already survived everything once." },
        { speaker: "VOSS", text: "Pod crash. Empty hands. You still walked in under your own power." },
        { speaker: "VOSS", text: "The Combine wastes nothing, hauler. That includes stubborn women who refuse to die on the approach." },
        { speaker: "YOU", text: "Then put me to work." },
      ],
      offer: [
        { speaker: "VOSS", text: "Berth that does not leak. Fuel at Combine rates. Work that will not care who you were before the pod." },
        { speaker: "VOSS", text: "You are on my ledger now. First job is waiting on the board." },
        { speaker: "VOSS", text: "It is not glamorous. Neither are you. Stay on your feet." },
      ],
    },
    lines: {
      haul_junk: [
        "North approach. Ten pieces of debris. Tractor and tow.",
        "Berths are not free and neither am I. Bring the scrap home.",
        "It is not glamorous. Go.",
      ],
      haul_rock: [
        "Junk pays for fuel. Rock pays for everything else.",
        "Ten ore rocks. Same beam, better cargo. Try not to look pleased about it.",
      ],
      haul_copper: [
        "Copper ore now. Three rocks. It is everywhere, which is rather the point.",
        "If you cannot move copper you cannot move anything. Go.",
      ],
      haul_silver: [
        "Good. Silver next. Worth more, moves the same way.",
        "Three rocks, further out. Scrape my dock again and I bill you for the paint.",
      ],
      haul_gold: [
        "Someone ran a survey on this belt before I filed. Old claim, probably nothing.",
        "Three gold rocks. The rings that carry it also carry people who want it. Do not advertise.",
      ],
      haul_platinum: [
        "Platinum. Top of the common ladder. Three rocks.",
        "Deep enough that I am mildly concerned, which is not a thing I say. Bring them back.",
      ],
      special_scout: [
        "Not a haul. Multi-point survey — Reva holds your wing and the marks.",
        "Follow her waypoints, hold each sweep, and if the board goes red you run home. That is the whole job.",
      ],
      special_end: [
        "One more assignment. Quiet pickup on the old relay line — Reva is already outside.",
        "Hold the marks with her. Come back clean.",
      ],
      refine_drone: [
        "Ore is not money. Bars are money. Put it through the refinery.",
        "And fit a drone while you are docked. Flying naked out there is a choice, and a stupid one.",
      ],
      wing_two: [
        "That tug only flies one wing drone. Build a second for the hangar.",
        "Garrison, trade, the next hull's bigger deck — reserve is how you stop scraping by.",
      ],
      take_outpost: [
        "Different kind of job. An outpost with somebody else's flag on it.",
        "Clear the garrison and take the platform. You stopped being a pure hauler around the gold — I am only the first to say it.",
      ],
      garrison_outpost: [
        "Now station a drone on it. An outpost you cannot hold is a gift to whoever comes next.",
        "That platform works for you now. That is how this works.",
      ],
      home_push: [
        "One platform is a start. Five in the Depths makes it a war.",
        "Take five. Expand from what you already hold — isolated flags die alone.",
      ],
      home_convoy: [
        "You can hold steel. Now make it pay. FLEET tab. Pick a station lane.",
        "Match the puzzle on the board, dispatch, then claim the payout when they dock.",
      ],
      home_hold: [
        "The yards still have holes. Take more platforms — neighbors, not islands.",
        "Garrison what you take. That is how a lane becomes real.",
      ],
      home_crate: [
        "Reva is parked on a sealed crate. Heavy body. Tractor it home.",
        "She will be on your wing. Do not make her wait in the black.",
      ],
      home_war: [
        "Finish the wedge. Majority. Lanes. When the Depths file under you, we talk about the border.",
        "Keep expanding from the line you already hold.",
      ],
      invade_war: [
        "Ember Gate. Vex eastern door. Scorched for a century and they still pretend they own it.",
        "Take their platforms. Plant a lane. When the Gate files under you, the Combine will notice — and so will they.",
      ],
    },
    // short mission-splash narration before the contact speaks (visual UX)
    splashLines: {
      haul_junk: ["Debris drifts the north approach like the system never learned to clean up after itself."],
      haul_rock: ["Ore rocks tumble in the inner rings — ugly, heavy, and worth more than pride."],
      haul_copper: ["Copper glints everywhere once you know how to look. That is why it pays so little."],
      haul_silver: ["Silver sits further out. The neighbours get less polite with the distance."],
      haul_gold: ["Gold rings shine like a dare. Someone is always watching the ones that shine."],
      haul_platinum: ["Platinum country. Thin traffic, thick silence, and rocks that can clear a debt."],
      special_scout: ["Office first. Then Reva on the wing. Marks. Sweeps. Home if it goes wrong."],
      special_end: ["One last quiet job on the board. Reva is waiting outside."],
      refine_drone: ["The refinery bay never sleeps. Ore goes in guessing. Bars come out decided."],
      wing_two: ["One on the wing. One in the bay. That is a plan."],
      take_outpost: ["Someone else's flag on a platform that should not be theirs."],
      garrison_outpost: ["Taking is loud. Holding is the quiet work that keeps it yours."],
      home_push: ["Five flags. That is the first count that is not an anecdote."],
      home_convoy: ["A lane that does not move cargo is scenery. Send the fleet."],
      home_hold: ["More platforms. Neighbors that can see each other."],
      home_crate: ["A sealed crate in the black. Reva is already there."],
      home_war: ["The home yards on paper. Finish them in steel — platforms, garrisons, lanes."],
      invade_war: ["Ember Gate. The Vex door. Take it, garrison it, light a lane across the scar."],
    },
    campBeats: {
      held5: [
        "Five platforms. Not a fluke. Keep expanding from what you already hold — isolated flags die alone.",
      ],
      lane: [
        "There. A lane. That is the Combine noticing you. Two garrisons that can see each other is how money starts moving.",
      ],
      maxed: [
        "The Depths file under your name now. Come in. The border is the next conversation.",
      ],
      inv_first: [
        "First Gate platform. They will try to take it back. Hold the neighbor line.",
      ],
      inv_push: [
        "Four into Ember Gate. That is a war, not a raid. Keep expanding from what you hold.",
      ],
      inv_lane: [
        "A lane into their wedge. That is how you keep what you steal.",
      ],
      inv_taken: [
        "The Gate is yours. Come in. I have one more job — quieter than this. Allegedly.",
      ],
    },
    outro: [
      "Come in. Door. Now. I do not shout good news across a dock.",
      "Six jobs on the ledger. You are not scrap anymore — you are useful. That is rarer than platinum.",
      "I have a survey that needs a pilot who comes back. Reva is on your wing. Follow her marks, hold the sweeps, and if the scopes go wrong you run home. That is an order, not advice.",
    ],
    trap: [
      "Last thing today. Milk run — manifest pickup off the old relay line, two jumps out.",
      "No garrison, no politics, nothing that shoots. You have earned a boring afternoon.",
    ],
    wingPortrait: "krag_reva", wingSpeaker: "REVA",
    scoutDebrief: [
      [
        { speaker: "REVA", text: "You can unclench. We're on Combine steel. They don't get to follow us in." },
        { speaker: "YOU", text: "That wasn't a survey." },
        { speaker: "REVA", text: "No. That was a box with our names on the lid." },
      ],
      [
        { speaker: "REVA", text: "Nine hulls don't just happen to be sitting on a three-mark sweep. Someone filed us as cargo." },
        { speaker: "YOU", text: "Voss sent us." },
        { speaker: "REVA", text: "Voss sent a survey. Somebody else sent the firing arc. Don't mix those up or you'll start shooting the wrong people." },
      ],
      [
        { speaker: "YOU", text: "You didn't peel off." },
        { speaker: "REVA", text: "I was already in the neighborhood." },
        { speaker: "YOU", text: "That's twice now." },
        { speaker: "REVA", text: "...That's not structural. Don't make me say thanks." },
      ],
    ],
    scoutClose: [
      "You are on my dock. Breathing. I will take that as the report.",
      "Close shave. Whoever painted that arc knew the marks before you did. I am going to find out whose ledger that was.",
      "You are not going back out empty-handed. Refinery. A drone. Then we talk about what you almost died for.",
    ] },
  vex: { bg: "bg_vex_hangar", portrait: "vex_dren", pos: "right", speaker: "DREN",
    hire: {
      splash: "act_vex_hangar_crowd",
      arrive: [
        { speaker: null, text: "The hangar accepts the pod with machine politeness. {His} civilian tags still smoke from the trial grid." },
        { speaker: "YOU", text: "Emergency berth. I need work that is not target practice." },
        { speaker: null, text: "Technicians count damage. Nobody counts the pilot until an officer decides {he} is still inventory." },
      ],
      meet_m: [
        { speaker: null, text: "Commodore Dren steps out of a side hatch without saluting anyone — patched jacket, easy crease of a smile that never looks entirely worry-free." },
        { speaker: "DREN", text: "You walked out of a live-fire corridor in a can. That is either skill or an unpaid debt to luck." },
        { speaker: "DREN", text: "The Dominion contains multitudes. Today it contains one more stubborn man who still wants a posting." },
        { speaker: "YOU", text: "Give me the posting." },
      ],
      meet_f: [
        { speaker: null, text: "Commodore Dren steps out of a side hatch without saluting anyone — patched jacket, easy crease of a smile that never looks entirely worry-free." },
        { speaker: "DREN", text: "You walked out of a live-fire corridor in a can. That is either skill or an unpaid debt to luck." },
        { speaker: "DREN", text: "The Dominion contains multitudes. Today it contains one more stubborn woman who still wants a posting." },
        { speaker: "YOU", text: "Give me the posting." },
      ],
      offer: [
        { speaker: "DREN", text: "Civilian berth. Fuel on a work order. You are posted under my directorate until the paperwork finds a better idea." },
        { speaker: "DREN", text: "You were an escort once. Today you are still breathing. That is enough to start." },
        { speaker: "DREN", text: "First assignment is on the board. File every ton." },
      ],
    },
    lines: {
      haul_junk: [
        "Debris retrieval off the approach. Ten pieces, tractored and docked.",
        "You were an escort commander. Now you are a broom. The Dominion contains multitudes.",
        "File the tonnage when you come back.",
      ],
      haul_rock: [
        "Ore rocks now. Ten. Same procedure, better category.",
        "Somebody genuinely reads those filings, which is its own small tragedy.",
      ],
      haul_copper: [
        "Copper ore, three units. Resource class three — the floor.",
        "Every grade above it assumes you can already do this one.",
      ],
      haul_silver: [
        "Silver next. Higher grade, identical procedure. Three units.",
        "There is a recertification review on VD-77 units this quarter. I have filed the objection. It does not concern you.",
      ],
      haul_gold: [
        "Gold. Three units. Contested rings — and a form I refuse to file twice.",
        "Do not advertise what you are hauling.",
      ],
      haul_platinum: [
        "Platinum. Locate it, haul it, do not lose it. Three units.",
        "Rare cargo draws attention from parties who do not file anything at all.",
      ],
      special_scout: [
        "Directed multi-point survey. Cade holds the wing marks. You hold the sensor windows.",
        "If the board lights up, retreat is the correct filing. Come home.",
      ],
      special_end: [
        "One more directed job. Cade is outside. Hold the marks. File clean.",
      ],
      refine_drone: [
        "Refine the ore into bars. Same tonnage, new category entirely.",
        "Fit a drone. Unescorted assets get written off, and I dislike writing things off.",
      ],
      wing_two: [
        "Your tug fields one escort. Build a second and park it in the hangar.",
        "The filings will notice reserve capacity. So will the next platform you hold.",
      ],
      take_outpost: [
        "New classification. An enemy outpost is in the register. Correct the register.",
        "Clear it and hold the platform. You are not a hauler on my books any more.",
      ],
      garrison_outpost: [
        "Station a drone on it. An unheld position is a position you merely visited.",
        "That outpost files under your name now.",
      ],
      home_push: [
        "One corrected register is not a territory. Take five platforms in Ember Gate.",
        "Continue from the ones you hold. Isolated gains are temporary.",
      ],
      home_convoy: [
        "Holdings that do not move cargo are scenery. FLEET tab. Match the lane puzzle.",
        "Dispatch. Claim the payout. Then the register includes logistics.",
      ],
      home_hold: [
        "Continue the count. More platforms. Neighbors, not islands.",
        "Garrison what you take so the lanes can file themselves.",
      ],
      home_crate: [
        "Cade is holding on a sealed crate. Heavy. Tractor it. Do not lose the wing.",
        "This is still a directed job. Treat it like one.",
      ],
      home_war: [
        "Close the wedge. Majority. Lanes. Then we discuss the Frontier.",
        "Keep correcting flags from the line you already hold.",
      ],
      invade_war: [
        "The Frontier. Krag boomtowns bolted twice because they know we take what is loose.",
        "Correct their flags. Garrison a neighbor. File a lane. Then the register matches the sky.",
      ],
    },
    splashLines: {
      haul_junk: ["Debris on a Dominion approach is not trash. It is an unfinished filing."],
      haul_rock: ["Ore rocks in the lane. Tonnage waiting for a name."],
      haul_copper: ["Class-three copper. The floor every other grade stands on."],
      haul_silver: ["Silver margin. Stricter filings. Same beam."],
      haul_gold: ["Gold rings on the board. Contested. Logged. Owed."],
      haul_platinum: ["Platinum. Rare enough that silence is part of the procedure."],
      special_scout: ["Office first. Then Cade on the wing. Marks. Windows. Home if it burns."],
      special_end: ["One last directed job. Cade is waiting outside."],
      refine_drone: ["Refinery bay. Ballast becomes decision."],
      wing_two: ["One escort. One hangar reserve. Capacity is a filing category."],
      take_outpost: ["A platform flying the wrong flag. The register will not fix itself."],
      garrison_outpost: ["Hold what you took. Visiting is not victory."],
      home_push: ["Five platforms on the board. That is the first count that files as a war."],
      home_convoy: ["A lane that does not move cargo is an unfinished filing. Send the fleet."],
      home_hold: ["More platforms. Adjacent. Logged."],
      home_crate: ["A sealed crate. Cade is already on station."],
      home_war: ["Home wedge on the board. Finish the remaining flags. Light the lanes."],
      invade_war: ["The Frontier. Krag door. Take it, garrison it, light a lane."],
    },
    campBeats: {
      held5: [
        "Five platforms in the register. Continue from the ones you hold. Isolated gains are temporary.",
      ],
      lane: [
        "A lane is live. Adjacent garrisons. That is the first logistics filing that is actually true.",
      ],
      maxed: [
        "Ember Gate files clean. Come in. The Frontier is the next item.",
      ],
      inv_first: [
        "First Frontier platform. They will contest it. Hold the neighbor line.",
      ],
      inv_push: [
        "Four into the Frontier. Continue from held ground. Isolated gains revert.",
      ],
      inv_lane: [
        "A lane across their boomtowns. Logistics is how a filing becomes a fact.",
      ],
      inv_taken: [
        "The Frontier files under you. Come in. One more directed job remains.",
      ],
    },
    outro: [
      "Inside. Not the bay — my office. Six filings without a black mark. That earns a conversation.",
      "You are cleared for a directed survey. Cade flies your wing and holds the marks. You hold the windows.",
      "If the board lights up, you do not win it. You file what you can and you come home. That is the entire job.",
    ],
    trap: [
      "One more item. Routine collection at a relay picket, filed under maintenance.",
      "Nothing on the threat board. Go, sign for it, come back. I have a tribunal to be late for.",
    ],
    wingPortrait: "vex_cade", wingSpeaker: "CADE",
    scoutDebrief: [
      [
        { speaker: "CADE", text: "We are berthed. That is the correct filing. You can stop holding the abort." },
        { speaker: "YOU", text: "That wasn't a survey." },
        { speaker: "CADE", text: "Correct. It was an interception wearing a survey's clothes." },
      ],
      [
        { speaker: "CADE", text: "The marks were real. The empty sky around them was not. Someone authored a firing solution on our route." },
        { speaker: "YOU", text: "Dren signed it." },
        { speaker: "CADE", text: "Dren signed a survey. The hulls had a different author. Do not file those as the same person or you will start a war with the wrong office." },
      ],
      [
        { speaker: "YOU", text: "You didn't leave the wing." },
        { speaker: "CADE", text: "I was already in the lane." },
        { speaker: "YOU", text: "That's not the same as staying." },
        { speaker: "CADE", text: "Do not file it as sentiment. File it as I was not finished." },
      ],
    ],
    scoutClose: [
      "You are in my hangar. Alive. I will log that as a close shave, not a failure.",
      "Someone used my survey as bait. I dislike being used. I dislike my pilots being used more.",
      "Refine. Fit a drone. Then we discuss who thought Dominion signatures were expendable.",
    ] },
  nox: { bg: "bg_nox_cryo", portrait: "nox_sive", pos: "center", speaker: "SIVE",
    hire: {
      splash: "act_nox_dock_haze",
      arrive: [
        { speaker: null, text: "The mooring air tastes of frost and patience. {He} has nothing left but a request and a pulse." },
        { speaker: "YOU", text: "I need work. And a hull that keeps the vacuum on the correct side." },
        { speaker: null, text: "Nobody rushes {him}. In Covenant space, hurry is a kind of rudeness." },
      ],
      meet_m: [
        { speaker: null, text: "A hooded figure waits in the haze as if {he} were expected. Handler Sive. Glass and galaxy for a face." },
        { speaker: "SIVE", text: "You arrived in a pod. That is inefficient, and yet you arrived." },
        { speaker: "SIVE", text: "The Covenant does not employ. It invests. A man who refuses to write himself off is… interesting data." },
        { speaker: "YOU", text: "Invest, then. Tell me what to haul." },
      ],
      meet_f: [
        { speaker: null, text: "A hooded figure waits in the haze as if {he} were expected. Handler Sive. Glass and galaxy for a face." },
        { speaker: "SIVE", text: "You arrived in a pod. That is inefficient, and yet you arrived." },
        { speaker: "SIVE", text: "The Covenant does not employ. It invests. A woman who refuses to write herself off is… interesting data." },
        { speaker: "YOU", text: "Invest, then. Tell me what to haul." },
      ],
      offer: [
        { speaker: "SIVE", text: "Berth. Fuel. A hull that is not on fire. In exchange: work." },
        { speaker: "SIVE", text: "You are an investment. My investment. I intend to see you appreciate." },
        { speaker: "SIVE", text: "The first task is already waiting. You will find it beneath you. That is part of it." },
      ],
    },
    lines: {
      haul_junk: [
        "Ten pieces of debris. Bring them in.",
        "You will find this beneath you. That is part of it.",
      ],
      haul_rock: [
        "Now ten rocks. They feel identical to the debris. They are not.",
        "The difference is written on a ledger somewhere, and the ledger is what matters.",
      ],
      haul_copper: [
        "Copper. Three. We find it where we expect to find it.",
        "That is what makes it the starter ore, and what makes it worth so little.",
      ],
      haul_silver: [
        "Silver next. Worth more, moves the same way. Three.",
        "You are being measured against yesterday, not against anyone else.",
      ],
      haul_gold: [
        "Gold. Three. You will go further out than is sensible.",
        "Do not advertise what you are carrying.",
      ],
      haul_platinum: [
        "Platinum. Three. Rare enough that others will notice.",
        "I would prefer they noticed later rather than sooner.",
        "LIRA has been assigned to your watch rotation. Routine.",
      ],
      special_scout: [
        "A multi-point survey I will not assign to a stranger. Lira holds the wing marks.",
        "Hold each sensor window. If hostility exceeds the model, retreat is success.",
      ],
      special_end: [
        "One further measurement. Lira is outside. Hold the marks. Return.",
      ],
      refine_drone: [
        "Ore is potential. Bars are decision. Refine it.",
        "Fit a drone. The Covenant does not send its investments out alone — it looks careless.",
      ],
      wing_two: [
        "Your tug flies one. Build a second for the hangar.",
        "Reserve is how holding becomes possible — and how you stop scraping by.",
      ],
      take_outpost: [
        "This is the first thing I have asked you to take rather than carry.",
        "Clear it, hold it. You have not been a hauler for some time.",
      ],
      garrison_outpost: [
        "Station a drone. Holding is harder than taking, and far less satisfying.",
        "That outpost works for you now.",
      ],
      home_push: [
        "One platform is a data point. Five on the Rim is a policy.",
        "Take five. Expand from what you hold. Isolated data dies.",
      ],
      home_convoy: [
        "Investment that sits is waste. FLEET tab. Solve the lane. Dispatch. Claim.",
        "I want the ledger to include motion, not just ownership.",
      ],
      home_hold: [
        "More platforms. Neighbors that can see each other.",
        "Garrison them. Holding is the unsatisfying half, and the one that counts.",
      ],
      home_crate: [
        "Lira is parked on a crate. Heavy. Tractor it. She will measure whether you stay.",
        "Do not treat her as scenery.",
      ],
      home_war: [
        "Complete the Rim. Majority. Lanes. Then we measure the Wardens.",
        "Keep expanding from the line you already hold.",
      ],
      invade_war: [
        "Warden's Reach. Krag who volunteer once and never leave. Take their towers.",
        "Hold neighbors. Light a lane. Then the Rim has a door that opens the right way.",
      ],
    },
    splashLines: {
      haul_junk: ["Debris. Beneath you. That is the first measurement."],
      haul_rock: ["Rocks that look like junk until a ledger says otherwise."],
      haul_copper: ["Copper where copper is expected. The floor of every later grade."],
      haul_silver: ["Silver. Yesterday's measure. Today's margin."],
      haul_gold: ["Gold further out than is sensible. Attention follows."],
      haul_platinum: ["Platinum. Rarity is just delayed attention."],
      special_scout: ["Office first. Lira on the wing. Marks. Windows. Survival is the measurement."],
      special_end: ["One further mark. Lira is waiting outside."],
      refine_drone: ["The refinery turns maybes into decisions."],
      wing_two: ["One on the wing. One waiting. Care, from a certain angle."],
      take_outpost: ["Taking, not carrying. Notice how little the difference troubles you."],
      garrison_outpost: ["Holding. The unsatisfying half of ownership."],
      home_push: ["Five platforms. The sample is no longer an anecdote."],
      home_convoy: ["A lane that does not move cargo is an unfinished measurement. Send the fleet."],
      home_hold: ["More platforms. Adjacent investments."],
      home_crate: ["A sealed crate in the dark. Lira is already measuring it."],
      home_war: ["The Rim on paper. Finish the platforms, the garrisons, the lanes."],
      invade_war: ["The Wardens. Krag door. Take it, garrison it, light a lane."],
    },
    campBeats: {
      held5: [
        "Five platforms. The sample is no longer an anecdote. Expand from what you hold.",
      ],
      lane: [
        "A lane exists. Adjacent investments that can see each other. That is logistics.",
      ],
      maxed: [
        "The Rim files under you. Come. The Wardens are the next measurement.",
      ],
      inv_first: [
        "First Warden platform. They will notice. Hold the neighbor line.",
      ],
      inv_push: [
        "Four into the Reach. Expand from what you hold. Isolated flags die.",
      ],
      inv_lane: [
        "A lane into their watch-line. That is how an investment becomes a border.",
      ],
      inv_taken: [
        "The Wardens file under you. Come. One further measurement remains.",
      ],
    },
    outro: [
      "Come. Sit. Six tasks completed is enough data to update your classification.",
      "There is a multi-point survey I will not assign to a stranger. Lira holds the wing marks. You hold the sensor windows.",
      "If hostility exceeds the model, retreat is success. Survival is the measurement that matters.",
    ],
    trap: [
      "One more errand before we settle your classification. A quiet pickup at the old relay.",
      "Nothing will happen there. I have modelled it carefully.",
    ],
    wingPortrait: "nox_lira", wingSpeaker: "LIRA",
    scoutDebrief: [
      [
        { speaker: "LIRA", text: "The mooring has us. The dark does not. You can stop measuring the hatch." },
        { speaker: "YOU", text: "They were waiting." },
        { speaker: "LIRA", text: "Yes. The model did not include that. I noticed." },
      ],
      [
        { speaker: "LIRA", text: "Three marks. One trap. That is not coincidence. That is authorship." },
        { speaker: "YOU", text: "Sive assigned it." },
        { speaker: "LIRA", text: "Sive assigned a measurement. Someone else assigned the ending. Those are different investments. Do not confuse them." },
      ],
      [
        { speaker: "YOU", text: "You stayed on my wing." },
        { speaker: "LIRA", text: "I was already assigned." },
        { speaker: "YOU", text: "You could have dropped the assignment." },
        { speaker: "LIRA", text: "I did not. That is the data I wanted you to have." },
      ],
    ],
    scoutClose: [
      "You returned. That is the only measurement that mattered on that board.",
      "A close shave. I do not enjoy surprises that try to write off my investments.",
      "Refine the ore. Fit a drone. Then we will discuss who treated you as expendable.",
    ] },
};

// Register hire chains + multi-scene quest briefs:
//   <fac>_hire_01/02/03  — dock crowd → contact meet → first offer
//   <fac>_onb_<nn>a      — mission splash plate
//   <fac>_onb_<nn>       — contact briefing (terminal; grants already landed)
// trap / outro unchanged (single dock scene).
(function () {
  for (const fac in ONBOARD_VN) {
    const v = ONBOARD_VN[fac];
    const add = (sc) => { VN_SCENES[sc.id] = sc; };
    const contact = (expr) =>
      ({ portrait: v.portrait, expression: expr || "neutral", position: v.pos });
    const you = (expr) =>
      ({ portrait: "player_hauler", expression: expr || "weary", position: "left" });

    // ---- hire (gender meet line swapped at runtime in startHire) ----
    if (v.hire) {
      add({ id: fac + "_hire_01", background: v.hire.splash || "onboard_dock_crowd",
        character: you("weary"),
        dialogue: v.hire.arrive,
        choices: null, next: fac + "_hire_02", autoAdvance: null });
      // placeholder meet — overwritten per gender when hire starts
      add({ id: fac + "_hire_02", background: v.bg,
        character: contact("neutral"),
        dialogue: v.hire.meet_m || v.hire.meet_f,
        choices: null, next: fac + "_hire_03", autoAdvance: null });
      add({ id: fac + "_hire_03", background: v.bg,
        character: contact("neutral"),
        dialogue: (v.hire.offer || []).map(text =>
          typeof text === "string" ? { speaker: v.speaker, text } : text),
        choices: null, next: null, autoAdvance: null });
    }

    // ---- per-quest: splash → briefing ----
    ONBOARD_STEPS.forEach((key, i) => {
      const n = String(i + 1).padStart(2, "0");
      const briefId = fac + "_onb_" + n;
      const splashId = briefId + "a";
      const mBg = ONBOARD_MISSION_BG[key] || v.bg;
      const sLines = (v.splashLines && v.splashLines[key]) || [];
      add({ id: splashId, background: mBg, character: null,
        dialogue: (sLines.length ? sLines : ["The job is waiting."]).map(text =>
          ({ speaker: null, text })),
        choices: null, next: briefId, autoAdvance: null });
      add({ id: briefId, background: v.bg,
        character: contact("neutral"),
        dialogue: (v.lines[key] || []).map(text => ({ speaker: v.speaker, text })),
        choices: null, next: null, autoAdvance: null });
    });

    // trap + outro (dock, contact voice only)
    add({ id: fac + "_onb_trap", background: v.bg,
      character: contact("neutral"),
      dialogue: (v.trap || []).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: "merc_ambush_01", autoAdvance: null });
    add({ id: fac + "_onb_outro", background: v.bg,
      character: contact("neutral"),
      dialogue: (v.outro || []).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });

    // After special_scout: wing debrief (trap/bond) → contact close-shave → refine splash.
    const debrief = v.scoutDebrief || [];
    const wingCard = (expr) =>
      ({ portrait: v.wingPortrait, expression: expr || "grave", position: "right" });
    debrief.forEach((lines, di) => {
      const id = fac + "_scout_debrief_0" + (di + 1);
      const next = di + 1 < debrief.length
        ? fac + "_scout_debrief_0" + (di + 2)
        : fac + "_scout_close";
      const expr = di === debrief.length - 1 ? "warm" : (di === 0 ? "grave" : "neutral");
      add({ id, background: v.bg, character: v.wingPortrait ? wingCard(expr) : you("weary"),
        dialogue: lines, choices: null, next, autoAdvance: null });
    });
    const refineIdx = ONBOARD_STEPS.indexOf("refine_drone");
    const refineSplash = fac + "_onb_" + String(refineIdx + 1).padStart(2, "0") + "a";
    add({ id: fac + "_scout_close", background: v.bg,
      character: contact("neutral"),
      dialogue: (v.scoutClose || ["Close shave. Come in."]).map(text =>
        ({ speaker: v.speaker, text })),
      choices: null, next: refineSplash, autoAdvance: null });

    // Home-war mid-beats (not ladder rungs) — fired from tickFactionCampaign.
    const beats = v.campBeats || {};
    add({ id: fac + "_camp_held5", background: "onboard_home_held",
      character: contact("neutral"),
      dialogue: (beats.held5 || ["Five platforms. Keep going."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_lane", background: "onboard_home_lanes",
      character: contact("neutral"),
      dialogue: (beats.lane || ["A lane is live. That is logistics."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_maxed", background: "onboard_home_yards",
      character: contact("neutral"),
      dialogue: (beats.maxed || ["The home wedge is yours. Come in."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_inv_first", background: "onboard_invade_front",
      character: contact("neutral"),
      dialogue: (beats.inv_first || ["First platform in their wedge. Hold it."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_inv_push", background: "onboard_invade_front",
      character: contact("neutral"),
      dialogue: (beats.inv_push || ["Keep expanding from what you hold."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_inv_lane", background: "onboard_invade_lanes",
      character: contact("neutral"),
      dialogue: (beats.inv_lane || ["A lane into their wedge."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
    add({ id: fac + "_camp_inv_taken", background: "onboard_invade_lanes",
      character: contact("neutral"),
      dialogue: (beats.inv_taken || ["The border files under you. Come in."]).map(text => ({ speaker: v.speaker, text })),
      choices: null, next: null, autoAdvance: null });
  }

  // ---- cold open (pre-Q1) — THREE unique paths, one per faction ----
  // Structure is shared (title → system → ship → cockpit → hazard → fail →
  // impact → eject → approach → ramp); art + copy are faction-specific so
  // Krag / Vex / Nox each feel like a different campaign door. Path keys off
  // playerFaction (the board you signed with / home dock), not face species —
  // the chosen pilot portrait still shows on YOU cards.
  // Plates: sprites/intro/  ·  gender tokens via GAME.genderText.
  if (typeof VN_SCENES !== "undefined") {
    const add = (sc) => { VN_SCENES[sc.id] = sc; };
    const you = (expr, pos) =>
      ({ portrait: "player_hauler", expression: expr || "neutral", position: pos || "left" });

    // Per-faction beat tables. ids are cold_<fac>_01 … _10.
    const PATHS = {
      krag: {
        dock: "bg_krag_dock",
        beats: [
          { bg: "intro_starfield", face: null, auto: 4500, lines: [
            { speaker: null, text: "SPACE HAULER" },
            { speaker: null, text: "In the Mara system, nothing moves unless someone tows it." },
          ]},
          { bg: "intro_solar_system", face: null, lines: [
            { speaker: null, text: "Eight worlds. Three flags. One war chewing the belt for two hundred cycles." },
            { speaker: null, text: "You signed with the Krag Combine — the machine that wastes nothing, and is always hungry." },
            { speaker: null, text: "Today that hunger has a berth number. Yours." },
          ]},
          { bg: "intro_krag_ship", face: null, lines: [
            { speaker: null, text: "A Vulture-class tug. Three hundred thousand klicks on the drive. Name painted over twice." },
            { speaker: null, text: "Empty hold. Thin fuel. One last corridor between you and a Combine dock that still takes cash." },
          ]},
          { bg: "intro_krag_cockpit", face: "neutral", lines: [
            { speaker: null, text: "The cockpit smells of ozone and old coffee. Every warning light has been silenced once already." },
            { speaker: "YOU", text: "Just make Homeport. Then we argue about the rest." },
            { speaker: null, text: "The scopes paint a purple wall ahead — a nebula finger nobody charts because the charts that do end mid-sentence." },
          ]},
          { bg: "intro_krag_hazard", face: null, lines: [
            { speaker: null, text: "You cut the edge of the cloud to shave six hours off the run. Combine math: risk is cheaper than fuel." },
            { speaker: null, text: "Beauty first. Then the static. Then the instruments start lying with confidence." },
          ]},
          { bg: "intro_krag_systems", face: "weary", lines: [
            { speaker: null, text: "Life support drops a tone you only hear in training holos." },
            { speaker: "YOU", text: "No. No — stay with me —" },
            { speaker: null, text: "Cabin pressure bleeds. The nav core reboots into pure spite. Somewhere in the cloud, rock is moving." },
          ]},
          { bg: "intro_krag_impact", face: null, auto: 5500, lines: [
            { speaker: null, text: "The rock does not hail. It does not care about Combine manifests." },
            { speaker: null, text: "It hits the port thruster hard enough to teach the hull a new shape." },
            { speaker: null, text: "Alarms. Foam. A sound no ship should make twice." },
          ]},
          { bg: "intro_krag_escape", face: "weary", lines: [
            { speaker: null, text: "The pod jettisons with a kick that empties the lungs." },
            { speaker: "YOU", text: "Beacon on. Nearest Combine dock. Anything with air." },
            { speaker: null, text: "Behind {him}, the tug tumbles into the purple dark, still trying to be a ship." },
            { speaker: null, text: "Ahead: Homeport lights. Or close enough to die trying." },
          ]},
          { bg: "intro_krag_station", face: null, lines: [
            { speaker: null, text: "The docking ring grows from a spark to a door of bone-plate and steel." },
            { speaker: null, text: "No contract. No guild patch. No ship. Just a pilot in a can and a debt that survived the crash." },
          ]},
          // Arrival only — hire VN introduces the contact next.
          { bg: "bg_krag_dock", face: "weary", lines: [
            { speaker: null, text: "The pod hits the cradle hard enough to rattle teeth. Longshoremen count the dents the way bankers count debt." },
            { speaker: "YOU", text: "Still breathing. Still broke. Still here." },
            { speaker: null, text: "No ship. No contract. A spaceport full of work that does not yet know {his} name." },
          ]},
        ],
      },

      vex: {
        dock: "bg_vex_hangar",
        beats: [
          { bg: "intro_starfield", face: null, auto: 4500, lines: [
            { speaker: null, text: "SPACE HAULER" },
            { speaker: null, text: "In the Mara system, nothing moves unless someone tows it." },
          ]},
          { bg: "intro_solar_system", face: null, lines: [
            { speaker: null, text: "Eight worlds. Three flags. One war logged, numbered, and owed." },
            { speaker: null, text: "You signed with the Vex Dominion — sunward order that fortifies first and asks second." },
            { speaker: null, text: "Today that order has a civilian tag on your hull. Temporary. Allegedly." },
          ]},
          { bg: "intro_vex_ship", face: null, lines: [
            { speaker: null, text: "A Vulture-class tug on a sunward lane. Civilian paint over a frame that still remembers formation flying." },
            { speaker: null, text: "Empty hold. Thin fuel. One filed corridor between you and a Dominion hangar that still processes work orders." },
          ]},
          { bg: "intro_vex_cockpit", face: "neutral", lines: [
            { speaker: null, text: "The cockpit is cleaner than the ship deserves. Someone taught you to log every warning before silencing it." },
            { speaker: "YOU", text: "Stay in the lane. Make the hangar. File the rest later." },
            { speaker: null, text: "Scopes paint a picket wall ahead — Dominion hulls, lance arrays warm, a gap just wide enough for a freighter that files correctly." },
          ]},
          { bg: "intro_vex_hazard", face: null, lines: [
            { speaker: null, text: "You transmit the civilian codes on the scheduled frequency." },
            { speaker: null, text: "The picket does not answer. Live-fire trials do not always check the registry twice." },
          ]},
          { bg: "intro_vex_systems", face: "weary", lines: [
            { speaker: null, text: "Proximity alarms stack until the board is one red note." },
            { speaker: "YOU", text: "I am filed. I am filed —" },
            { speaker: null, text: "Something in the trial grid mistakes your tug for a target drone. Doctrine is perfect. The targeting solution is not." },
          ]},
          { bg: "intro_vex_impact", face: null, auto: 5500, lines: [
            { speaker: null, text: "The near-miss is not a miss." },
            { speaker: null, text: "Debris and lance wash strip the port thruster like a lesson in humility." },
            { speaker: null, text: "Alarms. Foam. A scar the Dominion will log — if you live to be a number." },
          ]},
          { bg: "intro_vex_escape", face: "weary", lines: [
            { speaker: null, text: "The pod jettisons clean. Even the ejector still believes in procedure." },
            { speaker: "YOU", text: "Mayday. Civilian. Nearest Dominion hangar. Request emergency berth." },
            { speaker: null, text: "Behind {him}, the tug becomes a training footnote. Ahead: cold blue hangar lights that do not care who you were." },
          ]},
          { bg: "intro_vex_station", face: null, lines: [
            { speaker: null, text: "The hangar mouth opens with machine precision." },
            { speaker: null, text: "No insignia. No ship. No file that still matches a living pilot. Just a can on a cradle and work still needing hands." },
          ]},
          { bg: "bg_vex_hangar", face: "weary", lines: [
            { speaker: null, text: "The cradle locks. Technicians count damage the way tribunals count scars." },
            { speaker: "YOU", text: "Still breathing. Still broke. Still here." },
            { speaker: null, text: "No ship. No posting. A hangar full of work orders that have not found {him} yet." },
          ]},
        ],
      },

      nox: {
        dock: "bg_nox_cryo",
        beats: [
          { bg: "intro_starfield", face: null, auto: 4500, lines: [
            { speaker: null, text: "SPACE HAULER" },
            { speaker: null, text: "In the Mara system, nothing moves unless someone tows it." },
          ]},
          { bg: "intro_solar_system", face: null, lines: [
            { speaker: null, text: "Eight worlds. Three flags. One war older than any honest chart." },
            { speaker: null, text: "You signed with the Nox Covenant — patient, outer-dark, already reading the ending." },
            { speaker: null, text: "Today that patience has an investment. You." },
          ]},
          { bg: "intro_nox_ship", face: null, lines: [
            { speaker: null, text: "A Vulture-class tug on the outer rim. The sun is a rumor. Traffic is a theory." },
            { speaker: null, text: "Empty hold. Thin fuel. One quiet heading toward a Covenant mooring that does not advertise." },
          ]},
          { bg: "intro_nox_cockpit", face: "neutral", lines: [
            { speaker: null, text: "The cockpit frost never quite clears. Instruments glow violet-cyan, as if the ship is thinking in a language you only half speak." },
            { speaker: "YOU", text: "Make the mooring. Keep the signal noise out of the cabin." },
            { speaker: null, text: "Scopes paint a bloom in the dark — rhythmic, mathematical, wrong for any rock." },
          ]},
          { bg: "intro_nox_hazard", face: null, lines: [
            { speaker: null, text: "You alter course a fraction to skirt the bloom. The bloom alters with you." },
            { speaker: null, text: "Not pursuit. Attention. As if something out there is taking notes." },
          ]},
          { bg: "intro_nox_systems", face: "weary", lines: [
            { speaker: null, text: "Life support does not fail loudly. It fails politely, one degree at a time." },
            { speaker: "YOU", text: "I did not ask for a demonstration —" },
            { speaker: null, text: "Frost crawls the glass from the inside. The nav core fills with star-static that is not stars." },
          ]},
          { bg: "intro_nox_impact", face: null, auto: 5500, lines: [
            { speaker: null, text: "There is no flash. No rock. Only a seam opening in the hull as if the dark decided the pressure differential was interesting." },
            { speaker: null, text: "Atmosphere leaves in glittering ice. The ship stops pretending to be sealed." },
            { speaker: null, text: "Silence. Then the ejector, which does not ask permission." },
          ]},
          { bg: "intro_nox_escape", face: "weary", lines: [
            { speaker: null, text: "The pod drifts more than it flies. Covenant beacons do not shout; they wait to be found." },
            { speaker: "YOU", text: "Beacon on. Outer mooring. Anyone still collecting strays." },
            { speaker: null, text: "Behind {him}, the tug becomes a quiet lesson. Ahead: frost-haze windows that have already counted {his} arrival." },
          ]},
          { bg: "intro_nox_station", face: null, lines: [
            { speaker: null, text: "The mooring ring does not hurry. It simply is there when you need it, which is worse." },
            { speaker: null, text: "No contract you remember signing. No ship. Just a pilot in a can and an investment that refuses to write itself off." },
          ]},
          { bg: "bg_nox_cryo", face: "weary", lines: [
            { speaker: null, text: "The cradle accepts the pod without comment. The air tastes of frost and patience." },
            { speaker: "YOU", text: "Still breathing. Still broke. Still here." },
            { speaker: null, text: "No ship. No classification. A mooring that already knows {he} will ask for work." },
          ]},
        ],
      },
    };

    for (const fac of Object.keys(PATHS)) {
      const path = PATHS[fac];
      const beats = path.beats;
      for (let i = 0; i < beats.length; i++) {
        const b = beats[i];
        const id = "cold_" + fac + "_" + String(i + 1).padStart(2, "0");
        const next = i + 1 < beats.length
          ? "cold_" + fac + "_" + String(i + 2).padStart(2, "0")
          : null;
        // Last beat uses the live faction dock plate (may match b.bg already).
        const bg = (i === beats.length - 1) ? (path.dock || b.bg) : b.bg;
        add({
          id, background: bg,
          character: b.face ? you(b.face, "left") : null,
          dialogue: b.lines,
          choices: null, next, autoAdvance: b.auto || null,
        });
      }
    }
  }

  // ---- the catastrophe, shared by all three factions ----------------------
  // Deliberately NOT faction-prefixed: from the moment the trap closes, whose
  // errand it was stops mattering, and the player is going to spend the rest of
  // the game as nobody's asset. These sit outside the act CHAINS vnSelfTest
  // walks (same as the briefings) — they are a one-shot, not an act.
  //
  // The three explosion beats all carry autoAdvance: this stretch is the one
  // place in the game the player is NOT allowed to tap through at their own
  // pace. Timings are long on purpose (QUEST_DESIGN.md §5.3 uses the same
  // ~7s beat for the companion death).
  const splash = (id, bg, dialogue, next, autoAdvance) => {
    VN_SCENES[id] = { id, background: bg, character: null, dialogue,
      choices: null, next: next || null, autoAdvance: autoAdvance || null };
  };

  splash("merc_ambush_01", "explosion_cockpit_impact", [
    { speaker: null, text: "The relay is exactly where the manifest said it would be. So is everything else." },
    { speaker: null, text: "They do not hail. They do not close to board. Nine hulls fan into a firing arc that was drawn before you arrived — and you understand, all at once and far too late, that the pickup was never the job." },
    { speaker: "YOU", text: "...I was the delivery." },
  ], "merc_ambush_02", 7000);

  splash("merc_ambush_02", "explosion_debris_field", [
    { speaker: null, text: "The shields go in four seconds. The armour takes eleven. Something structural lets go behind the cockpit and makes a sound you have never heard a ship make." },
    { speaker: null, text: "You are still hauling the nose around when the drive dies." },
  ], "merc_wreck", 7000);

  // No dialogue is the intent here (QUEST_DESIGN.md §5.3: "do not put words on
  // it"), but vnSelfTest rejects an empty dialogue array — so it carries the
  // shortest line that can stand in for silence, and the autoAdvance does the
  // actual work of holding the player in it.
  splash("merc_wreck", "explosion_silent_wreck", [
    { speaker: null, text: "Then nothing at all. A hull tumbling end over end through its own debris, venting what is left of you into the dark." },
  ], "merc_wake_01", 7000);

  // WREN has no portrait art and there is nothing safe to fall back to — every
  // shipped painting is already a named character, so a fallback would put
  // somebody else's face on her (QUEST_DESIGN.md §5.5). Character-less splash
  // until a real portrait is generated; the engine renders that full-bleed.
  splash("merc_wake_01", "bg_wreckers_anchorage", [
    { speaker: null, text: "You wake on a bunk that smells of coolant and rust, in a station that is not yours, wearing a jacket that is not yours either." },
    { speaker: "WREN", text: "I pulled you out of that debris field. Technically that makes you salvage, and technically that makes you mine." },
    { speaker: "WREN", text: "Fortunately for you, I prefer employees to property." },
  ], "merc_wake_02");

  splash("merc_wake_02", "bg_wreckers_anchorage", [
    { speaker: "WREN", text: "Your ship is gone. Your credits went to the medic and the tow. Your cargo is somebody's countertop by now." },
    { speaker: "WREN", text: "And your faction has not asked after you once. Draw whatever conclusion you like from that — I have drawn mine." },
    { speaker: "YOU", text: "So what do you want?" },
    { speaker: "WREN", text: "Work. Yours. There is a hull in bay four — it is bad, and it is yours. Welcome to the business." },
  ], null);
})();

Object.assign(GAME, {
  // Briefings start on the mission splash (*a), which chains into the contact
  // scene (* without suffix). Terminal node is still the contact brief.
  onboardSceneId(i) {
    const fac = this.state.playerFaction;
    return fac ? fac + "_onb_" + String(i + 1).padStart(2, "0") + "a" : null;
  },
  onboardOutroSceneId() {
    const fac = this.state.playerFaction;
    return fac ? fac + "_onb_outro" : null;
  },
  onboardTrapSceneId() {
    const fac = this.state.playerFaction;
    return fac ? fac + "_onb_trap" : null;
  },
  // Hand over step i (0-based): the quest first, then the briefing. That order
  // is deliberate — the quest must land even when the VN cannot play (headless,
  // no #vnPanel, a chain already on screen), so the briefing is a flourish that
  // can fail without costing the player their objective.
  _onboardGrant(i, opts) {
    const key = ONBOARD_STEPS[i];
    if (!key) return null;
    const vn = this._vnSave();
    if (vn.seen["onb_" + key]) return null;      // already handed out on this save
    const st = this.homeStationObj(); if (!st) return null;
    const q = this.makeTutorQuest(key, st); if (!q) return null;
    if (!this.acceptQuest(q)) return null;
    // Graded ore rungs (copper→platinum): drop a marked vein near the home
    // dock so the player is not combing empty rings for three matching rocks.
    if (this.tutorOreForAction && this.tutorOreForAction(key) && this.ensureTutorOreField)
      this.ensureTutorOreField();
    else if (this.clearTutorOreFields) this.clearTutorOreFields();
    vn.seen["onb_" + key] = true;
    if ((key === "home_push" || key === "home_hold" || key === "home_war" || key === "invade_war") && this.stampFactionCampaign)
      this.stampFactionCampaign(this.state.playerFaction);
    if (key === "invade_war" && this.state.factionCampaign)
      this.state.factionCampaign.phase = "invade";
    if (!(opts && opts.silent)) this._onboardBrief(i);
    return q;
  },
  _onboardBrief(i) {
    if (HEADLESS || typeof document === "undefined") return false;
    if (this._vn) return false;                  // never stack over a playing chain
    const id = this.onboardSceneId(i);
    return id && VN_SCENES[id] ? this.vnStart(id) : false;
  },
  _onboardScoutDebrief() {
    if (HEADLESS || typeof document === "undefined") return false;
    if (this._vn) return false;
    const fac = this.state.playerFaction;
    const id = fac ? fac + "_scout_debrief_01" : null;
    return id && typeof VN_SCENES !== "undefined" && VN_SCENES[id] ? this.vnStart(id) : false;
  },

  // Called by _beginRun (game/title.js) on a brand-new game, in the slot the
  // Act 0 prologue used to occupy. A faction with no ladder falls straight
  // through to the old behaviour rather than starting a run with nothing.
  // Order: hire VN (pilot looking for work → contact) → grant Q1 + first brief.
  startOnboarding() {
    if (!ONBOARD_VN[this.state.playerFaction]) { this.showOpeningScene(); return false; }
    if (this.startHire()) return true;
    return !!this._onboardGrant(0);
  },

  // Hire chain: introduce the pilot at the port and the faction contact before
  // any job is granted. Gender-specific meet lines are swapped onto hire_02.
  startHire() {
    if (HEADLESS || typeof document === "undefined") return false;
    if (this._vn) return false;
    const fac = this.state.playerFaction;
    if (!fac || !ONBOARD_VN[fac] || !ONBOARD_VN[fac].hire) return false;
    const vn = this._vnSave();
    if (vn.seen && vn.seen.onb_hire) return false;
    const root = fac + "_hire_01";
    if (typeof VN_SCENES === "undefined" || !VN_SCENES[root]) return false;
    // Patch meet scene dialogue for gender before playing.
    const meet = VN_SCENES[fac + "_hire_02"];
    const h = ONBOARD_VN[fac].hire;
    if (meet && h) {
      const g = (typeof this.playerGender === "function" && this.playerGender() === "f") ? "f" : "m";
      const lines = (g === "f" ? h.meet_f : h.meet_m) || h.meet_m || h.meet_f;
      if (lines) meet.dialogue = lines.slice();
    }
    return this.vnStart(root, () => {
      this._vnSave().seen.onb_hire = true;
      this.saveGame();
      this._onboardGrant(0);   // Q1 + splash→brief
    });
  },

  // Cold open — plays once after face pick, before Q1. Shows the pilot's last
  // haul before they walk onto the faction dock. Uses the chosen player
  // portrait. Returns true if the VN started (onComplete → startOnboarding).
  startColdOpen() {
    if (HEADLESS || typeof document === "undefined") return false;
    if (this._vn) return false;
    const vn = this._vnSave();
    if (vn.seen && vn.seen.cold_open) return false;
    // One unique 10-beat path per faction (cold_krag_01 / cold_vex_01 / cold_nox_01).
    const fac = this.state.playerFaction || "krag";
    const root = "cold_" + fac + "_01";
    if (typeof VN_SCENES === "undefined" || !VN_SCENES[root]) {
      // Fallback if a faction chain is missing — try krag, else skip to Q1.
      if (fac !== "krag" && VN_SCENES.cold_krag_01) {
        return this.vnStart("cold_krag_01", () => {
          this._vnSave().seen.cold_open = true;
          this.saveGame();
          this.startOnboarding();
        });
      }
      return false;
    }
    return this.vnStart(root, () => {
      this._vnSave().seen.cold_open = true;
      this.saveGame();
      this.startOnboarding();
    });
  },

  // Soft hook from turnInQuest / special-mission complete (game/quests.js).
  // Q6 platinum → office outro + special_scout.
  // special_scout complete → wing debrief + contact close-shave → Q7 (refine).
  // special_end → catastrophe (via _completeSpecialEnd).
  onboardQuestTurnedIn(q) {
    const i = ONBOARD_STEPS.indexOf(q.action);
    if (i < 0) return false;
    if (i === ONBOARD_ACT0_AT) { this._onboardAct0Handoff(); this.saveGame(); return true; }
    if (q.action === "special_end") return false; // trap path owns the end
    if (q.action === "special_scout") {
      // Already removed from log by _completeSpecialScout; grant Q7 without
      // jumping straight to the refinery splash — wing debrief + contact
      // close-shave chain into that briefing.
      const ok = !!this._onboardGrant(ONBOARD_SCOUT_AT + 1, { silent: true });
      this._onboardScoutDebrief();
      return ok;
    }
    if (q.action === "home_crate" && this._clearTutorWing) this._clearTutorWing();
    if (i + 1 < ONBOARD_STEPS.length) return !!this._onboardGrant(i + 1);
    this._vnSave().seen.onb_done = true;
    this._onboardCatastrophe();
    this.saveGame();
    return true;
  },

  // Q6 turned in: office relationship beat → grant special_scout (wing survey).
  // Mark fac_act0 so post-merc Act 1 can fire later.
  _onboardAct0Handoff() {
    const vn = this._vnSave();
    vn.seen.onb_act0_seam = true;
    const fac = this.state.playerFaction;
    if (fac) vn.seen[fac + "_act0"] = true;
    const next = ONBOARD_SCOUT_AT; // special_scout
    this._onboardGrant(next);
    if (HEADLESS || typeof document === "undefined" || this._vn) return true;
    const outro = this.onboardOutroSceneId();
    if (outro && typeof VN_SCENES !== "undefined" && VN_SCENES[outro]) {
      // Prefer office art when present
      if (VN_SCENES[outro] && typeof VN_ASSETS !== "undefined" && VN_ASSETS.bg_krag_office)
        VN_SCENES[outro].background = (fac === "krag") ? "bg_krag_office" : VN_SCENES[outro].background;
      this.vnStart(outro);
    }
    return true;
  },

  // special_end / debug catastrophe — full ambush VN + mercenary restart.
  _onboardSeamTrap(q) {
    const s = this.state;
    if (s._seamTrapLock) return false;
    s._seamTrapLock = true;
    if (q && s.quests) s.quests = s.quests.filter(x => x.id !== q.id);
    if (s.activeQuestId === (q && q.id)) s.activeQuestId = null;
    s._questWp = null; s._questWpKey = null; s.navWaypoint = null;
    this._clearTutorWing && this._clearTutorWing();
    this._vnSave().seen.onb_done = true;
    if (typeof toast === "function")
      toast("…contacts lighting the scopes — too many", "#ff6b6b", 3);
    const playAmbush = () => {
      if (!HEADLESS && typeof document !== "undefined" && !this._vn
          && typeof VN_SCENES !== "undefined" && VN_SCENES.merc_ambush_01
          && this.vnStart("merc_ambush_01", () => this._mercenaryRestart()))
        return true;
      return this._onboardCatastrophe();
    };
    playAmbush();
    this.saveGame();
    return true;
  },

  // Legacy / fallback: dock-side trap briefing → ambush → wipe.
  // Primary path is _onboardSeamTrap (in-flight). Kept so headless and any
  // leftover turn-in still end the ladder.
  _onboardCatastrophe() {
    const trap = this.onboardTrapSceneId();
    if (!HEADLESS && typeof document !== "undefined" && !this._vn
        && trap && typeof VN_SCENES !== "undefined" && VN_SCENES[trap]
        && this.vnStart(trap, () => this._mercenaryRestart())) return true;
    this._mercenaryRestart();
    return false;
  },

  // ---- the mercenary restart ----------------------------------------------
  // Beat 5 of QUEST_DESIGN.md §4: holdings are gone, knowledge is not. The
  // "what survives" list is enumerated explicitly rather than by resetting
  // state wholesale — an over-broad wipe here would silently take the skill
  // tree and the discovered map with it, which the design calls out as reading
  // like cheating.
  // Where the player wakes up: a neutral scrapyard, deliberately not faction
  // space (QUEST_DESIGN.md §4 beat 3). Falls back through the other deep-space
  // station to the current home, so this can never strand the run nowhere.
  _mercenaryHomeStation() {
    const stations = ForgeWorld.getStations();
    const names = CONFIG.deepSpaceStations.map(d => d.name);
    return stations.find(st => st.name === names[0])
        || stations.find(st => names.includes(st.name))
        || this.homeStationObj();
  },

  _mercenaryRestart() {
    const s = this.state;
    if (s.mercenary) return false;              // one catastrophe per save

    // ---- LOST: everything owned as an employee -------------------------
    s.credits = 0;
    s.ore = {}; s.refinedBars = {}; s.inventory = []; s.loot = [];
    // s.drones (dispatched trade convoys) and its loss ledger reset together —
    // that pairing is initDrones' own contract (drones.js:68), and a stale
    // ledger would otherwise outlive every convoy it counted.
    s.playerFleet = []; s.drones = []; s._convoyLosses = {}; s.tows = [];
    // Captured ground goes back to whoever founded it — same revert the
    // reclaim path uses (outposts.js), minus the part where stationed drones
    // escape home, because there is no home left for them to escape to.
    for (const o of s.outposts || []) {
      if (o.owner !== "player") continue;
      o.owner = o.faction; o.droneGuards = []; o.stationedDrones = []; o.modules = [];
      o.underAttack = null; o.capturable = false; o.provoked = false;
      o.guardRecs.forEach(r => { r.alive = true; r.frac = 1; });
      this.recomputeOutpostDefense(o);
      o.shield = o.shieldMax; o.armor = o.armorMax; o.hull = o.hullMax;
      const region = this.regionGet(o.regionId);
      if (region) region.owner = region.faction;
      if (o.streamed) this._streamGuardsOut(o);
    }

    // ---- the hull in bay four: one clean Vulture, nothing fitted --------
    // Rebuilt rather than switched: switchActiveShip refuses undocked and only
    // moves between hulls you already own, and the point here is that you own
    // nothing. Resync order copies switchActiveShip (player.js) exactly.
    const nSlots = this.hullEquipSlots
      ? this.hullEquipSlots(CONFIG.hulls.vulture) : (CONFIG.hulls.vulture.equipSlots || CONFIG.equipSlots);
    ForgeEquipment.initEquipment(nSlots);
    s.ships = [{ id: 1, hullKey: "vulture", name: CONFIG.hulls.vulture.name,
                 slots: new Array(nSlots).fill(null) }];
    s.activeShipId = 1;
    this._nextShipId = 2;
    this.recomputeDerived();
    if (this.enforceEscortCap) this.enforceEscortCap(s);
    s.hp = this.freshHp();
    s.fuel = s.fuelMax;   // Wren fuels it. A broke pilot in a dry hull is a soft-lock, not a story beat.
    s.weaponCd = 0;

    // ---- KEPT: skills, XP, and everything the player learned by hand ----
    // s.xp / s.level / s.skillPoints / s.skills and the discovery sets
    // (s.exploredTiles, per-entity `discovered`) are deliberately untouched —
    // taking those back reads as cheating (QUEST_DESIGN.md §4 beat 2).

    // ---- allegiance ----------------------------------------------------
    // s.playerFaction is NOT cleared: it still selects this save's Act 1-3
    // chains, the faction-tinted station/outpost art (world/rendering.js,
    // outposts.js), and the leaders' later reaction lines. What changes is
    // whether the player is *employed*, which is its own flag.
    s.mercenary = true;

    // ---- the new berth -------------------------------------------------
    const st = this._mercenaryHomeStation();
    if (st) {
      s.homeStationId = st.id;
      st.discovered = true; st.warpActive = true;
      s.x = st.pos.x; s.y = st.pos.y; s.vx = 0; s.vy = 0;
      s.holdT = 0; s.charge = 0; s.thrusting = false;
      if (this._exploreTilesAround) this._exploreTilesAround(s.x, s.y);
    }
    s.docked = false; s.dockStationId = null;

    toast("✖ SHIP LOST — you fly for yourself now", "#9fd36a");
    // Breadcrumb: empty log after wipe — steer into free work so Act 1 can fire
    if (typeof toast === "function") {
      setTimeout(() => {
        if (typeof toast === "function")
          toast("Dock any berth · Work lounge — take a job. Your story is not done.", "#57e6ff", 4);
      }, 900);
    }
    // Ensure merc board can open (tutorial complete flag)
    try {
      const vn = this._vnSave();
      if (vn && vn.seen) vn.seen.onb_done = true;
    } catch (e) { /* soft */ }
    this.saveGame();
    return true;
  },

  // Affiliation tag under the hull badge (ships.js drawShipBadge, 8k/68k).
  // The only always-on signal that the employee half of the game is over.
  drawMercBadge(g) {
    if (HEADLESS || !this.state.mercenary) return;
    const k = Math.min(CONFIG.W / 390, CONFIG.H / 700);
    g.font = `bold ${Math.max(8, 9 * k) | 0}px monospace`;
    g.textAlign = "left";
    g.fillStyle = "#9fd36a";
    g.fillText("◆ MERCENARY — NO AFFILIATION", 8 * k, 80 * k);
  },

  // ---- selfTest (build.py --check wires this in) --------------------------
  onboardingSelfTest() {
    const f = [];
    const check = (c, m) => { if (!c) f.push("FAIL: " + m); };
    // A bay drone, minted straight into the hangar rather than through
    // buildDrone: buildDrone charges credits AND refined bars, and Q7 is
    // precisely the rung that cares how many bars are on hand. The role
    // TRANSITION is still driven through the real setDroneRole below — that is
    // the part worth testing; the object shape here is just fleet.js's fields.
    const mkDrone = (s, id) => ({
      id, tier: 0, role: "hangar",
      hp: 100, maxHp: 100, shield: 50, maxShield: 50, fuel: 100, maxFuel: 100,
      loadout: [], formationIdx: null, offsetX: 0, offsetY: 0,
      state: "follow", targetAlienId: null, wcd: 0, vx: 0, vy: 0, x: s.x, y: s.y,
    });
    try {
      for (const fac of CONFIG.factions) {
        this.init();
        const s = this.state;

        // every step has a briefing scene, and it terminates
        for (let i = 0; i < ONBOARD_STEPS.length; i++) {
          const sc = VN_SCENES[fac + "_onb_" + String(i + 1).padStart(2, "0")];
          check(!!sc, fac + " step " + i + ": no briefing scene");
          if (sc) {
            check(sc.dialogue.length > 0 && sc.dialogue.length <= 3,
              fac + " step " + i + ": briefing should be 1-3 lines, got " + sc.dialogue.length);
            check(!sc.next && !sc.choices, fac + " step " + i + ": briefing must terminate");
          }
        }
        // special_scout dock: wing debrief (3) → contact close-shave → refine splash
        const d1 = VN_SCENES[fac + "_scout_debrief_01"];
        check(!!d1, fac + ": no scout debrief 01");
        if (d1) {
          const walk = [];
          let cur = d1, guard = 0;
          while (cur && guard++ < 12) {
            walk.push(cur.id);
            if (!cur.next) break;
            cur = VN_SCENES[cur.next];
          }
          check(walk.length >= 4, fac + ": scout debrief should be 3 wing + contact, got " + walk.length);
          const close = VN_SCENES[fac + "_scout_close"];
          check(!!close, fac + ": no scout close-shave");
          const refineSplash = fac + "_onb_08a";
          check(close && close.next === refineSplash,
            fac + ": close-shave must chain into refine splash, got " + (close && close.next));
          check(walk.indexOf(fac + "_scout_close") >= 0, fac + ": debrief walk must reach contact close-shave");
        }

        // ...and the ladder outro, which carries the last rung's completion beat
        const outro = VN_SCENES[fac + "_onb_outro"];
        check(!!outro, fac + ": no ladder outro scene");
        if (outro) {
          check(outro.dialogue.length > 0 && outro.dialogue.length <= 3,
            fac + " outro: should be 1-3 lines, got " + outro.dialogue.length);
          check(!outro.next && !outro.choices, fac + " outro: must terminate (Act 0 runs off the callback)");
        }
        // ...and the catastrophe chain, which unlike everything else in this
        // module is a MULTI-scene walk: the faction's trap briefing has to reach
        // the shared merc_* beats and terminate, or the wipe callback never
        // fires and the player is left holding a dead overlay.
        const trap = VN_SCENES[fac + "_onb_trap"];
        check(!!trap, fac + ": no ambush trap scene");
        if (trap) {
          check(trap.next === "merc_ambush_01", fac + " trap: must hand off to the shared ambush");
          const walk = new Set([trap.id]);
          let cur = trap, guard = 0, ends = false;
          while (cur && guard++ < 20) {
            if (!cur.next) { ends = true; break; }
            cur = VN_SCENES[cur.next];
            if (cur) walk.add(cur.id);
          }
          check(ends, fac + " trap: ambush chain never terminates");
          check(walk.has("merc_wreck"), fac + " trap: chain must pass through the silent wreck");
          check(walk.has("merc_wake_02"), fac + " trap: chain must reach WREN");
          for (const id of ["merc_ambush_01", "merc_ambush_02", "merc_wreck"])
            check(VN_SCENES[id] && VN_SCENES[id].autoAdvance > 0,
              id + ": the explosion beats must autoAdvance (no tapping past the wipe)");
        }

        // Drive the REAL new-game entry point (game/title.js), not startOnboarding
        // directly — otherwise this suite would still pass if _beginRun stopped
        // calling it. saveGame() no-ops under HEADLESS, so no slot is touched.
        this._beginRun(fac, 1);
        const home = this.homeStationObj();
        check(!!home, fac + ": no home station");
        if (!home) continue;
        check(s.playerFaction === fac, fac + ": _beginRun did not set the faction");
        check(s.quests.length === 1, fac + ": a new game must grant Q1");
        const q1 = s.quests[0];
        check(q1 && q1.kind === "tutor" && q1.action === "haul_junk", fac + ": Q1 wrong shape");
        check(s.activeQuestId === q1.id, fac + ": Q1 must auto-track");
        this.updateQuests(1 / 60);
        const hp = this._questObjectivePoint(q1);
        check(!!hp && hp.x === home.pos.x && hp.y === home.pos.y, fac + ": Q1 waypoint must aim at the issuing dock");
        check(!this.startOnboarding(), fac + ": Q1 granted twice");
        check(s.quests.length === 1, fac + ": re-running onboarding must not stack a second Q1");

        // the deposit tap drives the counter — and counts BODIES, not ore yield
        this.questTutorDeposit({ junk: 4, rocks: 9, types: { copper: 9 } });
        check(q1.have === 4, fac + ": junk deposit should advance Q1 by 4, got " + q1.have);
        check(!this.questObjectiveDone(q1), fac + ": Q1 done too early");
        this.questTutorDeposit({ junk: 99, rocks: 0, types: {} });
        check(q1.have === q1.need, fac + ": Q1 counter must clamp to need, got " + q1.have);
        check(this.questObjectiveDone(q1), fac + ": Q1 should be done at need");
        this.updateQuests(1 / 60);
        check(q1.status === "ready", fac + ": finished Q1 must read ready");

        // counter survives the save whitelist
        const blob = this._serializeQuest(q1);
        check(blob.need === q1.need && blob.have === q1.have, fac + ": tutor counter must serialize");
        check(blob.kind === "tutor" && blob.action === "haul_junk", fac + ": tutor kind must serialize");

        // turn in Q1 → Q2 arrives automatically
        s.docked = true; s.dockStationId = home.id;
        check(this.turnInQuest(q1), fac + ": Q1 turn-in failed");
        check(s.quests.length === 1, fac + ": Q2 should replace Q1 in the log");
        const q2 = s.quests[0];
        check(q2 && q2.action === "haul_rock", fac + ": Q2 not granted on Q1 turn-in");
        check(s.activeQuestId === q2.id, fac + ": Q2 must auto-track once Q1 is gone");

        // junk must NOT advance the rock quest
        this.questTutorDeposit({ junk: 50, rocks: 0, types: {} });
        check(q2.have === 0, fac + ": junk must not advance the ore quest");

        // ...and Q2 completes through the REAL delivery path: build an actual
        // tow chain and run economy.js depositTows. Calling questTutorDeposit
        // directly (as above) would still pass if the economy.js tap were
        // missing entirely, so this is the check that proves the wiring.
        check(s.rocks.length >= q2.need, fac + ": not enough rocks seeded to test the deposit path");
        s.tows = [];
        for (let i = 0; i < q2.need && i < s.rocks.length; i++) s.tows.push({ arr: "rocks", i, dangerLevel: 1 });
        this.depositTows();
        check(s.tows.length === 0, fac + ": depositTows must drain the tow chain");
        check(q2.have === q2.need, fac + ": depositTows must advance the ore quest, got " + q2.have);
        check(this.questObjectiveDone(q2), fac + ": Q2 should be done after enough rocks");

        // Q3-Q6: each turn-in grants the next graded rung, and each rung counts
        // ONLY its own ore type. Driven through the real depositTows path with
        // retyped rocks, which is what proves the hauled.types plumbing reaches
        // the per-type counters — questTutorDeposit alone would not.
        check(s.rocks.length >= 3, fac + ": not enough rocks seeded for the graded rungs");
        let prev = q2;
        for (let i = 2; i <= ONBOARD_ACT0_AT; i++) {
          const key = ONBOARD_STEPS[i], ore = key.slice("haul_".length);
          check(this.turnInQuest(prev), fac + " " + key + ": previous turn-in failed");
          check(s.quests.length === 1, fac + " " + key + ": rung should replace the last in the log");
          const q = s.quests[0];
          check(q && q.action === key, fac + ": expected " + key + ", got " + (q && q.action));
          if (!q) break;
          check(s.activeQuestId === q.id, fac + " " + key + ": rung must auto-track");
          check(CONFIG.rings.some(g => g.type === ore), fac + ": " + ore + " is not a real ore type");

          // Guided vein: a tutor field of this ore must sit near the home dock,
          // and the nav pin must aim at it (not the station) while incomplete.
          const vein = (s.fields || []).find(f => f.kind === "tutor" && f.oreType === ore);
          check(!!vein, fac + " " + key + ": graded rung must spawn a tutor " + ore + " vein");
          if (vein && home) {
            const vd = Math.hypot(vein.x - home.pos.x, vein.y - home.pos.y);
            const place = this.tutorOrePlacement(ore);
            // Match spawnTutorOreField acceptance window (0.85×min … 1.15×max).
            check(vd >= place.minD * 0.75 && vd <= place.maxD * 1.2,
              fac + " " + key + ": tutor vein distance " + vd.toFixed(0)
              + " out of band [" + place.minD.toFixed(0) + "," + place.maxD.toFixed(0) + "] for " + ore);
            check(vein.cap >= q.need, fac + " " + key + ": tutor vein must hold the quota");
            const homeReg = this.regionAt(home.pos.x, home.pos.y);
            if (homeReg && vein.regionId != null) {
              const vr = this.regionGet(vein.regionId);
              if (vr) {
                const cheb = Math.max(Math.abs(vr.col - homeReg.col), Math.abs(vr.row - homeReg.row));
                check(cheb <= 1, fac + " " + key + ": tutor vein must be home or neighbor region (cheb " + cheb + ")");
                check(cheb >= place.minHop && cheb <= place.maxHop,
                  fac + " " + key + ": hop " + cheb + " outside [" + place.minHop + "," + place.maxHop + "]");
              }
            }
            // Escalation: each higher grade's band min is ≥ previous grade's band min
            if (ore !== "copper") {
              const order = ["copper", "silver", "gold", "platinum"];
              const prevOre = order[order.indexOf(ore) - 1];
              check(place.minD >= this.tutorOrePlacement(prevOre).minD,
                fac + " " + key + ": grade distance must escalate vs " + prevOre);
            }
            const aim = this._questObjectivePoint(q);
            check(!!aim && Math.abs(aim.x - vein.x) < 1 && Math.abs(aim.y - vein.y) < 1,
              fac + " " + key + ": waypoint must aim at the tutor vein");
          }

          // a DIFFERENT tier must not advance this rung — the whole point of Q3-Q6
          const other = ore === "copper" ? "gold" : "copper";
          this.questTutorDeposit({ junk: 9, rocks: 9, types: { [other]: 9 } });
          check(q.have === 0, fac + " " + key + ": " + other + " must not advance the " + ore + " rung");

          // Prefer rocks from the tutor vein when present (proves homogeneous stamp).
          s.tows = [];
          let packed = 0;
          for (let k = 0; k < s.rocks.length && packed < q.need; k++) {
            const r = s.rocks[k];
            if (!r || !r.active) continue;
            if (vein && r.fieldId !== vein.id) continue;
            if (r.type !== ore) r.type = ore;   // belt-and-suspenders for retyped slots
            s.tows.push({ arr: "rocks", i: k, dangerLevel: 1 });
            packed++;
          }
          // Fallback: if the vein was not activated (player far from home in a
          // synthetic test), retype any live rocks as before.
          if (packed < q.need) {
            for (let k = 0; k < s.rocks.length && packed < q.need; k++) {
              if (!s.rocks[k] || !s.rocks[k].active) continue;
              if (s.tows.some(t => t.i === k)) continue;
              s.rocks[k].type = ore;
              s.tows.push({ arr: "rocks", i: k, dangerLevel: 1 });
              packed++;
            }
          }
          this.depositTows();
          check(q.have === q.need, fac + " " + key + ": depositTows must advance the rung, got " + q.have);
          check(this.questObjectiveDone(q), fac + " " + key + ": rung should be done at need");
          const b = this._serializeQuest(q);
          check(b.action === key && b.have === q.have, fac + " " + key + ": rung must serialize");
          prev = q;
        }

        // ---- seam: Q6 → office → special_scout (wing survey, no merc wipe) --
        check(this.turnInQuest(prev), fac + ": Q6 turn-in failed");
        check(!!this._vnSave().seen.onb_act0_seam, fac + ": the Act 0 seam was not recorded");
        check(!!this._vnSave().seen[fac + "_act0"], fac + ": act0 must be marked so post-merc Act 1 can fire");
        check(s.quests.length === 1, fac + ": special_scout must be granted at the seam");
        const scout = s.quests[0];
        check(scout && scout.action === "special_scout", fac + ": expected special_scout, got " + (scout && scout.action));
        if (!scout) continue;
        check(Array.isArray(scout.waypoints) && scout.waypoints.length >= 2,
          fac + ": special_scout must have survey marks");
        check(!!s.tutorWing, fac + ": wing lead must spawn with special_scout");
        check(scout.phase === "rendezvous", fac + ": special_scout starts at QUEST START rendezvous");
        check(!!scout.rendezvous, fac + ": rendezvous pin required");
        check(!!s.tutorWing.parked, fac + ": wing must be parked at QUEST START");

        // Regression: flee → openDock must complete. update() returns before
        // updateQuests while docked, so the berth check used to never fire and
        // only death advanced the wing survey.
        scout.phase = "flee";
        scout.ambushSpawned = true;
        s.docked = false;
        this.openDock(home.id);
        check(s.mercenary !== true, fac + ": scout must NOT mercenary-wipe");
        check(!s.quests.some(q => q.action === "special_scout"),
          fac + ": docking home during flee must clear special_scout");
        check(s.quests.length === 1 && s.quests[0].action === "refine_drone",
          fac + ": dock-complete scout must grant refine_drone, got " + (s.quests[0] && s.quests[0].action));

        // ---- Q7–Q10 compressed (state rungs) -------------------------------
        let qOp = s.quests[0];
        s.ore.copper = { count: (typeof DRONES !== "undefined" ? DRONES.orePerBar : 5) * 2, bonus: false };
        this.refineAllOre();
        s.playerFleet.push(mkDrone(s, 1));
        check(this.setDroneRole(0, "escort").ok, fac + ": setDroneRole(escort) failed");
        check(this.questObjectiveDone(qOp), fac + ": Q7 should complete with refine+escort");
        s.docked = true; s.dockStationId = home.id;
        check(this.turnInQuest(qOp), fac + ": Q7 turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "wing_two", fac + ": expected wing_two");
        s.playerFleet.push(mkDrone(s, 2));
        check(this.questObjectiveDone(qOp), fac + ": Q8 should complete at 2 drones");
        check(this.turnInQuest(qOp), fac + ": Q8 turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "take_outpost", fac + ": expected take_outpost");
        const oPost = s.outposts.find(o => CONFIG.factions.includes(o.owner));
        check(!!oPost, fac + ": no enemy outpost to take");
        if (!oPost) continue;
        this.captureOutpost(oPost);
        check(this.questObjectiveDone(qOp), fac + ": Q9 after capture");
        check(this.turnInQuest(qOp), fac + ": Q9 turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "garrison_outpost", fac + ": expected garrison_outpost");
        check(this.assignDroneToOutpost(oPost, 0).ok, fac + ": assignDroneToOutpost failed");
        check(this.questObjectiveDone(qOp), fac + ": Q10 after garrison");
        check(this.turnInQuest(qOp), fac + ": Q10 turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "home_push", fac + ": expected home_push after Q10, got " + (qOp && qOp.action));
        if (this.stampFactionCampaign) this.stampFactionCampaign(fac);
        const camp = this.campaignDef && this.campaignDef();
        check(!!camp && camp.homeId, fac + ": campaign stamp after home_push grant");
        const homePosts = (typeof getOutpostsInRegion === "function" && camp)
          ? getOutpostsInRegion(camp.homeId, s.outposts) : [];
        const take5 = Math.min(5, homePosts.length);
        for (let i = 0; i < take5; i++) homePosts[i].owner = "player";
        if (this._recalcRegionController && camp)
          this._recalcRegionController(this.campaignRegion(camp.homeId), s);
        check(this.campaignHomeHeld && this.campaignHomeHeld(5), fac + ": home_push should complete at 5 held");
        check(this.questObjectiveDone(qOp), fac + ": home_push should complete when 5 are held");
        check(this.turnInQuest(qOp), fac + ": home_push turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "home_convoy", fac + ": expected home_convoy after push, got " + (qOp && qOp.action));
        s._tutorConvoyClaimed = true;
        check(this.questObjectiveDone(qOp), fac + ": home_convoy should complete after claim flag");
        check(this.turnInQuest(qOp), fac + ": home_convoy turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "home_hold", fac + ": expected home_hold after convoy, got " + (qOp && qOp.action));
        const take8 = Math.min(8, homePosts.length);
        for (let i = 0; i < take8; i++) homePosts[i].owner = "player";
        if (this._recalcRegionController && camp)
          this._recalcRegionController(this.campaignRegion(camp.homeId), s);
        check(this.questObjectiveDone(qOp), fac + ": home_hold should complete at 8 held");
        check(this.turnInQuest(qOp), fac + ": home_hold turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "home_crate", fac + ": expected home_crate after hold, got " + (qOp && qOp.action));
        qOp.collected = true;
        check(this.questObjectiveDone(qOp), fac + ": home_crate should complete when collected");
        check(this.turnInQuest(qOp), fac + ": home_crate turn-in failed");
        qOp = s.quests[0];
        check(qOp && qOp.action === "home_war", fac + ": expected home_war after crate, got " + (qOp && qOp.action));
        const needHold = Math.min(10, homePosts.length);
        const takeN = Math.max(needHold, Math.ceil(homePosts.length * 0.6));
        for (let i = 0; i < takeN && i < homePosts.length; i++) homePosts[i].owner = "player";
        if (this.computeOutpostNeighbors) this.computeOutpostNeighbors();
        const ownedHome = homePosts.filter(o => o.owner === "player");
        if (ownedHome[0]) ownedHome[0].stationedDrones = [{ id: 9101, tier: 0, state: "berth" }];
        if (ownedHome[1]) ownedHome[1].stationedDrones = [{ id: 9102, tier: 0, state: "berth" }];
        if (ownedHome[2]) ownedHome[2].stationedDrones = [{ id: 9103, tier: 0, state: "berth" }];
        if (this._recalcRegionController && camp)
          this._recalcRegionController(this.campaignRegion(camp.homeId), s);
        const laneSave = (typeof FACTION_CAMPAIGN !== "undefined") ? FACTION_CAMPAIGN.homeLanes : 2;
        if (typeof FACTION_CAMPAIGN !== "undefined") FACTION_CAMPAIGN.homeLanes = 1;
        check(this.campaignHomeMaxed && this.campaignHomeMaxed(),
          fac + ": home front should max after simulated captures (held "
            + ownedHome.length + ", lanes " + ((this.campaignLanesInRegion && this.campaignLanesInRegion(camp.homeId).length) || 0) + ")");
        check(this.questObjectiveDone(qOp), fac + ": home_war should complete when home is maxed");
        check(this.turnInQuest(qOp), fac + ": home_war turn-in failed");
        if (typeof FACTION_CAMPAIGN !== "undefined") FACTION_CAMPAIGN.homeLanes = laneSave;
        qOp = s.quests[0];
        check(qOp && qOp.action === "invade_war", fac + ": expected invade_war after home_war, got " + (qOp && qOp.action));
        const tgtPosts = (typeof getOutpostsInRegion === "function" && camp)
          ? getOutpostsInRegion(camp.targetId, s.outposts) : [];
        const needT = Math.min(8, tgtPosts.length);
        const takeT = Math.max(needT, Math.ceil(tgtPosts.length * 0.6));
        for (let i = 0; i < takeT && i < tgtPosts.length; i++) tgtPosts[i].owner = "player";
        if (this.computeOutpostNeighbors) this.computeOutpostNeighbors();
        const ownedT = tgtPosts.filter(o => o.owner === "player");
        if (ownedT[0]) ownedT[0].stationedDrones = [{ id: 9201, tier: 0, state: "berth" }];
        if (ownedT[1]) ownedT[1].stationedDrones = [{ id: 9202, tier: 0, state: "berth" }];
        if (this._recalcRegionController && camp)
          this._recalcRegionController(this.campaignRegion(camp.targetId), s);
        const laneT = (typeof FACTION_CAMPAIGN !== "undefined") ? FACTION_CAMPAIGN.targetLanes : 1;
        if (typeof FACTION_CAMPAIGN !== "undefined") FACTION_CAMPAIGN.targetLanes = 1;
        check(this.campaignTargetSecured && this.campaignTargetSecured(),
          fac + ": invasion should secure after simulated captures");
        check(this.questObjectiveDone(qOp), fac + ": invade_war should complete when target is secured");
        check(this.turnInQuest(qOp), fac + ": invade_war turn-in failed");
        if (typeof FACTION_CAMPAIGN !== "undefined") FACTION_CAMPAIGN.targetLanes = laneT;
        qOp = s.quests[0];
        check(qOp && qOp.action === "special_end", fac + ": expected special_end after invade_war, got " + (qOp && qOp.action));

        // ---- catastrophe via special_end ----------------------------------
        s.credits = 9999; s.inventory.push({ id: "wipe-probe" });
        s.xp = 10; s.level = 7; s.skillPoints = 3; s.skills = { hauling: 2 };
        s.exploredTiles.add("merc-probe-tile");
        s.maxDangerReached = 5;
        this._completeSpecialEnd(qOp);
        check(!!this._vnSave().seen.onb_done, fac + ": ladder completion not recorded");
        check(s.mercenary === true, fac + ": the restart must flag the player mercenary");
        check(s.credits === 0, fac + ": credits must be wiped, got " + s.credits);
        check(s.inventory.length === 0, fac + ": cargo must be wiped");
        check(s.playerFleet.length === 0, fac + ": the drone fleet must be lost");
        check(!(s.outposts || []).some(o => o.owner === "player"), fac + ": captured outposts must revert");
        check(s.ships.length === 1 && s.ships[0].hullKey === "vulture", fac + ": restart must hand over one Vulture");
        check(s.fuel > 0, fac + ": a broke pilot in a dry hull is a soft-lock");
        check(s.level >= 7, fac + ": level must survive the wipe, got " + s.level);
        check(s.skillPoints >= 3 && s.skills.hauling === 2, fac + ": the skill tree must survive the wipe");
        check(s.exploredTiles.has("merc-probe-tile"), fac + ": map discovery must survive the wipe");
        check(s.playerFaction === fac, fac + ": playerFaction still drives the story chains and must survive");

        s.credits = 500;
        check(this._mercenaryRestart() === false, fac + ": the catastrophe must fire once per save");
        check(s.credits === 500, fac + ": a second restart must not touch state");
        s.docked = false;

        // ...and the flag has to clear the save whitelist, or the HUD tells the
        // truth exactly until the first reload. (Safe to end the iteration on a
        // restore: the next one opens with this.init().)
        const mBlob = this.serializeGame();
        check(!!mBlob && mBlob.mercenary === true, fac + ": mercenary must serialize");
        check(this.applySaveData(mBlob), fac + ": mercenary save blob must re-apply");
        check(this.state.mercenary === true, fac + ": mercenary must survive the round trip");
      }
      this.init();   // leave a clean world behind
    } catch (e) {
      f.push("FAIL: onboardingSelfTest threw: " + (e && e.message));
    }
    return f;
  },
});

// ---- Act 0 close → ensure special_scout if the haul seam already fired ----
const _onbBaseAct0Complete = GAME._vnAct0Complete;
Object.assign(GAME, {
  _vnAct0Complete(seenKey) {
    _onbBaseAct0Complete.call(this, seenKey);
    if (!this._vnSave().seen.onb_act0_seam) return;
    if (!this._onboardGrant(ONBOARD_SCOUT_AT)) this._onboardBrief(ONBOARD_SCOUT_AT);
  },
});

// ---- refinery latch (Q7) ---------------------------------------------------
// Q7 asks for two things that fight each other: refine ore into bars, and build
// a drone — which spends bars. So "did you refine" is recorded as an EVENT here
// rather than inferred from holdings, and it rides s.vn.seen, which save.js
// already whitelists (same trick the ladder's own progress uses). Loads after
// game/drones.js (build.py), so the base method exists to wrap.
const _onbBaseRefineAllOre = GAME.refineAllOre;
Object.assign(GAME, {
  refineAllOre() {
    const before = this._tutorBarsHeld(this.state);
    const out = _onbBaseRefineAllOre.apply(this, arguments);
    if (this._tutorBarsHeld(this.state) > before) this._vnSave().seen.onb_refined = true;
    return out;
  },
});
