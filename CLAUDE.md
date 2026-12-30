# Space Hauler
Version: sources `ios/space_hauler/space_hauler.xcodeproj/project.pbxproj` (MARKETING_VERSION, CURRENT_PROJECT_VERSION) and git tags; release file `backlog/v1.1.0.md`; intake `backlog/<date>.md`; user items `backlog/STAKEHOLDER.md`.

- Trunk: `main`. Push only when the user asks.
- Read `OVERWORLD_HANDOFF.md` before touching planet surfaces. `STATUS.md` (parent folder) and `ROADMAP.md` are July history, not current.
- Read `ARCHITECTURE.md` before adding or moving code: its rules bind every worker.
- Edit `src/`, never `game.html` or `mobile/www/`: both are generated.
- CHECK: `python3 build.py --check` must be ALL GREEN; commit the rebuilt `game.html` with the source.
- Never break old saves: `ensureSave` migrates, never wipes.
- Worktree slots: `/Users/dstrading/code/game_dev/space_hauler_wt/<1-3>`, ceiling 3. Create with `git worktree add --detach <slot> main` if missing.
- Browser checks: serve over HTTP on your own port, `game.html?qa_land=<world>&v=<n>`; stop only the server you started.
