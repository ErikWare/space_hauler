---
name: space-hauler-quest-builder
description: >
  Build or extend Space Hauler quests (tutor ladder, campaign region wars,
  GODO board jobs, story chain missions) including HUD copy, waypoints, VN
  briefings, splash art, save/tests. Use when the user says "add a quest",
  "new mission", "home war", "Ember Gate", "faction campaign quest",
  "onboarding rung", "/space-hauler-quest-builder", or describes a job they
  want Voss/Dren/Sive to give the player.
metadata:
  short-description: "Add Space Hauler quests from a one-line brief"
---

# Space Hauler quest builder

Turn a **one-line player-facing brief** into a wired quest. Do not invent a new quest engine. Pick an existing kind and fill its seams.

Gold-standard region war: **`home_war`** then **`invade_war`** (`QUEST_TUTOR` + `faction_campaign.js`).

---

## Step 0 — Spec (before code)

Write these down:

1. **Key** — `snake_case` action id (`invade_war`, `haul_copper`)
2. **Kind** — see table below
3. **Title / 1–2 sentence desc** (contact voice, not lore dump)
4. **Done when** — checkable (hold N, SCAN 3 marks, kill commander, dock home)
5. **Nav pin** — what `_questObjectivePoint` aims at while incomplete
6. **Contact** — VOSS / DREN / SIVE (or merc fixer)
7. **When it grants** — previous `ONBOARD_STEPS` key, story flag, or board spawn
8. **Art** — reuse a `sprites/intro/onboard_*.png` or generate matching cel-shade

### Kind picker

| Kind | Use when | Grant | Complete |
|---|---|---|---|
| **`tutor` delivery** | Haul/count at dock (`questTutorDeposit`) | `ONBOARD_STEPS` | `have >= need` |
| **`tutor` state** | Poll world at dock (refine, drones, **region wars**) | `ONBOARD_STEPS` | `spec.poll` |
| **`tutor` special** | Scripted wing SCAN + ambush | `_prepareSpecialMission` | `_completeSpecialScout` / `_completeSpecialEnd` |
| **`faction` region war** | Take/hold a political wedge | after prior campaign rung | `campaignHomeMaxed` / `campaignTargetSecured` |
| **`godo` / board** | Repeatable station job | `generateStationQuests` | `QUEST_GODO` mech |
| **`story`** | Post-wipe Act 2/3 | `_storyGrantQuest` — **requires `s.mercenary`** | turn-in → `storyQuestTurnedIn` |
| **`merc`** | Freelance fixer jobs | lounge after `onb_done` | spec in `merc_quests.js` |

**Employed Act I** (pre-wipe) = tutor + campaign. Do **not** use `kind:"story"` before `s.mercenary`.

---

## Step 1 — Campaign / region war (interactive capture loop)

This is the pattern to **keep adding** (home wedge, Ember Gate, later raids).

**Already exists — call it, don't copy:**

- Stamp: `stampFactionCampaign(faction)` → `{ homeId, targetId, phase }`
- Pairs: `FACTION_CAMPAIGN.pairs` (krag→`vex_embergate`, vex→`krag_frontier`, nox→`krag_wardens`)
- Progress: `campaignRegionProgress(id)`, `campaignLanesInRegion(id)`, `campaignNextOutpost(id)`
- Gates: `campaignHomeMaxed()`, `campaignTargetSecured()` (no raid), `campaignTargetConquered()` (needs `raidDone`)
- Beats: `tickFactionCampaign` + `_campaignBeat(seenKey, "camp_…")`

**Files to touch for a new region-war rung:**

| File | What |
|---|---|
| `src/game/quests.js` `QUEST_TUTOR` | `{ need:1, poll, text }` — HUD must name region + next platform |
| `src/game/onboarding.js` `ONBOARD_STEPS` | insert **before** `special_end`; bump `ONBOARD_END_AT` |
| same | `ONBOARD_MISSION_BG[key]`, `ONBOARD_VN.*.lines[key]`, `splashLines`, `campBeats` |
| same | `_onboardGrant`: stamp + set `phase` |
| `src/game/quests.js` `_questObjectivePoint` | aim `campaignNextOutpost(homeId\|targetId)` |
| `src/game/quests.js` `updateQuests` | `tickFactionCampaign` while this action is held |
| `src/game/faction_campaign.js` | new gate/beat if not already covered |
| `src/game/visual_novel.js` `VN_ASSETS` | splash keys |
| `src/game/onboarding.js` IIFE | extra `fac_camp_*` scenes if mid-beats |
| `onboardingSelfTest` | after previous rung expect **this** key, simulate captures, turn-in |

**HUD text contract:** `{RegionName} {held}/{need} · lanes n/m · control|no majority · next: {id}`

**Nav contract:** next hostile **neighbor of an owned post** in that wedge (`campaignNextOutpost`). Never a random hop across the pie.

**Do not** spawn 40 one-shot "take this outpost" tutor rungs. One live counter + contact beats.

---

## Step 2 — Plain tutor rung (haul / dock poll)

1. Add `QUEST_TUTOR[key]` in `quests.js` (`count` for deposit **or** `poll`+`text` for state).
2. Append to `ONBOARD_STEPS`; grant is automatic on previous turn-in (`onboardQuestTurnedIn` → `_onboardGrant(i+1)`).
3. `ONBOARD_VN` lines (2) + splashLines (1) for **krag, vex, nox**.
4. `ONBOARD_MISSION_BG[key]` → existing plate or new `sprites/intro/onboard_<key>.png`.
5. Scenes auto-register from `ONBOARD_STEPS.forEach` as `<fac>_onb_<nn>a` → `<fac>_onb_<nn>`.
6. Docked polls: `update()` returns while docked — **never tick a dock-only counter in `updateQuests`**. `questObjectiveDone` calls `_questTutorPoll`.
7. Extend `onboardingSelfTest` for the new grant order.

Delivery rungs: `questTutorDeposit` via `economy.js` `depositTows`. Graded ore: `ensureTutorOreField`.

---

## Step 3 — Art (continuity)

Existing look: **cel-shaded comic**, thick ink, rusty orange industrial + cyan lights, dark navy space (`sprites/intro/onboard_outpost.png`, `onboard_garrison.png`).

1. `image_edit` from a nearby onboard plate — do **not** fresh-gen a new style.
2. 16:9 splash, **no text/UI**.
3. `sips -s format png` → `sprites/intro/onboard_<name>.png`
4. Register `VN_ASSETS` in `visual_novel.js`.
5. Invasion/Vex: also seed `act_vex_picket.png` (crimson-grey) as a second reference.

---

## Step 4 — Verify

```bash
python3 build.py --check
```

Must stay **ALL GREEN**. Onboarding test must assert the new key in grant order.

---

## Anti-patterns

| Don't | Do |
|---|---|
| `kind:"story"` before wipe | tutor / campaign |
| Hard-code "Ember Gate" in `QUEST_TUTOR` | `campaignDef().targetId` + region `name` |
| Tick completion only in `updateQuests` for dock goals | `poll` in `questObjectiveDone` |
| Grant `special_end` before campaign gates | keep it **last** in `ONBOARD_STEPS` |
| New quest UI framework | dock log + HUD + nav pin already there |
| 20 identical capture quests | one war with live counters + VN beats |

---

## Order of work

1. Spec (key, kind, done-when, nav, grant-after)
2. `QUEST_TUTOR` or story/merc spec
3. Grant wiring (`ONBOARD_STEPS` or story sequencer)
4. Waypoint + HUD text
5. VN copy × 3 factions + splash
6. Art if needed (`image_edit` from onboard plates)
7. `onboardingSelfTest` / relevant selfTest
8. `python3 build.py --check`

**User prompt to run this skill:**  
"Add a Krag quest: after Ember Gate, raid Arix Station — hold and clear defenders, then Voss debriefs."
