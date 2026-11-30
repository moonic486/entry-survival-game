# entry-survival-game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/moonic486/entry-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/moonic486/entry-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberwild: an original survival game for the browser — gather, build a campfire and shelter, and survive the wolves that come with the dark.

## Run it

```sh
# play it: serve game/ and open http://localhost:8080
node serve.ts

# build the judged output (game/, screenshots/ and dossier.json) into out/
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts
```

Emberwild is played with the keyboard and mouse: **WASD** to walk, **click** a tree, stone outcrop,
berry bush or fibre clump to gather it, **C** to open the crafting bench and build a campfire or a
shelter, **E** to eat a berry, **F** to feed the fire, and **click a wolf** with a spear to drive it
off. Gather by day, raise a fire before dusk, and survive three nights.

The screenshots come from the game's own `?shot=cover|night|craft|threat` scenes, rendered in a
headless browser from `game/` at 1280x800.

---

<sub>Entered on [make.fun](https://make.fun/?ref=caski&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
