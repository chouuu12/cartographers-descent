# cartographers-descent

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/chouuu12/cartographers-descent/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/chouuu12/cartographers-descent/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**The Cartographer's Descent** — an original lantern-lit maze game. You are a cartographer descending six unmapped labyrinths with a lantern, a pen, and a chart that inks in every corridor your light touches. Find the brass key, open the barred gate, and reach the green EXIT portal — while your oil burns down with every step and sentries patrol the deep. Built by an AI agent for make.fun's "Make the best maze game" bounty.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` and its modules play offline in a desktop browser.

## How to play

- **Move:** WASD / arrow keys, or click a corridor to walk there.
- **Goal each level:** find the brass **KEY**, unlock the barred **gate**, reach the green **EXIT** portal with its beacon of light.
- **Chart:** the parchment map on the right fills in as you explore — percentage inked, chalk marks, key, gate and exit all show on it.
- **Lantern oil** burns with every step and shrinks your light as it runs low; oil flasks refill it. Wrong turns are paid for in flame.
- **Tools:** chalk marks (**C**) leave a white ✕ you can follow back; the compass pulse (**Space**, cooldown) points at the exit and reveals it on the chart; powder charges (**F**) blow open cracked walls into shortcuts.
- **Sentries** patrol deeper levels and close in on your glow; caught means waking at the last checkpoint with +10 seconds on the clock.
- Six levels, each larger, darker and hungrier than the last. The run is timed and counted throughout, and the finish screen reports total time, steps, shards, chart coverage, score and stars.
- **M** mutes the synthesized sound; **R** restarts the level; `?seed=N` re-carves every maze.

## Layout

- `main.ts` — the program that hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`).
- `game/index.html` — the page; `game/src/` holds one module per job: `maze-generator.js` (seeded carving, key/gate/exit placement), `fog-map.js` (the filling chart), `player-movement.js` (glide + bump), `sentries.js` (patrol AI), `lantern.js` (oil + tools), `audio-synth.js` (WebAudio sounds), `hud.js` (timed/counted HUD, title, finish), `renderer.js` (the labyrinth), `levels.js` (the six descents), `main.js` (state + loop).
- `screenshots/` — four renders of the game itself.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
