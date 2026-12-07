# space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Leon-6688/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Leon-6688/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Ember Reach** — a deep-space survey expedition across six star systems. You are the captain of a lone survey ship in the Ember Reach, a stretch of space nobody has fully charted. Survey all 14 planets, recover the 3 lost relics of the First Cartographers, and dock home at Meridian Gate to complete the mission.

The game is a complete, original 2D canvas game with Newtonian flight: thrust and drift you can feel, fuel that makes every route a decision, asteroid mining, station trading, solar flares, and a captain's log that records everything you find. No libraries, no network requests, no build step — just static files that open in a desktop browser.

## How to play

- **Goal:** survey 14 planets, recover 3 relics, then dock at Meridian Gate. Your score is credits earned, survey progress, relics found, and a time bonus.
- **Fly:** `W` thrust, `A` / `D` turn, `S` brake. Click anywhere in space to set the autopilot; click a planet and the ship flies there and scans on arrival. Mouse wheel zooms.
- **Scan:** fly close to a planet and hold `E`. The ring fills, the planet is charted, and its resources are logged. Your ship rides the planet's orbit while scanning.
- **Mine:** press `SPACE` to fire a mining pulse. Asteroids in range shatter into ore and ice shards; fly close and the scoop tractor pulls them in. Ice can be cracked for emergency fuel.
- **Trade:** press `E` near a station to dock — sell cargo, refuel, repair. Fuel costs credits, and every jump between systems burns 25 fuel, so plan your route.
- **Jump:** press `M` for the galaxy map and click a connected system to jump there.
- **Survive:** solar flares drain your hull unless you dock; asteroids hit hard; running dry leaves you adrift until a rescue tug tows you home for half your credits.
- `P` pause, `N` mute, `R` restart.

## Run it

```sh
node serve.ts
```

That serves the game at http://localhost:8080 and opens it in your browser. Or serve `game/` with any static HTTP server and open `game/index.html`.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `game/index.html` — the page; `game/src/` holds the game, one file per job: `config.js` (tuning), `random.js` (seeded galaxy), `world.js` (systems, planets, relics), `ship.js` (flight, fuel, hull, cargo), `input.js` (keyboard and mouse), `audio.js` (synthesized sound), `journal.js` (captain's log and objectives), `render.js` (all drawing), `main.js` (loop, rules, win and lose).
- `screenshots/` — four real renders of the game running: scanning, mining, the galaxy map, victory.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=f1ws7mkx&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
