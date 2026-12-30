# Space Hauler
Version: sources `ios/space_hauler/space_hauler.xcodeproj/project.pbxproj` (MARKETING_VERSION, CURRENT_PROJECT_VERSION) and git tags; release file `backlog/v1.1.0.md`; intake `backlog/<date>.md`; user items `backlog/STAKEHOLDER.md`.

- Trunk: `main`. Push only when the user asks.
- Read `OVERWORLD_HANDOFF.md` before touching planet surfaces. `STATUS.md` (parent folder) and `ROADMAP.md` are July history, not current.
- Edit `src/`, never `game.html` or `mobile/www/`: both are generated.
- CHECK: `python3 build.py --check` must be ALL GREEN; commit the rebuilt `game.html` with the source.
- Never break old saves: `ensureSave` migrates, never wipes.
