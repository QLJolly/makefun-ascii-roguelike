# makefun-ascii-roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/QLJolly/makefun-ascii-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/QLJolly/makefun-ascii-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

When the Mountain Calls — an original desktop browser ASCII roguelike. One @ adventurer crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets a single quest: recover the Sunstone Relic, break the curse of the Hollow Bell, or drive out the Stonehorn Beast. A true clue carved in region 2 names the target and the gear the road demands; a lantern parts the mist, a rope crosses the broken bridge, a warm cloak holds off the frost, and a pick clears the rubble that seals the summit. The pass changes behind you — rockfalls seal old routes, new side passages open, and fresh foes wander in. Ordinary encounters are genuinely tactical: wolves hunt in packs, crows hit and run, bandits throw knives down corridors, and every turn you choose between fighting in a doorway, spending a torch, throwing a stone, smoking out, or resting to catch your breath. Death ends the run; returning to the trailhead with the quest done wins it.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network request — the game is plain static files under `game/`.

Play with arrow keys, WASD or hjkl (one turn per keypress), `.` to wait and rest, `1`-`4` to use torch, ration, smoke bomb or throwing stone, `P` to pause, `R` to restart, `N` for a new seed. `?seed=N` fixes the mountain; `?shot=start|encounter|return|end&seed=N` stages a screenshot scene.

---

<sub>Entered on [make.fun](https://make.fun/?ref=qjsvexkp&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
