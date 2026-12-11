# Using flywheels to run the partner pipeline

## What was wrong

- Eight pages in one flat nav, with no place to start.
- Five scripts to run by hand, in the right order, before anything shows.
- Placing a partner in a flywheel meant opening each one and editing it.
- Nothing said what needs a person today.

## The shape now

The tool does the routine work. A person makes the calls only a person can make.

1. **One command.** `node scripts/serve.mjs` syncs on start and every six hours: pull the tracker, pull the roadmap, save a snapshot, rebuild the history. A **Sync now** button does the same from the page. `node scripts/sync.mjs` runs it once without the server.
2. **One place to start: Today.** `today.html` is a queue, not a dashboard. Four lists, each with the action beside the row:
   - **Place**: partners past Inbound with no flywheel step. The tool suggests steps from type, offers and roadmap items; accept or decline in one click.
   - **Qualify**: new inbound past the five-working-day triage window.
   - **Chase**: no owner, gone quiet, or Confirmed/Live with no roadmap item.
   - **Moved**: what changed stage in the last seven days, so the weekly meeting starts from facts.
   When nothing is set up, Today is the setup checklist.
3. **Two groups in the nav.** *The model* (Flywheels, Ways in, Demos, Roadmap) is public and explains the strategy. *Partners* (Today, Pipeline, Grid, Movement) is the working tool and needs local data. One file, `assets/nav.js`, draws it on every page.
4. **Each partner page answers one question.** Today: what needs me? Pipeline: where is everyone? Grid: who is next to whom? Movement: is it turning?

## What stays manual, on purpose

- Accepting a placement. Suggestions are cheap and often wrong.
- Pushing to Notion (`push-enrichment.mjs --write`). The tracker is shared.
- Qualifying inbound. The tool lists; a person decides.

## Later

- A partner's own page: its line through the flywheels, with dates.
- Suggested stage changes from Status Notes (e.g. "MOU signed" → Confirmed).
- One config file for tracker id, field names and stages, so another organization can adopt it.
