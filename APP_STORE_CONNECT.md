# App Store Connect — Space Hauler (1.0)

Operator paste pack for App Store Connect. **Not legal advice.** Fill these fields in Connect by hand (no API key is configured in this environment). Legal URLs and EULA steps also live in `LEGAL.md`.

**Binary to upload:** `ios/space_hauler/build/ipa-release/space_hauler.ipa`  
**Bundle ID:** `com.spacehauler.game`  
**Version:** 1.0 · **Build:** **8** (Xcode `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION`; do not bump unless a new binary is uploaded)

### Publish legal URLs (required — Pages was 404)

Legal HTML is on `main` under `docs/`. Until GitHub Pages is enabled, Connect can use the raw HTTPS URLs below (they return 200). Prefer Pages once enabled.

1. Repo → **Settings → Pages**
2. **Build and deployment** → Source: **Deploy from a branch**
3. Branch: **main** · folder: **/docs** → Save
4. Wait ~1 minute, then confirm:
   - https://erikware.github.io/space_hauler/privacy.html
   - https://erikware.github.io/space_hauler/support.html

**Until Pages is live, paste these in Connect:**

| Field | Interim URL (works now) |
| --- | --- |
| Privacy | https://raw.githubusercontent.com/ErikWare/space_hauler/main/docs/privacy.html |
| Support | https://raw.githubusercontent.com/ErikWare/space_hauler/main/docs/support.html |

After Pages is live, switch Connect to the `erikware.github.io` URLs (and update in-app title links in a follow-up if needed).

---

## 1. App Information

| Field | Paste |
| --- | --- |
| **Name** | Space Hauler |
| **Subtitle** (30 chars max) | Haul. Fight. Farm. Conquer. |
| **Privacy Policy URL** | Interim raw URL above, or Pages URL once live |
| **Category (primary)** | Games |
| **Category (secondary)** | Adventure (or Strategy) |
| **Content rights** | You own / have rights to publish (DSTrading LLC) |
| **Age** | Complete questionnaire for **13+** (see `LEGAL.md`) |
| **License Agreement** | Custom — paste `eula.txt` (see `LEGAL.md`) |

**Subtitle alternates (≤30):** `Space haul & planet farming` · `Indie space trader RPG`

---

## 2. Pricing & Availability

| Field | Suggestion |
| --- | --- |
| **Price** | Free (or your paid tier) |
| **Availability** | All territories you sell in |
| **Pre-order** | Off |

---

## 3. Version 1.0 — listing copy

### Promotional text (170 chars, optional, editable anytime)

```
Haul cargo, fight for lanes, and farm living planets. Ship showroom, Music/SFX mute, and rotating space music beds.
```

### Description

```
Space Hauler is an indie space trading and combat game from DSTrading LLC.

Take a tug into the lanes. Haul ore and salvage, fight for outposts, upgrade through freighters, battlecruisers, destroyers, and carriers, then land on living planets to farm, explore, and launch again.

FEATURES
• Open-space hauling, towing, and combat
• Multiple ship lines — hauler, Krag, Vex, and Nox — with distinct looks and loadouts
• Station markets, contracts, and faction pressure
• Walkable planet surfaces — farm, gather, and return to orbit
• On-device saves (progress stays on your device)
• Separate Music and SFX mute controls
• No ads and no account required

Support: https://erikware.github.io/space_hauler/support.html
Privacy: https://erikware.github.io/space_hauler/privacy.html
Terms & EULA: linked from the support page and in-app title menu

This build is intended for ages 13+. Cartoon / stylized sci-fi combat. Virtual credits have no real-world cash value.
```

### Keywords (100 characters max, comma-separated, no spaces after commas preferred)

```
space,trader,hauler,rpg,combat,farming,indie,sci-fi,ships,strategy,sandbox,ore
```

(Count ≈ 78 — room to tweak.)

### Support URL

```
https://erikware.github.io/space_hauler/support.html
```

### Marketing URL (optional)

Leave blank, or use your site / GitHub Pages root if you prefer.

### What’s New (1.0)

```
Space Hauler is live on the App Store.

• Full haul / fight / planet loop
• Ship showroom portraits and combat flight FX
• Rotating space music beds (CC0) + Music/SFX mute menu
• On-device saves; Data Not Collected privacy posture
```

### Review notes (for App Review)

```
No login. No IAP. No ads.

Smoke path for reviewers:
1. Start / continue → undock into space.
2. Fly briefly; open station dock → SHIPS tab to view hulls.
3. Land on a planet (near a world marker) → walk the pad → launch.
4. Tap the speaker icon (under SEC) for Music / SFX toggles.

Contact: erikware01@gmail.com (DSTrading LLC)
```

---

## 4. App Privacy

Declare **Data Not Collected** (must match `privacy.html`).

| Question | Answer for current binary |
| --- | --- |
| Collects data? | **No** |
| Tracking? | **No** |
| Analytics / crash / contacts / IDs / purchases | **None** — do not list |
| Saves | On-device only (`localStorage`) |

If you later add analytics, accounts, ads, Game Center, or IAP, update privacy + this section **before** shipping those features.

---

## 5. Encryption

Connect: app does **not** use non-exempt encryption.  
Xcode: `ITSAppUsesNonExemptEncryption = false` (already set).

---

## 6. Screenshots (you still capture these)

Required for the devices you support. Minimum for phone:

| Device class | Typical size (px) | Notes |
| --- | --- | --- |
| 6.7" iPhone | 1290 × 2796 (or current ASC requirement) | Portrait **or** landscape if you declare landscape — this game supports both; match what you show |
| 6.5" / 5.5" | Per Connect’s current checklist | Upload if Connect requires older sizes |

**Suggested 5–8 shots (landscape-friendly gameplay):**
1. Open space flight / haul  
2. Combat engagement  
3. Station dock / SHIPS showroom  
4. Planet surface / farm pad with ship  
5. Galaxy / region context if readable  
6. Title / menu with legal footer visible (optional)

Capture from a device or Simulator running **build 8+**. Store files under something like `store/screenshots/` when you have them (not required in-repo for upload).

---

## 7. Build upload

Both kinds: count `CURRENT_PROJECT_VERSION` up, make the web part (below), `xcodebuild archive`, then `xcodebuild -exportArchive` with `ExportOptions.plist` whose `destination` is `upload`, both with `-allowProvisioningUpdates` (signs with the account in Xcode).

- **Test build** (TestFlight, since 1.1.0 build 9), with the tester view on the title screen: `npm run sync`
- **Store build**, without it, never by `npm run sync`: `python3 build.py --store && python3 scripts/build_mobile.py && npx cap sync ios`. Before the archive `grep -ciE "tester|qa_land" ios/space_hauler/space_hauler/public/index.html` must say 0. Afterwards `python3 build.py` puts `game.html` back; never commit the store one.

A build goes to review as it was uploaded, so never pick a test build for a store version.

1. Upload: `xcodebuild -exportArchive` as above, with `ios/space_hauler/build/ExportOptions-upload.plist`. Last sent: 1.1.0 build 11, 2026-12-31 21:39.  
2. Wait for processing (minutes).  
3. In the page of that version → **Build** → select the new build.  
4. Complete missing listing fields above → **Add for Review** or **Save** for TestFlight-only.

**What to Test**, build 11 (paste into TestFlight):

```
NEW SINCE BUILD 10
All six worlds are rebuilt in 3D: home, a road, a town and wild land beyond, with a cave of its own on each.
Every door opens into a room. Clear, power and build on the land beside your home.
Your farm is one open field: clear it, dig where you like, and buy more ground at the sign, up to 336 beds. A sprinkler shows its reach before you set it, and moves for free.
Fruit trees, three kinds on each world: buy a sapling at the trader, set it on four beds, water it, pick it again and again.
A broken jump gate stands near your home on every world. Fix two, and you walk from one world to the other, ship and all.
People notice when you land, grow closer to you, and give keepsakes. Furnish your house at its chest.
Evenings last longer: sit on the bench at your door before you sleep.
In space: clear a sector and choose one of three finds. Docking shows what you brought, and saves your game.
PLEASE TRY
Start a new game and play the first hour. Then load an old game: nothing you had should be gone.
Land on every world, talk to people, go into a house and into the cave, stay for an evening.
Fit a second gun at a station, then take the outposts of one sector.
Dig a new block of beds with one drag, set a sprinkler, plant a tree and pick it. Is anything hard to hit with a finger?
If you have the gold (Mira's gate costs 10,000, Selene's 20,000), fix two gates and jump there and back.
TESTER on the title screen opens any world at once, also with a full farm. Nothing you do there is kept, and your own saves are safe. It will not be in the store version.
Tell us where you got stuck, what you could not read, and where it stuttered or got warm. Name your phone.
NOT IN YET
A yard with visitors, small events, cave collections, and farms that work while you are away.
```

TestFlight: enable the build for internal/external testers once processed. External may need a brief Beta App Review the first time.

---

## 8. Pre-submit checklist

- [ ] IPA build **8** (1.0) selected in Connect  
- [ ] Privacy URL live (no 404)  
- [ ] Support URL live (no 404)  
- [ ] Custom EULA pasted from `eula.txt`  
- [ ] App Privacy = Data Not Collected  
- [ ] Age questionnaire completed (13+)  
- [ ] Screenshots uploaded for required sizes  
- [ ] Description / keywords / What’s New pasted  
- [ ] Review notes + contact email set  
- [ ] Smoke path played on a device build  

Contact: erikware01@gmail.com · DSTrading LLC
