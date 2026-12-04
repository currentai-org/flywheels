#!/usr/bin/env node
// Pushes the dashboard's flywheel enrichment (data/enrichment.local.js) back to
// the Potluck Partner Tracker in Notion, so the whole team sees it and the next
// pull brings it back.
//
//   node scripts/push-enrichment.mjs                       show what would change (no writes)
//   node scripts/push-enrichment.mjs --write               write it to Notion
//   node scripts/push-enrichment.mjs --write --create-properties
//                                                          also add any missing properties to the tracker
//   --all                                                  push every record, not only ones edited since the last push
//
// Writing needs a Notion integration with edit access ("Update content", and
// "Insert content" for --create-properties). Without NOTION_TOKEN, the dry run
// still shows what would be written, without checking the tracker's columns.
//
// Each partner row gets these properties:
//   Flywheel         multi-select  the flywheels the partner is placed in
//   Flywheel step    multi-select  e.g. "Alpha · Pilot"
//   Next step        text
//   Next step date   date
//   Contributions    text          one line per contribution, for reading in Notion
//   Flywheel data    text          the full record as JSON, read back by pull-partners.mjs

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { PARTNERS_FILE, readEnrichment, readWindowJson, writeEnrichment } from "./enrichment-file.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(root, ".env")); } catch { /* no .env */ }

const args = new Set(process.argv.slice(2));
const WRITE = args.has("--write");
const CREATE = args.has("--create-properties");
const ALL = args.has("--all");
const TOKEN = process.env.NOTION_TOKEN;
const SOURCE = process.env.NOTION_PARTNERS_SOURCE || "c5bb6a13-2ba5-4277-a063-ac9b69e3da18";
const API = "https://api.notion.com/v1";

if (WRITE && !TOKEN) {
  console.error("Set NOTION_TOKEN (in your shell or .env) to write. See README.md.");
  process.exit(1);
}

// The step catalogue lives in the browser files; run them with a stand-in window.
const sandbox = { window: {} };
for (const f of ["assets/data.js", "assets/processes.js"]) {
  vm.runInNewContext(await readFile(join(root, f), "utf8"), sandbox);
}
const FLY = sandbox.window.FLYWHEELS;
const PROC = sandbox.window.FLYWHEEL_PROCESSES;
const steps = {};
for (const n of FLY.commons.nodes) steps[n.id] = { loop: FLY.commons.tab, title: n.title };
for (const l of FLY.loops) for (const n of l.nodes) steps[n.id] = { loop: l.tab, title: n.title };
const statusLabel = Object.fromEntries(PROC.contributionStatus.map((s) => [s.id, s.label]));

const WANTED = {
  "Flywheel": "multi_select",
  "Flywheel step": "multi_select",
  "Next step": "rich_text",
  "Next step date": "date",
  "Contributions": "rich_text",
  "Flywheel data": "rich_text",
};

async function notion(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, "Notion-Version": "2025-09-03", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Notion ${res.status} on ${method} ${path}: ${await res.text()}`);
  return res.json();
}

// What each property should hold for one record, before fitting it to the column type.
function valuesFor(rec) {
  const live = (rec.placements || []).filter((p) => p.status !== "declined" && steps[p.step]);
  const contributions = (rec.contributions || []).map((c) => {
    const kind = PROC.kinds[c.kind];
    const amount = c.amount ? ` (${c.amount}${kind?.unit ? " " + kind.unit : ""})` : "";
    const item = c.item ? ` [roadmap: ${c.item}]` : "";
    return `${kind?.label || c.kind}: ${c.summary || "untitled"}${amount}${item}, ${statusLabel[c.status] || c.status}`;
  });
  return {
    "Flywheel": [...new Set(live.map((p) => steps[p.step].loop))],
    "Flywheel step": live.map((p) => `${steps[p.step].loop} · ${steps[p.step].title}`),
    "Next step": rec.nextStep || "",
    "Next step date": rec.nextStepDate || null,
    "Contributions": contributions.join("\n"),
    "Flywheel data": JSON.stringify(rec),
  };
}

function richText(s) {
  const chunks = [];
  for (let i = 0; i < s.length && chunks.length < 100; i += 2000) {
    chunks.push({ type: "text", text: { content: s.slice(i, i + 2000) } });
  }
  return chunks;
}

function toProperty(type, value) {
  switch (type) {
    case "multi_select": return { multi_select: [].concat(value || []).map((name) => ({ name: name.replace(/,/g, " ") })) };
    case "select": return { select: [].concat(value || [])[0] ? { name: [].concat(value)[0] } : null };
    case "rich_text": return { rich_text: richText([].concat(value || []).join(", ")) };
    case "date": return { date: value ? { start: value } : null };
    default: return undefined;
  }
}

const enrichment = await readEnrichment();
const partners = await readWindowJson(PARTNERS_FILE).then((d) => d.partners).catch(() => []);
const byId = Object.fromEntries(partners.map((p) => [p.id, p]));

const due = [];
for (const [id, rec] of Object.entries(enrichment.partners)) {
  const p = byId[id];
  const name = p?.name || id;
  if (!p) { console.warn(`Skipping ${id}: not in the last pull (deleted or never pulled?).`); continue; }
  if (!ALL && rec.syncedAt && rec.syncedAt >= (rec.updatedAt || "")) continue;
  if (p.flywheelData?.updatedAt && p.flywheelData.updatedAt > (rec.updatedAt || "")) {
    console.warn(`Skipping ${name}: Notion has a newer edit. Pull first, then edit again.`);
    continue;
  }
  due.push({ id, name, rec });
}

if (!due.length) {
  console.log("Nothing to push: every edited partner is already in Notion.");
  process.exit(0);
}

// Fit the values to the tracker's actual columns.
let columns = null;
if (TOKEN) {
  const source = await notion("GET", `/data_sources/${SOURCE}`);
  columns = Object.fromEntries(Object.entries(source.properties).map(([name, p]) => [name, p.type]));
  const missing = Object.keys(WANTED).filter((name) => !columns[name]);
  if (missing.length && CREATE && WRITE) {
    const properties = Object.fromEntries(missing.map((name) => [name, { [WANTED[name]]: {} }]));
    await notion("PATCH", `/data_sources/${SOURCE}`, { properties });
    for (const name of missing) columns[name] = WANTED[name];
    console.log(`Added to the tracker: ${missing.join(", ")}`);
  } else if (missing.length) {
    console.warn(`The tracker has no ${missing.map((m) => `"${m}"`).join(", ")} column. ` +
      `Add ${missing.length > 1 ? "them" : "it"} in Notion, or rerun with --write --create-properties.`);
  }
} else {
  console.log("No NOTION_TOKEN: showing what would be written, without checking the tracker's columns.\n");
}

let written = 0;
const now = new Date().toISOString();
for (const { id, name, rec } of due) {
  const pushed = { ...rec, syncedAt: now };
  const values = valuesFor(pushed);
  const properties = {};
  for (const [prop, value] of Object.entries(values)) {
    const type = columns ? columns[prop] : WANTED[prop];
    const out = type && toProperty(type, value);
    if (out) properties[prop] = out;
  }
  console.log(`${WRITE ? "Writing" : "Would write"} ${name}`);
  for (const prop of Object.keys(properties)) {
    if (prop === "Flywheel data") continue;
    const v = values[prop];
    const shown = Array.isArray(v) ? v.join(", ") : v;
    console.log(`  ${prop}: ${shown ? String(shown).replace(/\n/g, " | ") : "(empty)"}`);
  }
  if (!WRITE) continue;
  await notion("PATCH", `/pages/${id}`, { properties });
  enrichment.partners[id] = pushed;
  written++;
}

if (WRITE) {
  await writeEnrichment(enrichment);
  console.log(`\nPushed ${written} partner${written === 1 ? "" : "s"} to Notion. Run pull-partners.mjs to refresh.`);
} else {
  console.log(`\nDry run: ${due.length} partner${due.length === 1 ? "" : "s"} to push. Add --write to send ${due.length === 1 ? "it" : "them"} to Notion.`);
}
