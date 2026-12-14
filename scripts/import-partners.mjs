#!/usr/bin/env node
// Imports the Potluck Partner Tracker from rows read through the Notion connector
// (the Notion MCP server's query-data-sources tool), so no Notion token is needed.
// This is the default way in: whoever runs the dashboard asks Claude to read the
// tracker, saves the response, and imports it. Nothing here talks to Notion.
//
//   node scripts/import-partners.mjs data/import/tracker.json [more.json…] [--users users.json]
//
// Ask Claude to run this SQL on the tracker's data source and save the raw JSON
// response (one file per page of results, if there are several) under data/import/,
// which is gitignored:
//
//   SELECT id, url, createdTime, "Last edited time", "Partner", "Partner Status",
//     "Contributor Type", "Milestone", "Source", "MOU Status", "NDA signed",
//     "Relationship Owner", "date:Inbound Date:start", "Website", "Reach", "Offers",
//     "Offer", "Ask", "Status Notes", "Roadmap items"
//   FROM "collection://<tracker data source id>"
//
// Add any of the later columns in scripts/partner-fields.mjs once the tracker has them
// (dates as "date:<Name>:start"). Only the columns named in partner-fields.mjs are kept,
// so contact details are dropped even if a response holds them.
//
// The connector returns people as user ids. Names come from --users (a JSON object of
// id to name, or the connector's get-users response), and are remembered in
// data/users.local.json for next time. Unknown ids show as "Unknown".

import { readFile, readdir, stat, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { FIELDS, tidyPartner, writePartners } from "./partner-fields.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const USERS = join(root, "data", "users.local.json");

const args = process.argv.slice(2);
const usersAt = args.indexOf("--users");
const usersFile = usersAt >= 0 ? args.splice(usersAt, 2)[1] : null;
if (!args.length) {
  console.error("Usage: node scripts/import-partners.mjs <response.json or folder>… [--users users.json]. See README.md.");
  process.exit(1);
}

const readJson = async (f) => JSON.parse(await readFile(f, "utf8"));
async function files(paths) {
  const out = [];
  for (const p of paths) {
    if ((await stat(p)).isDirectory()) out.push(...(await readdir(p)).filter((f) => f.endsWith(".json")).sort().map((f) => join(p, f)));
    else out.push(p);
  }
  return out;
}

// A response is {results: [...]}, a bare array of rows, or the tool's text content wrapping either.
function rowsOf(json) {
  if (Array.isArray(json)) return json.flatMap((x) => (x?.type === "text" ? rowsOf(JSON.parse(x.text)) : [x]));
  if (Array.isArray(json?.results)) return json.results;
  if (Array.isArray(json?.content)) return rowsOf(json.content);
  return [];
}

// Names for user ids: remembered ones, then --users.
const names = await readJson(USERS).catch(() => ({}));
if (usersFile) {
  const u = await readJson(usersFile);
  const list = Array.isArray(u) ? u : u.results || u.users || null;
  if (list) for (const x of list) { if (x?.id && x?.name) names[x.id.replace(/^user:\/\//, "")] = x.name; }
  else for (const [id, name] of Object.entries(u)) names[id.replace(/^user:\/\//, "")] = name;
}

// The last import, to carry owner names over for ids --users didn't cover.
let previous = new Map();
try {
  const ctx = { window: {} };
  vm.runInNewContext(await readFile(join(root, "data", "partners.local.js"), "utf8"), ctx);
  previous = new Map((ctx.window.PARTNER_DATA?.partners || []).map((p) => [p.id, p]));
} catch { /* first import */ }

const userId = (v) => (typeof v === "string" && v.startsWith("user://") ? v.slice(7) : null);

function value(raw) {
  if (raw === null || raw === undefined) return null;
  if (raw === "__YES__") return true;
  if (raw === "__NO__") return false;
  if (typeof raw === "string" && raw.startsWith("[")) {
    try { const a = JSON.parse(raw); if (Array.isArray(a) && a.every((x) => typeof x === "string")) return a; } catch { /* plain text */ }
  }
  return raw;
}

function toPartner(r) {
  const row = { id: r.id, url: r.url, created: iso(r.createdTime), edited: iso(r["Last edited time"]) };
  for (const [key, name] of Object.entries(FIELDS)) {
    const raw = name in r ? r[name] : r[`date:${name}:start`];
    if (raw === undefined) continue;
    row[key] = value(raw);
  }
  // People: ids to names. Learn a name from the last import when the ids line up one to one.
  if (Array.isArray(row.owners)) {
    const ids = row.owners.map(userId);
    const before = previous.get(row.id);
    ids.forEach((id, i) => {
      if (id && !names[id] && before?.owners?.length === ids.length && before.owners[i] && before.owners[i] !== "Unknown") names[id] = before.owners[i];
    });
    row.owners = row.owners.map((v, i) => (ids[i] ? names[ids[i]] || "Unknown" : v));
  }
  // Colours don't come through the connector, so only form option names split out as offers.
  return tidyPartner(row, Array.isArray(row.roadmapItems) ? row.roadmapItems.map((n) => ({ name: n })) : null);
}

// "2026-12-03 19:16:20Z" to ISO.
function iso(t) { return typeof t === "string" ? t.replace(" ", "T").replace(/Z?$/, "Z").replace(/(\d\d:\d\d:\d\d)Z$/, "$1.000Z") : t ?? null; }

const byId = new Map();
for (const f of await files(args)) for (const r of rowsOf(await readJson(f))) if (r?.id) byId.set(r.id, r);
if (!byId.size) { console.error("No rows found. Save the connector's raw response (with its results array)."); process.exit(1); }

const partners = [...byId.values()].map(toPartner).filter((p) => p.name || p.status);
const unknown = new Set(partners.flatMap((p) => (p.owners || []).filter((o) => o === "Unknown")));

await mkdir(dirname(USERS), { recursive: true });
await writeFile(USERS, JSON.stringify(names, null, 2) + "\n");
await writePartners(root, { pulledAt: new Date().toISOString(), source: "Potluck Partner Tracker", via: "connector", partners }, "scripts/import-partners.mjs");
if (unknown.size) console.log("Some owners are user ids with no name yet. Pass --users with the connector's get-users response.");
console.log("Run node scripts/build-history.mjs (or Sync now) to update the history.");
