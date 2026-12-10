#!/usr/bin/env node
// Recovers past stage moves from Notion's version history, for the time before the
// first snapshot.
//
// Notion's public API has no page history, but the Notion MCP server's
// get-version-changes tool does: for a database and a time range (7 days at most per
// call) it lists each row that changed, with its properties before and after. Save
// each response as a .json file in one folder (Claude can do this for you: ask it to
// call get-version-changes on the tracker week by week and save each result), then:
//
//   node scripts/import-notion-changes.mjs path/to/folder
//
// Keeps only the partner, the time and Partner Status before and after; contact
// details in the responses are dropped. Writes backfill/notion.json in the history
// folder (FLYWHEELS_HISTORY, or data/history), replacing the last import.

import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { historyDir } from "./history.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const STATUS = process.env.NOTION_STATUS_PROPERTY || "Partner Status";
const src = process.argv[2];
if (!src) { console.error("Usage: node scripts/import-notion-changes.mjs <folder of get-version-changes responses>"); process.exit(1); }

const pageId = (url) => (url.match(/([0-9a-f]{32})(?:\?|$)/i)?.[1] || url).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

const events = [];
const seen = new Set();
for (const n of (await readdir(src)).filter((n) => n.endsWith(".json")).sort()) {
  const doc = JSON.parse(await readFile(join(src, n), "utf8"));
  for (const c of doc.changes || []) {
    if (c.type !== "properties") continue;
    const before = c.before?.[STATUS] ?? null;
    const after = c.after?.[STATUS] ?? null;
    const id = pageId(c.url);
    const name = c.after?.Partner || c.before?.Partner || c.title || "";
    let e = null;
    if (c.action === "added") e = { id, name, at: c.first_edit_time, from: null, to: after };
    else if (c.action === "removed") e = { kind: "removed", id, name, at: c.last_edit_time, from: before, to: null };
    else if (before !== after && (STATUS in (c.before || {}) || STATUS in (c.after || {}))) e = { id, name, at: c.last_edit_time, from: before, to: after };
    if (!e) continue;
    const key = `${e.id}|${e.at}|${e.to}`;
    if (!seen.has(key)) { seen.add(key); events.push(e); }
  }
}
events.sort((a, b) => a.at.localeCompare(b.at));

const out = join(historyDir(root), "backfill", "notion.json");
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ schema: "flywheels.backfill/v1", source: "Notion version history", importedAt: new Date().toISOString(), events }, null, 1) + "\n");
console.log(`Wrote ${events.length} stage moves to ${out.replace(root + "/", "")}`);
if (events.length) console.log(`  from ${events[0].at.slice(0, 10)} to ${events.at(-1).at.slice(0, 10)}`);
