#!/usr/bin/env node
// One command for the whole refresh: pull the roadmap, rebuild the history, and pull
// the tracker too if a NOTION_TOKEN is set. Without one (the default), partners come
// from the last connector import (scripts/import-partners.mjs) and this leaves them be. Each step runs even if an earlier one failed, and the result is written
// to data/sync.local.js so the pages can say when they were last synced and why a
// step didn't run.
//
//   node scripts/sync.mjs
//
// scripts/serve.mjs runs this on start, every six hours, and from the Sync now button.

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
export const SYNC_FILE = join(root, "data", "sync.local.js");
try { process.loadEnvFile(join(root, ".env")); } catch { /* no .env */ }

function run(script) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(here, script)], { cwd: root, env: process.env });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("error", (err) => resolve({ ok: false, message: err.message }));
    child.on("close", (code) => {
      const lines = out.trim().split("\n").filter(Boolean);
      // On failure the useful line is the first error, not the stack under it.
      const offline = /fetch failed|ETIMEDOUT|ENOTFOUND|ECONNRESET|EAI_AGAIN|ConnectTimeoutError/.test(out);
      const message = code === 0 ? lines.at(-1) || "Done"
        : offline ? "Could not reach the network. Nothing was changed; try Sync now again."
        : lines.find((l) => /\b\w*Error\b[^:]*:|Notion \d+|Set NOTION_TOKEN/.test(l) && !/^\s*(at |node:)/.test(l))?.trim() || lines[0] || `Exited ${code}`;
      resolve({ ok: code === 0, message: message.slice(0, 300) });
    });
  });
}

export async function sync() {
  const startedAt = new Date().toISOString();
  const steps = [];
  if (process.env.NOTION_TOKEN) steps.push({ name: "Partners", ...(await run("pull-partners.mjs")) });
  else steps.push({ name: "Partners", ok: true, skipped: true, message: "Partners come from the last Notion connector import (scripts/import-partners.mjs)." });
  steps.push({ name: "Roadmap", ...(await run("pull-roadmap.mjs")) });
  steps.push({ name: "History", ...(await run("build-history.mjs")) });
  const status = { at: new Date().toISOString(), startedAt, ok: steps.every((s) => s.ok), hasToken: Boolean(process.env.NOTION_TOKEN), steps };
  await mkdir(dirname(SYNC_FILE), { recursive: true });
  await writeFile(SYNC_FILE, "// Written by scripts/sync.mjs.\n" + `window.SYNC_STATUS = ${JSON.stringify(status, null, 1)};\n`);
  return status;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const status = await sync();
  for (const s of status.steps) console.log(`${s.ok ? "ok  " : s.skipped ? "skip" : "FAIL"} ${s.name}: ${s.message}`);
  process.exit(status.steps.some((s) => !s.ok && !s.skipped) ? 1 : 0);
}
