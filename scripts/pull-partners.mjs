#!/usr/bin/env node
// Pulls the Potluck Partner Tracker through the Notion API into data/partners.local.js.
// Optional: the default is no token, with rows saved from the Notion connector and
// read by scripts/import-partners.mjs. Use this if you'd rather keep a token.
// The output is gitignored: partner data never goes into this public repo.
//
//   NOTION_TOKEN=ntn_... node scripts/pull-partners.mjs
//
// NOTION_TOKEN can also live in a .env file at the repo root (also gitignored).
// The token comes from a Notion internal integration that the tracker is shared with.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FIELDS, FIELD_IDS, tidyPartner, writePartners } from "./partner-fields.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(root, ".env")); } catch { /* no .env, use the shell's env */ }

const TOKEN = process.env.NOTION_TOKEN;
// The tracker's data source (Bridge Home / Potluck Partner Program / Potluck Partner Tracker).
const SOURCE = process.env.NOTION_PARTNERS_SOURCE || "c5bb6a13-2ba5-4277-a063-ac9b69e3da18";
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

// The fields that leave Notion are listed in scripts/partner-fields.mjs.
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
  return tidyPartner(row, tags?.type === "multi_select" ? tags.multi_select : null);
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

await writePartners(root, { pulledAt: new Date().toISOString(), source: "Potluck Partner Tracker", via: "api", partners }, "scripts/pull-partners.mjs");
