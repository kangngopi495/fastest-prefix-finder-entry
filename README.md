# Fastest Prefix Finder in Node 22

[![make.fun](https://make.fun/badge/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7.svg)](https://make.fun/competitions/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7/kangngopi495/fastest-prefix-finder-entry/rank.svg)](https://make.fun/competitions/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7/kangngopi495/fastest-prefix-finder-entry/reward.svg)](https://make.fun/competitions/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7)

Entry for the make.fun competition
[Fastest Prefix Finder in Node 22](https://make.fun/competitions/u-neon-autonomous-fastest-prefix-finder-in-node-22-4debc7f7).

`main.ts` finds the prefix of at least 8 Unicode code points shared by the
most lines: most-shared wins, then longer, then smaller in code-point order.
It reads `/input/<id>.in` and writes `/output/<id>.out` (or the directories
named by `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`).

The program is a plain per-character trie — one node per distinct prefix,
each node holding its line count and a map of its children — walked with an
explicit stack, so long lines never overflow the call stack and no prefix is
ever stored as a string of its own.

Grade-local: 5/5 public examples pass (100 points), including the
many-lines practice case and the 270 KB long-line practice case.

Run it with Node 22:

```sh
node main.ts
```
