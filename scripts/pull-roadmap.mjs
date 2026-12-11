#!/usr/bin/env node
// Pulls the AI Potluck Roadmap Google Sheet into two files:
//
//   roadmap/roadmap.json and roadmap/roadmap.js   public items and public fields; commit these
//   data/roadmap.local.js                         internal fields and hidden rows; gitignored
//
//   node scripts/pull-roadmap.mjs                 read the sheet through its CSV export
//   node scripts/pull-roadmap.mjs --from DIR      read potluck-roadmap.csv, how-to-read.csv,
//                                                 organizations.csv and epics.csv from DIR
//
// The sheet is shared as "anyone with the link can comment", so its CSV export needs no token.
// A row is public when its display_in_public_roadmap cell is "yes". Owners, health, notes and
// status notes never go into the public files: they can name people, vendors and open
// security work, and this repo is public.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { saveRoadmapSnapshot } from "./history.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SHEET_ID = process.env.ROADMAP_SHEET_ID || "1Mb4c37DQDnvcCbFM9QMi39bmU050PMcQhhX9PvfZV1I";
const TABS = {
  items: { file: "potluck-roadmap.csv", gid: "1550713304" },
  guide: { file: "how-to-read.csv", gid: "832737950" },
  orgs: { file: "organizations.csv", gid: "1615554137" },
  epics: { file: "epics.csv", gid: "1455877547" },
};
const PUBLIC_OUT = join(root, "roadmap", "roadmap.json");
const PUBLIC_JS = join(root, "roadmap", "roadmap.js");
const LOCAL_OUT = join(root, "data", "roadmap.local.js");

// Release stages, in order. The sheet stores a stage name and a date on each row;
// this list gives the order and the event each stage is tied to.
const STAGES = [
  { key: "alpha", date: "2026-07-10", event: "AI for Good" },
  { key: "alpha+", date: "2026-07-30", event: null },
  { key: "pre-beta", date: "2026-08-30", event: null },
  { key: "beta", date: "2026-10-30", event: "MozFest" },
  { key: "beta+", date: "2026-11-30", event: null },
  { key: "expanded beta", date: "2027-01-30", event: "FOSDEM" },
  { key: "pre-release", date: "2027-04-15", event: null },
  { key: "release", date: "2027-07-01", event: "Swiss AI Summit" },
];

const HOURS_PER_FTE_YEAR = 2000;

// Fields that may appear in the public files, with the sheet column each comes from.
// The field guide on the page is limited to these.
const PUBLIC_FIELDS = [
  "id", "name", "description", "emoji", "ready_by_stage", "ready_by", "status", "epic",
  "dependencies", "gaps", "os_product", "os_product_url", "os_product_description",
  "os_product_links", "maintainers", "maintainers_url", "compare", "does_anthropic_do_this",
  "does_anthropic_do_this_confidence", "os_options", "location", "display_in_provenance",
  "hours_to_personal", "hours_to_mvp", "hours_to_civic", "hours_to_claude",
];

// ---------- read ----------

const fromIndex = process.argv.indexOf("--from");
const fromDir = fromIndex > -1 ? process.argv[fromIndex + 1] : null;

async function readTab(tab) {
  if (fromDir) return readFile(join(fromDir, tab.file), "utf8");
  const base = process.env.ROADMAP_EXPORT_BASE || `https://docs.google.com/spreadsheets/d/${SHEET_ID}`;
  const url = `${base}/export?format=csv&gid=${tab.gid}`;
  const res = await fetch(url, { redirect: "follow" });
  const text = await res.text();
  if (!res.ok || /^\s*<!doctype html|^\s*<html/i.test(text)) {
    throw new Error(
      `Could not read ${tab.file.replace(".csv", "")} from the sheet (HTTP ${res.status}). ` +
      `Check that the sheet is shared by link, or download the tabs as CSV and use --from DIR.`,
    );
  }
  return text;
}

// RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes.
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head = [], ...body] = rows;
  const keys = head.map((h) => h.trim());
  return body
    .filter((r) => r.some((v) => v.trim()))
    .map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()]).filter(([k]) => k)));
}

// ---------- parse helpers (same rules as aipotluck.org's build-roadmap-json.py) ----------

const text = (v) => (v && v.trim()) || null;
const list = (v) => (v ? v.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean) : []);
function bool(v) {
  const s = (v || "").trim().toLowerCase();
  if (["yes", "true", "1"].includes(s)) return true;
  if (["no", "false", "0"].includes(s)) return false;
  return null;
}
function int(v) {
  const s = (v || "").replace(/[\s,]/g, "");
  return /^-?\d+$/.test(s) ? Number(s) : null;
}
function date(v) {
  const s = (v || "").trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return s || null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}
// "50%" from the sheet's CSV export; 0.5 from a spreadsheet download.
function percent(v) {
  const s = (v || "").trim();
  if (!s) return null;
  if (s.endsWith("%")) return s;
  const n = Number(s);
  return Number.isFinite(n) && n <= 1 ? `${Math.round(n * 100)}%` : s;
}
function links(v) {
  return (v || "").split(";").map((part) => {
    const [label, url] = part.includes("|") ? part.split("|", 2) : [part, part];
    return { label: label.trim(), url: (url || "").trim() };
  }).filter((l) => /^https?:\/\//.test(l.url));
}

function toItem(row) {
  return {
    id: int(row.id),
    name: text(row.name),
    description: text(row.description),
    emoji: text(row.emoji),
    stage: text(row.ready_by_stage)?.toLowerCase() ?? null,
    ready_by: date(row.ready_by),
    status: text(row.status)?.toLowerCase() ?? null,
    epic: text(row.epic),
    dependencies: list(row.dependencies),
    looking_for_partner: /looking for partner/i.test(row.gaps || ""),
    os_product: text(row.os_product),
    os_product_url: text(row.os_product_url),
    os_product_description: text(row.os_product_description),
    os_product_links: links(row.os_product_links),
    maintainers: list(row.maintainers),
    maintainers_url: list(row.maintainers_url),
    compare: list(row.compare),
    claude: { does_this: bool(row.does_anthropic_do_this), confidence: percent(row.does_anthropic_do_this_confidence) },
    os_options: list(row.os_options),
    location: text(row.location),
    provenance: bool(row.display_in_provenance) === true,
    hours: {
      personal: int(row.hours_to_personal),
      mvp: int(row.hours_to_mvp),
      civic: int(row.hours_to_civic),
      claude: int(row.hours_to_claude),
    },
  };
}

function toInternal(row) {
  return {
    owner: text(row.owner_cai),
    health: text(row.on_track)?.toLowerCase() ?? null,
    status_note: text(row.status_note),
    notes: text(row.notes),
    additional_notes: text(row.additional_notes),
    public: bool(row.display_in_public_roadmap) === true,
  };
}

// ---------- build ----------

const [itemsCsv, guideCsv, orgsCsv, epicsCsv] = await Promise.all(
  [TABS.items, TABS.guide, TABS.orgs, TABS.epics].map(readTab),
);
const rows = parseCsv(itemsCsv).filter((r) => r.name);
const all = rows.map((r) => ({ item: toItem(r), internal: toInternal(r) }));
const problems = check(all.map((x) => x.item));

const publicItems = all.filter((x) => x.internal.public).map((x) => x.item);
const hiddenItems = all.filter((x) => !x.internal.public).map((x) => x.item);

const orgs = parseCsv(orgsCsv)
  .filter((o) => o.name)
  .map((o) => {
    const fte = Number(o.potluck_FTE_committed_engineering) || 0;
    return { name: o.name, url: text(o.url), fte_engineering: fte, hours_committed: Math.round(fte * HOURS_PER_FTE_YEAR) };
  });

const epicRows = parseCsv(epicsCsv).filter((e) => e.id);
const epics = Object.fromEntries(epicRows.map((e) => [e.id, e.linear_name || e.id]));

const guideMap = Object.fromEntries(parseCsv(guideCsv).map((g) => [g.Column, g.Description]));
const field_guide = PUBLIC_FIELDS.filter((f) => guideMap[f]).map((f) => ({ field: f, description: guideMap[f] }));

const pulledAt = new Date().toISOString();
const doc = {
  schema: "flywheels.roadmap/v1",
  pulledAt,
  source: { sheet: `https://docs.google.com/spreadsheets/d/${SHEET_ID}`, tab: "Potluck Roadmap" },
  stages: STAGES,
  team: { hours_per_fte_year: HOURS_PER_FTE_YEAR, orgs },
  epics,
  field_guide,
  items: publicItems,
};

const local = {
  pulledAt,
  hidden: hiddenItems,
  internal: Object.fromEntries(all.map((x) => [x.item.name, x.internal])),
  epics: Object.fromEntries(epicRows.map((e) => [e.id, {
    name: e.linear_name || e.id, status: text(e.linear_status), lead: text(e.linear_lead),
    url: text(e.linear_url), notes: text(e.notes),
  }])),
};

await mkdir(dirname(PUBLIC_OUT), { recursive: true });
await mkdir(dirname(LOCAL_OUT), { recursive: true });
const json = JSON.stringify(doc, null, 2);
// These two files are in git. Leave them alone when only the pull time changed, so
// a routine sync doesn't dirty the working tree.
const sameAsBefore = await readFile(PUBLIC_OUT, "utf8")
  .then((old) => JSON.stringify({ ...JSON.parse(old), pulledAt }) === JSON.stringify(doc))
  .catch(() => false);
if (!sameAsBefore) {
  await writeFile(PUBLIC_OUT, json + "\n");
  await writeFile(PUBLIC_JS,
    "// Generated by scripts/pull-roadmap.mjs from the AI Potluck Roadmap sheet. Public fields only.\n" +
    `window.ROADMAP_DATA = ${json};\n`);
}
await writeFile(LOCAL_OUT,
  "// Generated by scripts/pull-roadmap.mjs. Internal roadmap fields: never commit this file.\n" +
  `window.ROADMAP_LOCAL = ${JSON.stringify(local, null, 2)};\n`);

// Status of every row, public or hidden, for scripts/build-history.mjs.
const snap = await saveRoadmapSnapshot(root, pulledAt, all.map((x) => x.item));

const count = (list, s) => list.filter((i) => i.status === s).length;
console.log(sameAsBefore
  ? `Public roadmap unchanged (${publicItems.length} items)`
  : `Wrote ${publicItems.length} public items to roadmap/roadmap.json and roadmap/roadmap.js`);
console.log(`  ${count(publicItems, "live")} live, ${count(publicItems, "building")} building, ${count(publicItems, "missing")} missing`);
console.log(`Wrote ${hiddenItems.length} hidden items and internal fields for all ${all.length} to data/roadmap.local.js`);
console.log(`Saved a roadmap snapshot to ${snap.replace(root + "/", "")}`);
for (const p of problems) console.warn(`  warning: ${p}`);

function check(items) {
  const out = [];
  const names = new Set();
  const stages = new Set(STAGES.map((s) => s.key));
  for (const i of items) {
    if (names.has(i.name)) out.push(`${i.name} appears twice`);
    names.add(i.name);
    if (!["live", "building", "missing"].includes(i.status)) out.push(`${i.name} has status "${i.status ?? ""}"`);
    if (i.stage && !stages.has(i.stage)) out.push(`${i.name} has unknown stage "${i.stage}"`);
  }
  for (const i of items) {
    for (const d of i.dependencies) if (!names.has(d)) out.push(`${i.name} depends on "${d}", which is not a roadmap item`);
  }
  return out;
}
