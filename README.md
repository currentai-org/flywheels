# The AI commons flywheels

An interactive explorer for Current AI's flywheels. The commons flywheel stays fixed in the middle. The outer loops (funders, Alpha, compute) switch in around it, and every step opens a short deep dive in the side panel.

![All four flywheels in the explorer](docs/preview.jpg)

## Look at it

Open `index.html` in a browser. There is no build step and nothing to install. `roadmap.html` is the roadmap and `pipeline.html` the partner pipeline.

To serve it locally instead:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

Every view has its own link, so you can send someone straight to a loop or a step:

- `#commons`, `#funder`, `#alpha`, `#compute`, `#all`
- `#compute/pledge`, `#alpha/customize`, and so on

## Change the words

Everything a reader sees lives in [`assets/data.js`](assets/data.js): step names, box subtitles, side-panel text, legend labels and links. Edit it and reload; the diagram redraws itself.

A few layout fields sit next to the words:

| Field | What it does |
| --- | --- |
| `sub` | Box subtitle, one string per line |
| `angle` | Where a commons step sits on its circle (degrees; -90 is the top) |
| `frac` | Where an outer-loop step sits along its loop (0 is the start, 1 the end) |
| `bulge` | How far an outer loop swings out from the commons flywheel |
| `w`, `h` | Box size, when the words need more than the default 150 × 54 |
| `label.at` | Where a loop's label ("Capital for the commons") sits |
| `extras` | Shortcut lines, such as "Funder backs a bet" |

If you lengthen a subtitle, widen its box (`w`) or split it over two lines and set `h: 72`.

## How it is built

- `index.html`: the page.
- `assets/data.js`: content and layout.
- `assets/geometry.js`: circle and arc maths. Each outer loop is an arc of a circle through the two commons steps it joins, so every loop reads as a clean circle.
- `assets/app.js`: draws the SVG, switches loops, fills the side panel and keeps the URL in step.
- `assets/styles.css`: styles, including dark mode and reduced motion.
- `roadmap.html`, `assets/roadmap.js`, `assets/roadmap.css`: the roadmap page, which reads `roadmap/roadmap.js`.
- `scripts/pull-roadmap.mjs`: sheet to `roadmap/`; `scripts/pull-partners.mjs`: Notion to `data/`.
- `assets/processes.js`: the repeatable process behind each step (what the partner does, what we do, when it is done) and the kinds of contribution. Draft wording; edit freely.
- `assets/partners-model.js`: joins the Notion pull with the flywheel enrichment, for both pages.

Plain HTML, CSS and JavaScript, no dependencies.

## Partner pipeline

`pipeline.html` is a dashboard of the Potluck Partner Tracker in Notion, with three views:

- **Stages**: one column per stage (Inbound, Radar, Developing, Confirmed, Live, Deferred).
- **Flywheels**: where each partner sits in the flywheels, step by step, and a "Needs a placement" queue with a suggested step for each partner. Above it, a ledger of contributions by where they land in the commons flywheel: pledged, delivered, or in the commons (open and usable by anyone).
- **Notion (raw)**: the rows exactly as pulled, with nothing added. Click a column to sort.

Filters cover owner, contributor type, milestone, flywheel and roadmap item. A row needs attention when it is past Inbound with no owner or no flywheel placement, owned and untouched for 14 days (30 once Live), Confirmed or Live with no roadmap item, or naming a roadmap item that doesn't exist.

Click any partner for its Notion fields and, beside them, its place in the flywheels:

- **Placements**: a step in any flywheel (Alpha · Pilot, Funders · Match, Commons · Invite…), with a status (proposed, active, done, declined) and a note. Each shows that step's process: what they do, what we do, and when it is done.
- **Contributions**: kind, what, amount, the roadmap item it builds, status, date, and whether the partner can see it. Each says where it lands in the commons.
- **Next step** and a date.

### Set up

Partner data is private and this repo is public, so the data never goes into git. Each person pulls it to their own machine:

1. Create an internal integration at [notion.so/profile/integrations](https://www.notion.so/profile/integrations) and copy its token. Read access is enough to look; to share your flywheel edits with the team it also needs **Update content**.
2. On the tracker in Notion, open **⋯ → Connections** and add the integration.
3. Put `NOTION_TOKEN=…` in a `.env` file at the repo root.
4. Run `node scripts/pull-partners.mjs` (Node 22 or later).
5. Run `node scripts/serve.mjs` and open [localhost:8000/pipeline.html](http://localhost:8000/pipeline.html).

The pull writes `data/partners.local.js`. Flywheel edits save to `data/enrichment.local.js`. Both `data/` and `.env` are gitignored. The pull copies only pipeline fields: names, stages, owners, types, milestones, offer, ask, reach and status notes. Contact details (POC names and emails, press contacts, social handles) stay in Notion.

You can also open `pipeline.html` without the server. Edits then stay in that browser until you start the server, and the page says so.

### Share edits through Notion

Flywheel edits start on your machine. To put them in the tracker, where teammates pick them up on their next pull:

```sh
node scripts/push-enrichment.mjs            # shows what would change; writes nothing
node scripts/push-enrichment.mjs --write    # writes it to Notion
```

Each partner row gets `Flywheel`, `Flywheel step`, `Next step`, `Next step date`, `Contributions` (one line each, for reading in Notion) and `Flywheel data` (the full record as JSON, which the pull reads back). If the tracker lacks those columns, the script says so; add them in Notion, or run once with `--write --create-properties`. It only pushes partners edited since the last push, and skips any whose Notion copy is newer, so pull first. Whichever copy was edited last wins.

### How the pipeline, flywheels and roadmap connect

- A partner's **Roadmap items** (from Notion) suggest a placement: a compute item (epic F7) suggests Compute · Pledge, any other item suggests Commons · Showcase, where work lands in Alpha.
- A **contribution** can name the roadmap item it builds. If that item is live on the roadmap and the contribution isn't yet marked as in the commons, the editor asks whether it should be.
- On `roadmap.html`, each item's partner list shows where those partners sit in the flywheels, when your enrichment file is present.
- The **Partner lens** shows a partner's items on the public roadmap; items that are hidden or misspelled stay in the staff-only box.

### The partner layer in the explorer

On a machine with the pulled data, the explorer shows a **Partner layer** switch beside the tabs. It is off whenever you open a new tab, so demos stay clean, and turning it off hides everything below at once. With it on:

- each step shows how many partners are placed there;
- each step's panel adds its process, the partners at that step, and (on commons steps) the contributions landing there;
- the **Partner lens** picks one partner, lights up their steps and shows what that partner could see: confirmed steps and the contributions marked as shareable. Proposed steps, notes and owners stay in a separate staff-only box. This is the groundwork for showing partners their own place in the flywheel.

On the public site the data files are missing, so neither the switch nor any partner detail appears.

## Roadmap

`roadmap.html` is the AI Potluck roadmap: every item in the open stack, by status, with three views. *By status* is the old aipotluck.org/roadmap-v2 board. *Open asks* shows items looking for a partner and items nobody has started. *Claude parity* shows everything Claude does, by how far along the open version is. The numbers along the top give where the roadmap stands, and the bar below them gives estimated person-hours against committed capacity. Click a segment or a card to open an item.

Links keep their view, so you can send someone straight to one: `#view=asks`, `#view=claude`, `#status=live`, `#epic=F7`, `#item=rag`.

### Where the data comes from

The roadmap is edited in the [AI Potluck Roadmap sheet](https://docs.google.com/spreadsheets/d/1Mb4c37DQDnvcCbFM9QMi39bmU050PMcQhhX9PvfZV1I). To refresh the page, run:

```sh
node scripts/pull-roadmap.mjs
```

This reads the sheet's Potluck Roadmap, How to read, Organizations and Epics tabs through Google's CSV export. The sheet is shared by link, so it needs no token. If you're offline, download those tabs as CSV into a folder and run `node scripts/pull-roadmap.mjs --from that-folder`.

It writes two kinds of file:

| File | What is in it | In git? |
| --- | --- | --- |
| `roadmap/roadmap.json` | Rows marked `display_in_public_roadmap = yes`, public fields only | Yes, commit it |
| `roadmap/roadmap.js` | The same data, loadable from `file://` | Yes, commit it |
| `data/roadmap.local.js` | Hidden rows, plus owner, health, notes and status notes for every row | No |

The public files never carry owners, health, notes or status notes: those can name people, vendors and open security work. To publish a row, set its `display_in_public_roadmap` cell to `yes` and pull again. The script warns about duplicate names, unknown statuses or stages, and dependencies that name no item.

When `data/roadmap.local.js` is on your machine, the page shows hidden items and an *Internal* section on each item.

### Partners on the roadmap

The Potluck Partner Tracker has a *Roadmap items* field. It holds the names of the roadmap items a partner contributes to or is asked for, spelled exactly as in the sheet's `name` column. When `data/partners.local.js` is present (see *Partner pipeline*):

- each roadmap item lists its partners and their stage, linking to the partner on `pipeline.html`;
- items looking for a partner, with nobody at Developing or later, are flagged;
- the pipeline flags Confirmed and Live partners with no roadmap item, and any name in *Roadmap items* that matches no item;
- the pipeline can filter by roadmap item.

What a contributor says they bring (the contribution form's builder options: *Benchmarking / eval*, *Compute* and so on) belongs in the separate *Offers* field, not here. *Roadmap items* is where we judge they belong. The pipeline shows Offers as *Says they offer*, with its own filter. Any orange tag or form option name still in *Roadmap items* is read as an offer, never as a roadmap item, so it can't raise a "not on the roadmap" flag or satisfy "no roadmap item".

The pull finds *Roadmap items* and *Offers* by their Notion property ids, so renaming either field in Notion doesn't break it.

Notion allows 100 options on a field, and the roadmap already has more items than that, so the field only offers the names in use. Type a new name to add it, and if the pipeline flags it as not on the roadmap, correct the spelling.

### From aipotluck.org

This page replaces `/roadmap-v2` in the aipotluck.org repo, and is maintained here from now on. It keeps the board, the stage groups, the item details and the person-hours bars. It drops the gap-map pills, which matched product names against the Gap Map catalog at build time. The sheet and its columns are unchanged, so aipotluck.org's own import still works if it is ever run again.

## Publish it

In the repository settings, open **Pages**, choose **Deploy from a branch**, and pick `main` with the root folder. The site appears at `https://currentai-org.github.io/flywheels/`.
