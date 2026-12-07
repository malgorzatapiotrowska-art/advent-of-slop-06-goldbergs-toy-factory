# Goldberg’s toy factory

Day 6 of [Advent of AI Slop](https://advent-of-slop.quesma.com). A toy factory you build the way you build a town in
an old turn-based strategy game: one painted panorama, a build menu of plans with costs and prerequisites, one
building a day, and resources that come in every morning.

Production buildings (sawmill, gear works, coil tower, paint vats, marble fountain, and the shop that grows into a
guild and then a grand workshop) pay for the contraptions. The contraptions link up into one chain reaction: marble
fountain, zig-zag ramp, domino run, swinging boot, bellows and pinwheel, teapot catapult, teddy conveyor, rocket
elevator and the grand gift wrapper. At the end of each day the machine runs as far as it is built, and every part
the marble gets through makes a toy. Finish the whole machine to win; a plain run takes about 18 days.

**Build** (or `B`), **Pull lever** to watch the machine, **End day** (or `E`). Progress is saved in the browser.
Add `?demo` to the address to see the finished factory.

## Sources

None. The scene, every building and the sounds are drawn and synthesised in code (`src/main.ts`).

## How it was made

Built by Claude (Opus 5.5, model `claude-opus-5-5`) as an agent in a Claude chat session, from a one-line brief:
build it the way towns are built in a classic fantasy strategy game. Vite and TypeScript, from the
[Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template). Token usage was not measured
precisely: on the order of 150k tokens.

```sh
pnpm install
pnpm dev
pnpm build
```
