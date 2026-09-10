# Space Hauler — legal documents

These pages are **templates for convenience and are not legal advice**. Consult a qualified attorney for your jurisdiction. They do not prevent lawsuits. They do not make the game sue-proof.

Hosted on GitHub Pages:

- Privacy: https://erikware.github.io/space_hauler/privacy.html
- Support: https://erikware.github.io/space_hauler/support.html
- Terms: https://erikware.github.io/space_hauler/terms.html
- EULA: https://erikware.github.io/space_hauler/eula.html
- Disclaimer: https://erikware.github.io/space_hauler/disclaimer.html
- License (proprietary summary): https://erikware.github.io/space_hauler/license.html

Contact: erikware01@gmail.com (DSTrading LLC)

Repo copies: `privacy.html`, `support.html`, `terms.html`, `eula.html`, `disclaimer.html`, `license.html`, `eula.txt`. Markdown mirrors: `SPACE_HAULER_PRIVACY_POLICY.md`, `SPACE_HAULER_SUPPORT.md`.

## App Store Connect — paste / checklist

**Full listing copy (name, subtitle, description, keywords, What’s New, review notes, screenshot checklist, upload steps):** see `APP_STORE_CONNECT.md`.

Do this in App Store Connect by hand. This file is operator scaffolding, not a filing and not legal advice.

### URLs

| Field | Paste |
| --- | --- |
| **Privacy Policy URL** | `https://erikware.github.io/space_hauler/privacy.html` |
| **Support URL** | `https://erikware.github.io/space_hauler/support.html` |
| **Terms / EULA** | No dedicated Terms URL field. Support page already links Terms and EULA. Optionally repeat those URLs in the App Store description. |

Keep GitHub Pages live. A 404 on Privacy or Support is a reject.

### Custom EULA

1. App Store Connect → the app → **App Information** → **License Agreement**.
2. Choose a **custom** EULA (not Apple’s standard Licensed Application EULA).
3. Paste the **plain text** from repo `eula.txt` (body of `eula.html` without HTML chrome). Do not paste tags or the site `<nav>`.
4. If Connect’s UI later accepts a URL instead of paste, use `https://erikware.github.io/space_hauler/eula.html`.
5. Confirm Apple’s current custom-EULA minimums still match §2 (Apple is not a party; no Apple warranty/support; Apple third-party beneficiary; embargo / restricted-party reps).

### Age Rating (13+)

The game is **intended for 13+**. EULA / Terms / Privacy all say no use under 13; 13–17 needs a parent or guardian.

Answer Apple’s questionnaire honestly. Current game (verify if content changes):

- Sci-fi / cartoon space combat. No realistic gore in current art.
- No user accounts, chat, or user-generated content.
- No real-money gambling. In-game credits are virtual and have no cash value.
- Do **not** pick 4+ if combat answers rate higher.

### App Privacy (“Data Not Collected”)

Must match `privacy.html`:

- Declare **Data Not Collected**.
- Do not list analytics, advertising, crash data, contact info, identifiers, or purchase data unless those actually ship.
- Saves are **on-device only** (`localStorage`). No Firebase / Sentry / AdMob / StoreKit in the current tree. Game Center is a future comment only.

If you add analytics, accounts, ads, crash reporting, Game Center, or real-money IAP, **update privacy.html, this checklist, and Connect App Privacy before those bits ship**. A stale “Data Not Collected” claim is an accuracy risk.

### Encryption / export compliance

`ios/space_hauler/space_hauler/Info.plist` already has:

```
ITSAppUsesNonExemptEncryption = false
```

In Connect, declare the app does **not** use non-exempt encryption (typical exempt case: no custom crypto; HTTPS only if Safari opens our legal pages). Revisit this key and the Connect question if you add custom encryption, a VPN, or your own crypto.

### In-app links

Title screen footer (also reachable in-game via Station Bay **MENU**) opens the hosted URLs in Safari — not an iframe in the canvas:

- Privacy, Terms, EULA, Support

### After first ship (human)

- Lawyer review before first paid release if you want one.
- Certificates, screenshots, pricing, and the actual Connect submit are out of band.
- Republish GitHub Pages when HTML changes.
- Re-check App Privacy and this checklist whenever telemetry or IAP is added.
