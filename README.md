# The AI commons flywheels

An interactive explorer for Current AI's flywheels. The commons flywheel stays fixed in the middle. The outer loops (funders, Alpha, compute) switch in around it, and every step opens a short deep dive in the side panel.

![All four flywheels in the explorer](docs/preview.jpg)

## Look at it

Open `index.html` in a browser. There is no build step and nothing to install. `ways-in.html` shows how each kind of partner gets in, `demos.html` lists every demo, `roadmap.html` is the roadmap, `pipeline.html` the partner pipeline and `movement.html` how fast things move through it. `demos/ecosystems/demo.html` tests whether the commons flywheel turns on open data from ecosyste.ms (see its [README](demos/ecosystems/README.md)).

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
- `scripts/pull-roadmap.mjs`: sheet to `roadmap/`; `scripts/import-partners.mjs`: Notion connector rows to `data/` (or `scripts/pull-partners.mjs`, the same through the API with a token). Each saves a dated snapshot through `scripts/history.mjs`. `scripts/partner-fields.mjs` lists the tracker fields that are kept.
- `movement.html`, `assets/movement.js`, `assets/movement.css`: the movement page, which reads `data/history.local.js` from `scripts/build-history.mjs`.
- `assets/processes.js`: the repeatable process behind each step (what the partner does, what we do, when it is done) and the kinds of contribution. Draft wording; edit freely.
- `assets/partners-model.js`: joins the Notion pull with the flywheel enrichment, for both pages.

Plain HTML, CSS and JavaScript, no dependencies.

## Ways in

[`ways-in.html`](ways-in.html) is the layer between the flywheels and the product. Each row is one way in for one kind of partner: the flywheel step it turns, the process (who it is for, what happens, what they get back, whether they serve themselves or it comes through us), and where they meet it on aipotluck.org, currentai.org or in Alpha. Pick a row to see a clickable mock-up of that page, badge or button.

Below the rows:

- **Coverage:** every flywheel step with the ways in that feed it, so a step nobody can reach stands out.
- **Trust ladder:** how a newcomer earns more responsibility, from guest to host.
- **Prior art:** how other open platforms list the people who build on them.
- **Open questions** still to decide.

The paths, ladder, prior art and questions live in [`assets/ways-in-data.js`](assets/ways-in-data.js); the mock-ups live in [`assets/ways-in.js`](assets/ways-in.js). Paths marked `proposed` are ideas, not yet how we work, and show with a dashed border. Names and figures in brackets in the mock-ups are placeholders.

Each step's side panel in the explorer lists its ways in under "Ways in here", and `ways-in.html#<path id>` (for example `#pitch`) links straight to one. With the tracker pulled to your machine (see below), each path also shows which partners would suit it, by contributor type, offer and ask. That staff view is local only, like the rest of the partner layer.

## Run the partner pipeline

The partner pages are a working tool. Start it with one command:

```sh
node scripts/serve.mjs      # then open http://localhost:8000/today.html
```

Partner data comes in by hand, through the Notion connector: ask Claude to read the tracker, save the response, and import it (see [Set up](#set-up)). There is no Notion token to manage, which keeps the tool easy to copy and run locally. Import about weekly: each import saves a snapshot, and the history is built from them.

The server syncs the rest on start and every six hours: it pulls the public roadmap, saves its snapshot and rebuilds the history. **Sync now** on the Today page does the same, and `node scripts/sync.mjs` runs it once without the server. `--no-sync` turns the automatic sync off.

Start at **Today**. It lists what needs a person, with the action beside each row:

- **Place**: partners past Inbound with no flywheel step. Accept or decline a suggested step in one click.
- **Advance**: steps still proposed on partners that have moved past Radar. The rule: Radar means proposed, past Radar means active.
- **Qualify**: inbound waiting longer than five working days.
- **Chase**: no owner, gone quiet, or Confirmed/Live with no roadmap item.
- **Moved**: stage changes in the last seven days.

The other partner pages each answer one question. Pipeline: where is everyone? Grid: who is next to whom? Movement: is it turning? The first time, Today shows a three-step setup instead. [docs/ux-plan.md](docs/ux-plan.md) has the reasoning, and what stays manual on purpose (pushing to Notion, above all).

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

Partner data is private and this repo is public, so the data never goes into git. Each person imports it to their own machine, through Claude's Notion connector. No token, no integration to set up:

1. Ask Claude (with the Notion connector) to run this query on the tracker's data source and save the raw JSON response as `data/import/tracker.json`:

   ```sql
   SELECT id, url, createdTime, "Last edited time", "Partner", "Partner Status",
     "Contributor Type", "Milestone", "Source", "MOU Status", "NDA signed",
     "Relationship Owner", "date:Inbound Date:start", "Website", "Reach", "Offers",
     "Offer", "Ask", "Status Notes", "Roadmap items"
   FROM "collection://<tracker data source id>"
   ```

   The connector gives owners as user ids. The first time, also ask for the connector's user list (`get-users`) and save it as `data/import/users.json`.
2. Run `node scripts/import-partners.mjs data/import/tracker.json --users data/import/users.json` (Node 22 or later). Names are remembered after that, so later imports need only the tracker file.
3. Run `node scripts/serve.mjs` and open [localhost:8000/today.html](http://localhost:8000/today.html).

The import writes `data/partners.local.js` and a dated snapshot. Flywheel edits save to `data/enrichment.local.js`. `data/` is gitignored. Only pipeline fields are kept (`scripts/partner-fields.mjs`): names, stages, owners, types, milestones, offer, ask, reach and status notes. Contact details (POC names and emails, press contacts, social handles) are dropped even if the response holds them, so it's still best to leave them out of the query.

If you'd rather keep a token, `scripts/pull-partners.mjs` does the same through the Notion API: make an internal integration at [notion.so/profile/integrations](https://www.notion.so/profile/integrations), add it to the tracker under **⋯ → Connections**, and put `NOTION_TOKEN=…` in `.env` (also gitignored). With a token set, the server's sync pulls the tracker too.

You can also open `pipeline.html` without the server. Edits then stay in that browser until you start the server, and the page says so.

### Share edits through Notion

Flywheel edits start on your machine. To put them in the tracker, where teammates pick them up on their next import:

```sh
node scripts/push-enrichment.mjs            # shows what would change; writes nothing
node scripts/push-enrichment.mjs --write    # writes it to Notion
```

Each partner row gets `Flywheel`, `Flywheel step`, `Next step`, `Next step date`, `Contributions` (one line each, for reading in Notion) and `Flywheel data` (the full record as JSON, which the import reads back). If the tracker lacks those columns, the script says so; add them in Notion, or run once with `--write --create-properties`. It only pushes partners edited since the last push, and skips any whose Notion copy is newer, so import first. Pushing goes through the Notion API, so this one step needs a token with **Update content**; or ask Claude to make the same edits through the connector. Whichever copy was edited last wins.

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

## The atlas

`atlas.html` puts every partner on one grid as a generated portrait, placed by what they bring. Each partner becomes a vector: word weights from what they offer and ask and from the tracker's notes, plus contributor type, offers, the stack layer of their roadmap items and their flywheel placements. A small t-SNE in the browser lays the vectors out so that partners who say similar things sit side by side. The cloud is settled onto the grid, split into neighbourhoods (named by the words that set them apart, and counted: a busy neighbourhood with nobody live is a gap), and outlined. Hover a portrait to see the partners nearest to it: the conversations waiting to happen. Arrange the same people by stage, type or flywheel to watch them regroup.

Portraits are drawn by `assets/portrait.js` from the tracker's fields, never from photos, and figures are white and ink, so one is no one's likeness. One rule runs through the drawing: colour means role, strength means stage, shape means who. The ground is the contributor type's tone (Builder sky, Connector coral, Funder pink) at every stage. The picture gets more solid as the partner moves: Inbound is a dashed outline on a pale ground, Radar is drawn in, Developing gets full colour, Confirmed a solid body, Live a frame and a lime halo. The table in front of each figure has one fixed place per flywheel (commons a ring, funders a diamond, Alpha a triangle, compute a square), marked where the partner is placed. Initials sit on the body where the portrait is big enough. Nothing is coloured at random. Today, the pipeline and the weave show the same faces.

## The look

Every page wears the AI Potluck design system (`assets/potluck-theme.css`), taken from `currentai-org/aipotluck.org`: the Alpha theme's colour ladder and the three pattern tones (`packages/alpha-ds/src/tokens/`, `web/src/lib/alpha-landing/looks/bold/bold.css`), Plus Jakarta Sans with DM Mono labels and Noto Serif headlines, sharp corners and hard ink rules. The masthead's live octagon field (`assets/potluck-field.js`) is a plain-canvas port of the Potluck site's new-chat and closing-section backdrops. Every page has a light / dark / auto switch and a ⌘K finder for pages and partners. Fonts load from Google Fonts; offline, the pages fall back to system fonts.

## The weave (once "the potluck grid")

`weave.html` (the old `potluck.html` redirects here) draws every placement as one cloth on one screen. The warp, running down, is the steps of the flywheels in the order work moves, each flywheel in its own tone. The weft, running across, is the layers of the stack (`assets/potluck-layers.js`). A partner's portrait sits on the crossing of its step and its layer; a crossing with nobody on it is bare cloth, so the gaps show at a glance, with counts along both edges. Along each layer a thread joins one occupied step to the next, and the knot on it opens the conversation between the neighbours either side. Click a face for the partner, what they pick up and what they hand on. Hover one to light every crossing they sit on.

Each placement is a stretch of line drawn across its step in the partner's own hand, and every stretch meets its neighbours at the folds between columns, like an exquisite corpse. Solid is active, dashed is proposed, a dot is done. Click a line for the partner and its conversations with its neighbours either side; click a knot on a fold for the conversation across it. It reads the same local files as the pipeline, so it shows nothing on the public site.

## Are the wheels turning?

`movement.html` shows how partners and roadmap items move through the flywheels, week by week:

- **Last four weeks**: new inbound, qualified (left Inbound), moved forward, reached Confirmed, went Live, each against the four weeks before; and median days from arrival to Confirmed.
- **By flywheel step**: Map (roadmap items added), Discover (new partners, share qualified within 14 days), Invite (reached Confirmed, median days), Build (items started building), Showcase (items gone live, partners gone Live). Funder, Alpha and Compute steps appear once placements reach Notion through `push-enrichment.mjs`; each import then records them.
- **Partners at each stage, end of week**: a stacked bar per week.
- **Moves per week**: the same counts as a table.
- **Not moving**: partners at Radar, Developing or Confirmed whose stage hasn't changed in 30 days.

The contributor type filter turns the page into the Funder flywheel's view.

### Where the history comes from

Notion records no date for a stage change. So every import also saves a small dated snapshot (`partners/YYYY-MM-DD.json`, and `roadmap/YYYY-MM-DD.json` from `pull-roadmap.mjs`), and `build-history.mjs` compares consecutive snapshots to find the moves:

```sh
node scripts/import-partners.mjs data/import/tracker.json   # also saves today's snapshot
node scripts/pull-roadmap.mjs                               # same, for roadmap item statuses
node scripts/build-history.mjs                              # snapshots -> data/history.local.js
```

A move is dated by the row's last edit when that falls between two imports, so import at least weekly. A second import on the same day replaces the first. The first snapshot is only a baseline.

For the time before your first snapshot, Notion's version history has the moves. The public API can't read it, but the Notion MCP server's `get-version-changes` tool can, a week at a time. Ask Claude to call it on the tracker for each week you want and save each response as JSON in one folder, then run `node scripts/import-notion-changes.mjs that-folder`. It keeps only partner, time and stage; contact details are dropped. Stages renamed since (Exploring, Negotiating) are mapped in `scripts/history.mjs`.

### Why the data stays local

Organizations are careful about where their partner data lives, and they should be. A list of who they are talking to, at what stage, is commercially and politically sensitive. So this dashboard is a set of files you run on your own machine, and you import your own data into it. There is no server, database or hosted copy to trust.

- The repo holds only code and the public roadmap. Partner data and its history live in `data/`, which is gitignored.
- Snapshots go to the folder in `FLYWHEELS_HISTORY`, or `data/history` if that isn't set. To share one history across a team without new infrastructure, point it at a folder your organization already trusts (a shared drive, say) and have one person import weekly.
- Nothing is sent anywhere except the public roadmap sheet read. Partner data arrives by hand, through the Notion connector you already use, so there is no token to store or leak.

Another organization can fork the repo, import from its own tracker, and keep everything on its own machines.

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

The API pull finds *Roadmap items* and *Offers* by their Notion property ids, so renaming either field doesn't break it. The connector query names columns, so after a rename, update the query and the name in `scripts/partner-fields.mjs`.

Notion allows 100 options on a field, and the roadmap already has more items than that, so the field only offers the names in use. Type a new name to add it, and if the pipeline flags it as not on the roadmap, correct the spelling.

### From aipotluck.org

This page replaces `/roadmap-v2` in the aipotluck.org repo, and is maintained here from now on. It keeps the board, the stage groups, the item details and the person-hours bars. It drops the gap-map pills, which matched product names against the Gap Map catalog at build time. The sheet and its columns are unchanged, so aipotluck.org's own import still works if it is ever run again.

## Publish it

In the repository settings, open **Pages**, choose **Deploy from a branch**, and pick `main` with the root folder. The site appears at `https://currentai-org.github.io/flywheels/`.
