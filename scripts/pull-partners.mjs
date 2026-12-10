#!/usr/bin/env node
// Pulls the Potluck Partner Tracker from Notion into data/partners.local.js,
// which the pipeline page (pipeline.html) reads. The output is gitignored:
// partner data never goes into this public repo.
//
//   NOTION_TOKEN=ntn_... node scripts/pull-partners.mjs
//
// NOTION_TOKEN can also live in a .env file at the repo root (also gitignored).
// The token comes from a Notion internal integration that the tracker is shared with.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { savePartnerSnapshot } from "./history.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(root, ".env")); } catch { /* no .env, use the shell's env */ }

const TOKEN = process.env.NOTION_TOKEN;
// The tracker's data source (Bridge Home / Potluck Partner Program / Potluck Partner Tracker).
const SOURCE = process.env.NOTION_PARTNERS_SOURCE || "c5bb6a13-2ba5-4277-a063-ac9b69e3da18";
const OUT = join(root, "data", "partners.local.js");
const API = "https://api.notion.com/v1";
const HEADERS = {
  Authorization: `Bearer ${TOKEN}`,
  "Notion-Version": "2025-09-03",
  "Content-Type": "application/json",
};

if (!TOKEN) {
  console.error("Set NOTION_TOKEN (in your shell or a .env file at the repo root). See README.md.");
  process.exit(1);
}

async function notion(path, body) {
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: HEADERS,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Notion ${res.status} on ${path}: ${await res.text()}`);
  return res.json();
}

// Person properties often come back without a name; look each id up once.
const userNames = new Map();
async function personName(user) {
  if (user.name) return user.name;
  if (!userNames.has(user.id)) {
    const found = await notion(`/users/${user.id}`).catch(() => null);
    userNames.set(user.id, found?.name || "Unknown");
  }
  return userNames.get(user.id);
}

const plain = (rich) => (rich || []).map((t) => t.plain_text).join("").trim();

// Two different things, kept apart:
//   "Offers"         what a contributor says they bring: the contribution form's
//                    builder options ("Benchmarking / eval", "Compute"…).
//   "Roadmap items"  roadmap slugs where we judge they belong. The pages join on these.
// Until every offer has moved to the Offers field, orange tags (or form option
// names) found in "Roadmap items" are treated as offers too, never as roadmap items.
const OFFERED_COLOR = "orange";
const FORM_OPTIONS = new Set([
  "Foundation model", "Fine-tuning capabilities", "Benchmarking / eval", "Safety tooling",
  "Compute", "Datasets / multilingual data", "Application layer", "Maintainer work", "Other",
]);
const isOffered = (o) => o.color === OFFERED_COLOR || FORM_OPTIONS.has(o.name);

// Only these properties leave Notion. Reach is an audience size, not a contact. Contact details (POC names and emails, press
// contacts, social handles, the Contacts relation) are left behind on purpose.
// The last block is the fields the technical-partnerships plan proposes adding;
// they show up on the page as soon as the tracker has them.
async function readProp(prop) {
  if (!prop) return undefined;
  switch (prop.type) {
    case "title": return plain(prop.title);
    case "rich_text": return plain(prop.rich_text);
    case "select": return prop.select?.name ?? null;
    case "status": return prop.status?.name ?? null;
    case "multi_select": return prop.multi_select.map((o) => o.name);
    case "date": return prop.date?.start ?? null;
    case "url": return prop.url ?? null;
    case "checkbox": return prop.checkbox;
    case "people": return Promise.all(prop.people.map(personName));
    default: return undefined;
  }
}

const FIELDS = {
  name: "Partner",
  status: "Partner Status",
  types: "Contributor Type",
  milestones: "Milestone",
  sources: "Source",
  mou: "MOU Status",
  nda: "NDA signed",
  owners: "Relationship Owner",
  inbound: "Inbound Date",
  website: "Website",
  reach: "Reach",
  offers: "Offers",
  offer: "Offer",
  ask: "Ask",
  notes: "Status Notes",
  // Slugs from the AI Potluck roadmap; joins this tracker to roadmap/roadmap.json.
  roadmapItems: "Roadmap items",
  // Proposed in "Technical Partnerships: Strategy and Workflow"
  lanes: "Lane",
  flywheel: "Flywheel",
  level: "Level",
  showcases: "Showcase",
  engCounterpart: "Eng counterpart",
  nextStep: "Next step",
  nextStepDate: "Next step date",
  // Written by scripts/push-enrichment.mjs from the dashboard's flywheel enrichment
  flywheelSteps: "Flywheel step",
  contributionSummary: "Contributions",
  flywheelData: "Flywheel data",
};

// Notion property ids survive a rename; names don't. For the fields the pages join
// on, look the property up by id when the name is no longer there.
const FIELD_IDS = {
  roadmapItems: "R1VfRw",
  offers: "WnxFQg",
};
function propOf(page, key) {
  const byName = page.properties[FIELDS[key]];
  if (byName || !FIELD_IDS[key]) return byName;
  return Object.values(page.properties).find((p) => p.id === FIELD_IDS[key]);
}

async function toPartner(page) {
  const row = { id: page.id, url: page.url, created: page.created_time, edited: page.last_edited_time };
  for (const key of Object.keys(FIELDS)) {
    const value = await readProp(propOf(page, key));
    if (value !== undefined) row[key] = value;
  }
  const tags = propOf(page, "roadmapItems");
  if (tags?.type === "multi_select") {
    row.roadmapItems = tags.multi_select.filter((o) => !isOffered(o)).map((o) => o.name);
    const stray = tags.multi_select.filter(isOffered).map((o) => o.name);
    row.offers = [...new Set([...(row.offers || []), ...stray])];
  }
  // The full enrichment record, as JSON, so a teammate's edits come back on pull.
  if (typeof row.flywheelData === "string") {
    try { row.flywheelData = row.flywheelData ? JSON.parse(row.flywheelData) : undefined; }
    catch { console.warn(`Ignoring unreadable Flywheel data on ${row.name || row.id}`); row.flywheelData = undefined; }
  }
  return row;
}

const pages = [];
let cursor;
do {
  const res = await notion(`/data_sources/${SOURCE}/query`, { page_size: 100, start_cursor: cursor });
  pages.push(...res.results);
  cursor = res.has_more ? res.next_cursor : undefined;
} while (cursor);

const partners = [];
for (const page of pages) {
  if (page.in_trash || page.archived) continue;
  const partner = await toPartner(page);
  if (partner.name || partner.status) partners.push(partner); // skip blank rows
}

const payload = { pulledAt: new Date().toISOString(), source: "Potluck Partner Tracker", partners };
await mkdir(dirname(OUT), { recursive: true });
await writeFile(
  OUT,
  "// Generated by scripts/pull-partners.mjs. Private partner data: never commit this file.\n" +
    `window.PARTNER_DATA = ${JSON.stringify(payload, null, 2)};\n`,
);
console.log(`Wrote ${partners.length} partners to ${OUT.replace(root + "/", "")}`);

// A dated copy for scripts/build-history.mjs, which turns snapshots into stage moves.
const snap = await savePartnerSnapshot(root, payload);
console.log(`Saved a snapshot to ${snap.replace(root + "/", "")}`);
