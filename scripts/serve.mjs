#!/usr/bin/env node
// Serves the site on http://localhost:8000 and saves the pipeline's flywheel
// enrichment (placements, contributions, next steps) to data/enrichment.local.js.
// That file is gitignored, like the partner data it sits beside.
//
//   node scripts/serve.mjs            (PORT=9000 to change the port)
//
// Listens on 127.0.0.1 only. No dependencies.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { readEnrichment, writeEnrichment, ENRICHMENT_FILE } from "./enrichment-file.mjs";
import { sync } from "./sync.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 8000;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const MAX_BODY = 256 * 1024;

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Too large"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Writes are serialized so two saves never interleave a read and a write.
let queue = Promise.resolve();
function saveRecord(id, record) {
  const job = queue.then(async () => {
    const data = await readEnrichment();
    data.partners[id] = record;
    data.updatedAt = new Date().toISOString();
    await writeEnrichment(data);
  });
  queue = job.catch(() => {});
  return job;
}

// One sync at a time; a second request waits for the one in flight.
let syncing = null;
function runSync() {
  syncing ||= sync().finally(() => { syncing = null; });
  return syncing;
}

async function handleApi(req, res, path) {
  if (path === "/api/health") return send(res, 200, "ok");
  const isSync = path === "/api/sync" && req.method === "POST";
  const m = path.match(/^\/api\/enrichment\/([A-Za-z0-9-]{8,64})$/);
  if (!isSync && (!m || req.method !== "PUT")) return send(res, 404, "Not found");
  // Only pages served from this machine may write (guards against other sites
  // and DNS rebinding).
  const host = req.headers.host || "";
  const origin = req.headers.origin;
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return send(res, 403, "Forbidden");
  if (origin && origin !== `http://${host}`) return send(res, 403, "Forbidden");
  if (isSync) return send(res, 200, JSON.stringify(await runSync()), TYPES[".json"]);
  let record;
  try {
    record = JSON.parse(await readBody(req));
  } catch (err) {
    return send(res, err.status || 400, err.status ? "Too large" : "Bad JSON");
  }
  if (!record || typeof record !== "object" || Array.isArray(record)) return send(res, 400, "Expected an object");
  await saveRecord(m[1], record);
  return send(res, 200, JSON.stringify({ ok: true }), TYPES[".json"]);
}

async function handleFile(res, path) {
  const rel = normalize(decodeURIComponent(path === "/" ? "/index.html" : path)).replace(/^([/\\])+/, "");
  const file = join(root, rel);
  if (!file.startsWith(root + sep) || rel.split(sep).some((part) => part.startsWith(".") && part !== ".")) {
    return send(res, 404, "Not found");
  }
  try {
    const body = await readFile(file);
    send(res, 200, body, TYPES[extname(file)] || "application/octet-stream");
  } catch {
    send(res, 404, "Not found");
  }
}

createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path.startsWith("/api/")) return await handleApi(req, res, path);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    return await handleFile(res, path);
  } catch (err) {
    console.error(err);
    send(res, 500, "Server error");
  }
}).listen(PORT, "127.0.0.1", () => {
  console.log(`Flywheels on http://localhost:${PORT}`);
  console.log(`  Today     http://localhost:${PORT}/today.html`);
  console.log(`  Explorer  http://localhost:${PORT}/`);
  console.log(`Saving enrichment to ${ENRICHMENT_FILE.replace(root + sep, "")}`);
});

// Keep the data fresh without anyone running a script: sync on start, then every
// six hours while the server is up. --no-sync turns this off.
if (!process.argv.includes("--no-sync")) {
  const report = (st) => { for (const x of st.steps) console.log(`  sync ${x.ok ? "ok  " : x.skipped ? "skip" : "FAIL"} ${x.name}: ${x.message}`); };
  runSync().then(report, console.error);
  setInterval(() => runSync().then(report, console.error), 6 * 60 * 60 * 1000).unref();
}
