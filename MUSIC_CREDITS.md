# Music credits (CC0)

Background-music beds in `audio/music/`. All sources are **CC0 1.0** (public domain) as listed on the download page. Commercial / App Store use is allowed. Attribution is not required by CC0; we keep this list so we remember where the files came from.

Shipped files are 96 kbit/s stereo MP3 transcodes (iOS WKWebView does not decode OGG). The transcode is still CC0.

| File | Used as | Title | Author | Source | License |
|------|---------|-------|--------|--------|---------|
| `bgm_space.mp3` | Open space / flight (pool A) | Background space track (“My Very Own Dead Ship”) | yd | https://opengameart.org/content/background-space-track | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_space_b.mp3` | Open space / flight (pool B) | Space Music: Out There | yd | https://opengameart.org/content/space-music-out-there | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_space_c.mp3` | Open space / flight (pool C) | Another space background track (“Observing The Star”) | yd | https://opengameart.org/content/another-space-background-track | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_world_mira.mp3` | Mira, Vesper | Forest Ambience | TinyWorlds | https://opengameart.org/content/forest-ambience | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_world_cinder.mp3` | Cinder | Factory ambiance | yd | https://opengameart.org/content/factory-ambiance | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_world_sorn.mp3` | Sorn | Desert theme | yd | https://opengameart.org/content/desert-theme | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_world_dusk.mp3` | Dusk | Dungeon Ambience | yd | https://opengameart.org/content/dungeon-ambience | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `bgm_world_selene.mp3` | Selene | Shrine | yd | https://opengameart.org/content/shrine | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |

SFX remain procedural in `src/game/audio.js` (no third-party samples).

## How to add another world

1. Drop a **CC0** seamless loop at `audio/music/bgm_world_<key>.mp3` (1–4 minutes, stereo, ~96 kbps). Prefer MP3 so iOS can decode it. Verify the license on the download page before using.
2. Map the overworld key in `AUDIO.BGM_WORLD` (`src/game/audio.js`):
   - own bed: `newworld: "newworld"`
   - share an existing biome: `newworld: "mira"` (or `cinder` / `sorn` / `dusk` / `selene`)
3. Add a row here and in `license.html`.
4. Rebuild (`python3 build.py` / `npm run bundle`) so `scripts/build_mobile.py` copies `audio/` into `mobile/www/audio/`.

Unlisted planet keys fall back to the Mira bed. Open space rotates among A/B/C (`bgm_space`, `bgm_space_b`, `bgm_space_c`): a new pick on first space this session and on leaving a planet, then every ~4.5 minutes while staying in space (crossfade via `setBgm`). Mute (`s.musicMuted`) stops BGM.

Current aliases: **Vesper** shares Mira (temperate / living).
