// Shared by pull-partners.mjs, pull-roadmap.mjs and build-history.mjs.
//
// Notion keeps no date for when a partner changed stage, so every pull also saves a
// small dated snapshot. Comparing snapshots gives the moves (Radar -> Developing on
// such a day), and the moves give throughput and cycle time.
//
// Snapshots name partners, so they never go into this public repo. They go to
// FLYWHEELS_HISTORY if set (a checkout of the private data repo), else to
// data/history, which is gitignored.

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const STAGES = ["Inbound", "Radar", "Developing", "Confirmed", "Live"];
export const OFF_PATH = ["Deferred"];

// The tracker's stages before the November cleanup, mapped onto today's.
export const LEGACY_STAGES = { Exploring: "Developing", Negotiating: "Developing" };

export function normalizeStage(name) {
  if (!name) return null;
  return LEGACY_STAGES[name] || name;
}

export function historyDir(root) {
  return process.env.FLYWHEELS_HISTORY || join(root, "data", "history");
}

const day = (iso) => iso.slice(0, 10);

async function writeJson(dir, name, value) {
  await mkdir(dir, { recursive: true });
  const file = join(dir, name);
  await writeFile(file, JSON.stringify(value, null, 1) + "\n");
  return file;
}

// One file per day; a second pull the same day replaces the first.
export async function savePartnerSnapshot(root, payload) {
  const partners = payload.partners.map((p) => ({
    id: p.id,
    name: p.name || "",
    status: p.status ?? null,
    created: p.created ?? null,
    inbound: p.inbound ?? null,
    edited: p.edited ?? null,
    types: p.types || [],
    owners: p.owners || [],
    roadmapItems: p.roadmapItems || [],
    steps: (p.flywheelData?.placements || []).map((x) => ({ step: x.step, status: x.status || "proposed" })),
  }));
  return writeJson(join(historyDir(root), "partners"), `${day(payload.pulledAt)}.json`,
    { schema: "flywheels.partners-snapshot/v1", pulledAt: payload.pulledAt, partners });
}

// Every roadmap row, public or hidden, with just its status and stage.
export async function saveRoadmapSnapshot(root, pulledAt, rows) {
  const items = {};
  for (const r of rows) if (r.name) items[r.name] = { status: r.status || null, stage: r.stage || r.ready_by_stage || null };
  return writeJson(join(historyDir(root), "roadmap"), `${day(pulledAt)}.json`,
    { schema: "flywheels.roadmap-snapshot/v1", pulledAt, items });
}

export async function readSnapshots(dir) {
  let names = [];
  try { names = (await readdir(dir)).filter((n) => n.endsWith(".json")).sort(); }
  catch { return []; }
  const out = [];
  for (const n of names) out.push(JSON.parse(await readFile(join(dir, n), "utf8")));
  return out.sort((a, b) => a.pulledAt.localeCompare(b.pulledAt));
}

// The moves between two partner snapshots. Before the first move, a partner was at
// that move's "from" stage; with no moves, at its current one. A move is dated by the row's last edit
// when that falls between the two pulls (the change can be no later than that), and
// by the later pull otherwise.
export function diffPartners(prev, next) {
  const before = new Map((prev?.partners || []).map((p) => [p.id, p]));
  const events = [];
  const when = (p) => (p.edited && (!prev || p.edited > prev.pulledAt) && p.edited <= next.pulledAt ? p.edited : next.pulledAt);
  for (const p of next.partners) {
    const old = before.get(p.id);
    const to = normalizeStage(p.status);
    // The first snapshot is the baseline: it records where everyone stands, not moves.
    if (!prev) continue;
    if (!old) {
      const at = p.created && p.created > prev.pulledAt ? p.created : when(p);
      events.push({ kind: "stage", id: p.id, name: p.name, at, from: null, to, source: "snapshot" });
    } else if (normalizeStage(old.status) !== to) {
      events.push({ kind: "stage", id: p.id, name: p.name, at: when(p), from: normalizeStage(old.status), to, source: "snapshot" });
    }
    const oldSteps = new Map((old?.steps || []).map((s) => [s.step, s.status]));
    for (const s of p.steps || []) {
      if (oldSteps.get(s.step) !== s.status) {
        events.push({ kind: "step", id: p.id, name: p.name, at: when(p), step: s.step, from: oldSteps.get(s.step) || null, to: s.status, source: "snapshot" });
      }
    }
  }
  if (prev) {
    const now = new Set(next.partners.map((p) => p.id));
    for (const p of prev.partners) {
      if (!now.has(p.id)) events.push({ kind: "removed", id: p.id, name: p.name, at: next.pulledAt, from: normalizeStage(p.status), to: null, source: "snapshot" });
    }
  }
  return events;
}

export function diffRoadmap(prev, next) {
  const events = [];
  for (const [name, it] of Object.entries(next.items)) {
    const old = prev?.items[name];
    // Git copies hold public rows only, so hidden rows first seen after one aren't new.
    if (!old && prev?.publicOnly && !next.publicOnly) continue;
    if (!old || old.status !== it.status) {
      events.push({ kind: "item", name, at: prev ? next.pulledAt : null, from: old?.status ?? null, to: it.status });
    }
  }
  return events;
}
