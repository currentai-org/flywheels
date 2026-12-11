# Commons flywheel on ecosyste.ms data (demo)

Does the AI commons flywheel (currentai-org/flywheels) turn on open data from ecosyste.ms? Short answer: half a turn. Map, Discover and Match run on real data. Invite and the funder loop stall for AI. Build, Showcase, Alpha and Compute are dark, because ecosyste.ms doesn't see them.

## Files

- `sample.json`: the sample, read by hand from ecosyste.ms pages on 2026-12-11, with the page each number came from.
- `turn.py`: scores each flywheel step and writes `results.json` and `demo-data.js`. Run `python3 -I turn.py`.
- `demo.html`: open in a browser (it reads `demo-data.js`). The wheel shows each step as turns, stalls or dark; below it, the gap ranking, a $100k allocation test and the funder loop.
- `fetch.py`: pulls a fuller sample straight from the ecosyste.ms APIs. Not run yet; see below.

## How each step is measured

| Step | ecosyste.ms data | State |
| --- | --- | --- |
| Map | dependent repos, top committer's share of commits (DDS), funding links, owner kind | turns |
| Discover | topic funds list candidates (PyTorch: 1,692 projects) | turns |
| Invite | fund donations, allocations, invitations | stalls: AI funds hold $0 |
| Build | none | dark |
| Showcase | adoption as a snapshot only | dark |
| Funder · Match | topic funds | turns |
| Funder · Co-design | one split-by-usage formula | stalls |
| Funder · Return | repeat funders, round history | stalls: one funder is 79% of the Python fund |
| Alpha, Compute loops | none | dark |

The gap score and the fragility-weighted split are this demo's own, not ecosyste.ms's. The split by usage uses dependent repos as a stand-in for ecosyste.ms's own weighting.

## Limits

- The session that built this couldn't call *.ecosyste.ms directly (its network settings block those hosts), and the JSON APIs refuse browsers. So the sample was read through a page-reading tool: 25 PyTorch-fund projects, 10 packages, the Python fund's rounds and funders.
- The Python funders page looks older than the fund page: its rows sum to exactly $15,000 less than the fund total.
- One snapshot can't show a loop closing. That needs pulls over time (or timeline.ecosyste.ms).

## Bigger run

From a machine that can reach ecosyste.ms:

```sh
python3 -I fetch.py pytorch keras > sample-full.json
python3 -I turn.py sample-full.json
```
