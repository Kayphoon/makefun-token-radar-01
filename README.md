# makefun-token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Kayphoon/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Kayphoon/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: a Node 22 program (standard library only) that reads the frozen DefiLlama snapshot sealed with the bounty, ranks 200 pre-token protocols by an explainable implied FDV, and writes a fully offline dashboard a reader can search, filter, sort and open row by row.

The board covers all 40 watchlist protocols (TVL at or above $50M, no token recorded) and adds 160 early finds below the floor, chosen by size, honest momentum, newness and category scarcity. Protocols whose token already trades are never ranked; the dashboard shows them apart, at the market's own market cap.

The model (radar-2) is a product of six stated factors, and every row of `board.json` carries its factors and a one-line breakdown, so any reader can recompute any row from the snapshot alone:

- **TVL anchor** — `tvl × (tvl/1e8)^-0.206`, sub-linear, so size alone cannot win the board.
- **Category multiple** — 0.90–1.45 per DefiLlama category, printed in the dashboard.
- **Momentum** — `1 + 0.35 × tanh(clamp(7d TVL change, -80, 300) / 70)`, squashed so a data glitch earns nothing.
- **Maturity** — 0.85–1.15 for years run with no token.
- **Early bonus** — up to ×1.22 for recently listed protocols, decaying over ~16 months.
- **Scarcity** — up to ×1.12 where a category has few pre-token rivals left.

Each row also carries a six-step farm plan built from the protocol's own category and chains — what to do, what it costs, how long it takes — and where the snapshot cannot know a live detail (sub-pools, points rules, vault lists), the step says the official frontend's live rules govern rather than inventing a name.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

The program writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the output directory, and exits non-zero before writing anything if the board it built would fail the gate (a missed watchlist slug, a broken rank order, a farm step outside its bounds, an oversize screenshot). Run it twice: the outputs are byte-identical.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
