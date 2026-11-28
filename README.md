# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/leisdat/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/leisdat/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar ranks every protocol in the sealed DefiLlama snapshot whose record carries no token yet, by what its token launch would be worth, and gives each one a concrete farm plan. A protocol is ranked only when it is pre-token on the record and not a wrapped, staked or bridged product of a token that already trades (144 such records are excluded, not ranked). The house watchlist (TVL at or above $50M) is covered 40/40; below the floor, every protocol passing the same rule is ranked, 178 rows in all, with no top-N cut.

Implied value (model radar-2) prices TVL against live peers: each category's median market-cap-to-TVL among its tokenized protocols in the same snapshot, winsorized and shrunk toward the global median, then adjusted for 7-day TVL growth and for how long the protocol has run with no token. The snapshot carries no fees or revenue field, and the dashboard says so rather than inventing one. The dashboard is a static page with no network: a sortable, filterable board (category, chain, watchlist/early tier, search), a detail view per protocol that recomputes its own implied value from the published inputs, the peer-multiple table, and a separate view of protocols that already trade. Every row's farm plan is six concrete steps with capital, gas, cadence and hold time, generated from the protocol's category, primary chain, TVL and age.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22.18 or later, standard library only. The run writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`, and is deterministic: two runs write identical bytes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=g6xddrrd&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
