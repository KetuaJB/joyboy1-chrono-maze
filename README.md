# joyboy1-chrono-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/KetuaJB/joyboy1-chrono-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/KetuaJB/joyboy1-chrono-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Chrono Maze** — a clockwork labyrinth where you steal back your own seconds. **Five procedurally generated depths**, each with its own colour story: the Brass Halls, the Pendulum Deep, the Gearworks, the Mirror Vault, and the Heart of the Clock. Every depth hides **3 relic keys**; only with all three does the **time gate** open. A **sentinel** patrols the corridors and hunts when you come close — a catch steals 8 seconds and throws you back to the start. Deeper down, **chrono mines** (−3s, red ring) punish greedy shortcuts and paired **mirror portals** fold the labyrinth in half. **Time shards** buy seconds back, sprinting burns chrono charge, a golden arrow always points at your current objective, the quest panel tracks keys, gate and sentinel intent, and the **memory map** only charts where your lantern light has been. Every run is timed, stepped and scored.

## How to play

- **WASD / arrow keys** to move, or **click any corridor** to pathfind there.
- **Shift** sprints (burns chrono charge), **P** pauses, **R** restarts the level, **M** mutes.
- Recover the 3 relic keys, then escape through the time gate before the clock dies.
- Avoid chrono mines (−3s); mirror portals teleport you to their pair.
- Wrong turns cost real time: the clock never stops, and the sentinel is faster than your stroll on deeper levels.

## Structure

- `game/index.html` + `game/style.css` — page, HUD, memory map panel, legend.
- `game/src/maze.js` — seeded procedural generation (recursive backtracker + loop carving), BFS pathfinding, landmark placement.
- `game/src/main.js` — game state, input, sentinel AI, scoring, screenshot poses.
- `game/src/render.js` — canvas drawing: five level themes, lantern-lit corridors, mines, portals, objective arrow, gate, keys, sentinel, minimap.
- `game/src/audio.js` — synthesized WebAudio cues, no audio files.
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`.
- `serve.ts` — dependency-free local server for play-testing.

No libraries, no build step, no network requests: the game is plain static files.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in check:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=6gd6p7wm&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

## Final revision

Brighter one-screen presentation: large hook, named five depths, bigger thief/sentinel/key artwork with labels, and a level-one cover screenshot where the maze, quest, memory map, timer and score all read at a glance.
