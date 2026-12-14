# Using flywheels to run the partner pipeline

## What was wrong

- Eight pages in one flat nav, with no place to start.
- Five scripts to run by hand, in the right order, before anything shows.
- Placing a partner in a flywheel meant opening each one and editing it.
- Nothing said what needs a person today.

## The shape now

The tool does the routine work. A person makes the calls only a person can make.

1. **One command, one import.** `node scripts/serve.mjs` syncs on start and every six hours: pull the roadmap, save a snapshot, rebuild the history. A **Sync now** button does the same from the page. The tracker comes in by hand: Claude reads it through the Notion connector and `scripts/import-partners.mjs` imports the response. No token, so anyone can copy the repo and run it locally. Today shows how old the import is and turns amber after two days.
2. **One place to start: Today.** `today.html` is a queue, not a dashboard. Five lists, each with the action beside the row:
   - **Place**: partners past Inbound with no flywheel step. The tool suggests steps from type, offers and roadmap items; accept or decline in one click.
   - **Advance**: one rule ties Notion's stages to flywheel steps. Radar means a step is proposed; past Radar it should be active. Where a step lags its partner's stage, make it active or drop it.
   - **Qualify**: new inbound past the five-working-day triage window.
   - **Chase**: no owner, gone quiet, or Confirmed/Live with no roadmap item.
   - **Moved**: what changed stage in the last seven days, so the weekly meeting starts from facts.
   When nothing is set up, Today is the setup checklist.
3. **Two groups in the nav.** *The model* (Flywheels, Ways in, Demos, Roadmap) is public and explains the strategy. *Partners* (Today, Pipeline, Grid, Movement) is the working tool and needs local data. One file, `assets/nav.js`, draws it on every page.
4. **Placements are dated.** Each placement records when it took its current status, so time spent at a step can be measured from now on.
5. **Each partner page answers one question.** Today: what needs me? Pipeline: where is everyone? Grid: who is next to whom? Movement: is it turning?

## What stays manual, on purpose

- Accepting a placement. Suggestions are cheap and often wrong.
- Pushing to Notion (`push-enrichment.mjs --write`). The tracker is shared.
- Qualifying inbound. The tool lists; a person decides.
- Importing the tracker. A token would let the server pull on its own, but it is one more secret to set up and guard, and it makes the tool harder to hand to another organization. `pull-partners.mjs` is there for anyone who wants it.

## Later

- A partner's own page: its line through the flywheels, with dates.
- Suggested stage changes from Status Notes (e.g. "MOU signed" → Confirmed).
- One config file for tracker id, field names and stages, so another organization can adopt it.
