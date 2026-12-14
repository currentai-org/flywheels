/*
 * Partner model shared by the explorer (index.html) and the pipeline (pipeline.html).
 *
 * Three sources, kept apart:
 *   - window.PARTNER_DATA: the raw Potluck Partner Tracker, as pulled from Notion
 *     by scripts/pull-partners.mjs into data/partners.local.js.
 *   - window.PARTNER_ENRICHMENT: what this dashboard adds to each partner
 *     (flywheel placements, contributions, next step), saved by scripts/serve.mjs
 *     into data/enrichment.local.js and pushed to Notion by scripts/push-enrichment.mjs.
 *   - window.ROADMAP_DATA (public, roadmap/roadmap.js) and window.ROADMAP_LOCAL (hidden
 *     rows, data/roadmap.local.js): the AI Potluck roadmap. Partners join it through
 *     the tracker's "Roadmap items" field, and a contribution can name the item it builds.
 *
 * The enrichment for a partner is one record, keyed by the Notion page id:
 *   {
 *     placements:    [{ step, status, note, since }],   step is a node id from data.js;
 *                    since is when it took its current status (set on save)
 *     contributions: [{ id, kind, summary, amount, item, status, date, shareable }],
 *                    item is a roadmap item name, when the contribution builds one
 *     nextStep, nextStepDate,
 *     updatedAt,     when it was last edited here
 *     syncedAt       when it was last pushed to Notion
 *   }
 * Once pushed, the same record lives in the tracker's "Flywheel data" property, so a
 * teammate's pull brings it back. Whichever copy was edited last wins.
 *
 * Both data files are gitignored. Without them, PartnerModel.available is false
 * and the explorer shows no partner layer at all.
 */
(function () {
  "use strict";

  const FLY = window.FLYWHEELS;
  const PROC = window.FLYWHEEL_PROCESSES;
  const RAW = window.PARTNER_DATA;
  const ENR = window.PARTNER_ENRICHMENT || { version: 1, partners: {} };
  const DRAFTS_KEY = "flywheels.enrichment.drafts";

  /* ---------- the roadmap, joined on item name ---------- */

  const RM = window.ROADMAP_DATA;
  const RML = window.ROADMAP_LOCAL;
  const roadmapItems = [
    ...((RM && RM.items) || []).map((i) => ({ ...i, public: true })),
    ...((RML && RML.hidden) || []).map((i) => ({ ...i, public: false })),
  ];
  const roadmap = {
    available: roadmapItems.length > 0,
    items: roadmapItems,
    byName: Object.fromEntries(roadmapItems.map((i) => [i.name, i])),
    epics: (RM && RM.epics) || {},
  };
  // The tracker's "Roadmap items" for a partner (names, as in the roadmap sheet).
  function itemsOf(p) { return Array.isArray(p.roadmapItems) ? p.roadmapItems : []; }

  /* ---------- the step catalogue, from data.js ---------- */

  const loops = [
    { id: "commons", tab: "Commons", title: FLY.commons.title, attach: null },
    ...FLY.loops.map((l) => ({ id: l.id, tab: l.tab, title: l.title, attach: l.attach })),
  ];
  const loopById = Object.fromEntries(loops.map((l) => [l.id, l]));
  const steps = [];
  for (const n of FLY.commons.nodes) steps.push(stepOf(n, "commons"));
  for (const l of FLY.loops) for (const n of l.nodes) steps.push(stepOf(n, l.id));
  const stepById = Object.fromEntries(steps.map((s) => [s.id, s]));

  function stepOf(node, loopId) {
    const loop = loopId === "commons" ? FLY.commons : FLY.loops.find((l) => l.id === loopId);
    return {
      id: node.id,
      loop: loopId,
      title: node.title,
      sub: (node.sub || []).join(" "),
      label: `${loop.tab} · ${node.title}`, // also the option name in Notion's "Flywheel step"
      process: PROC.steps[node.id] || null,
    };
  }

  const kinds = PROC.kinds;
  const placementStatus = PROC.placementStatus;
  const contributionStatus = PROC.contributionStatus;
  const ACTIVE = new Set(["proposed", "active", "done"]); // declined placements are kept, not counted

  /* ---------- merge ---------- */

  function emptyRecord() {
    return { placements: [], contributions: [], nextStep: "", nextStepDate: "", updatedAt: null, syncedAt: null };
  }

  function normalize(r) {
    const rec = { ...emptyRecord(), ...(r || {}) };
    rec.placements = (rec.placements || []).filter((p) => p && stepById[p.step]);
    rec.contributions = (rec.contributions || []).filter((c) => c && kinds[c.kind]);
    return rec;
  }

  const newer = (a, b) => (a?.updatedAt || "") > (b?.updatedAt || "");

  function readDrafts() {
    try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || "{}"); } catch { return {}; }
  }
  function writeDrafts(d) {
    try {
      if (Object.keys(d).length) localStorage.setItem(DRAFTS_KEY, JSON.stringify(d));
      else localStorage.removeItem(DRAFTS_KEY);
    } catch { /* storage blocked: nothing to keep */ }
  }

  // sync: "none" (nothing added yet), "notion" (matches what is in Notion),
  // "local" (saved here, not yet pushed), "browser" (saved in this browser only).
  function resolve(id, notionCopy) {
    const local = ENR.partners[id];
    const draft = readDrafts()[id];
    let rec = null, sync = "none";
    if (notionCopy) { rec = notionCopy; sync = "notion"; }
    if (local && (!rec || newer(local, rec))) {
      rec = local;
      // Pushed since the last edit, but not pulled back yet.
      sync = local.syncedAt && local.syncedAt >= (local.updatedAt || "") ? "notion" : "local";
    }
    if (draft && (!rec || newer(draft, rec))) { rec = draft; sync = "browser"; }
    return { record: normalize(rec), sync };
  }

  const partners = RAW && Array.isArray(RAW.partners)
    ? RAW.partners.map((p) => {
        const { record, sync } = resolve(p.id, p.flywheelData);
        return { ...p, enrichment: record, sync };
      })
    : [];
  const byId = Object.fromEntries(partners.map((p) => [p.id, p]));

  /* ---------- queries ---------- */

  function placements(p, includeDeclined) {
    return p.enrichment.placements.filter((x) => includeDeclined || ACTIVE.has(x.status));
  }

  function loopsOf(p) {
    return [...new Set(placements(p).map((x) => stepById[x.step].loop))];
  }

  function placedAt(stepId) {
    const out = [];
    for (const p of partners) {
      for (const x of placements(p)) if (x.step === stepId) out.push({ partner: p, placement: x });
    }
    return out;
  }

  function inLoop(loopId) {
    return partners.filter((p) => placements(p).some((x) => stepById[x.step].loop === loopId));
  }

  // Where a contribution lands in the commons flywheel.
  function commonsEntry(c) {
    return kinds[c.kind]?.feeds || "showcase";
  }

  // Contributions tallied against the commons steps they feed.
  function ledger(list) {
    const byStep = Object.fromEntries(FLY.commons.nodes.map((n) => [n.id, { pledged: 0, delivered: 0, commons: 0, items: [] }]));
    const byKind = {};
    const counts = { pledged: 0, delivered: 0, commons: 0 };
    for (const p of list || partners) {
      for (const c of p.enrichment.contributions) {
        const s = byStep[commonsEntry(c)];
        const status = counts[c.status] !== undefined ? c.status : "pledged";
        counts[status]++;
        if (s) { s[status]++; s.items.push({ partner: p, contribution: c }); }
        const k = (byKind[c.kind] ||= { pledged: 0, delivered: 0, commons: 0, amount: { pledged: 0, delivered: 0, commons: 0 } });
        k[status]++;
        const amt = Number(c.amount);
        if (Number.isFinite(amt)) k.amount[status] += amt;
      }
    }
    return { byStep, byKind, counts };
  }

  /* ---------- suggestions for unplaced partners ---------- */

  const COMPUTE = /supercomput|\bGPUs?\b|\bHPC\b|compute (credits|capacity|allocation|donation)|donat\w* compute/i;
  const ALPHA = /\b(fork|customi[sz]e|pilot|deploy\w*)\b/i;

  function suggest(p) {
    const out = [];
    const types = p.types || [];
    const prose = [p.name, p.offer, p.ask, p.notes].filter(Boolean).join(" ");
    const have = new Set(placements(p, true).map((x) => x.step));
    const add = (step, reason) => { if (!have.has(step) && !out.some((s) => s.step === step)) out.push({ step, reason }); };
    if (types.includes("Funder")) add("match", "Contributor type is Funder");
    const items = itemsOf(p).map((n) => roadmap.byName[n]).filter(Boolean);
    const computeItem = items.find((i) => i.epic === "F7");
    if (computeItem) add("pledge", `On compute roadmap item "${computeItem.name}"`);
    if (COMPUTE.test(prose)) add("pledge", "Mentions compute capacity");
    if (ALPHA.test([p.offer, p.ask].filter(Boolean).join(" "))) add("pilot", "Offer or ask mentions a pilot, fork or deployment");
    const buildItem = items.find((i) => i.epic !== "F7");
    if (buildItem) add("showcase", `On roadmap item "${buildItem.name}", which lands in Alpha`);
    const offers = p.offers || [];
    if (offers.includes("Compute")) add("pledge", "Offers compute");
    if (types.includes("Builder")) add("invite", "Contributor type is Builder");
    else if (offers.length) add("invite", `Offers ${offers[0].toLowerCase()}`);
    if (types.includes("Connector")) add("discover", "Contributor type is Connector");
    // With nothing else to go on, a partner we are talking to is at least a lead to match to a gap.
    if (!out.length && !have.has("discover") && (p.status === "Radar" || p.status === "Developing")) {
      out.push({ step: "discover", reason: "No type, offer or roadmap item yet: a lead to match to a gap", weak: true });
    }
    return out.slice(0, 3);
  }

  /* ---------- what a partner could see (groundwork for partner-facing views) ---------- */

  function partnerView(p) {
    return {
      name: p.name,
      placements: placements(p)
        .filter((x) => x.status !== "proposed")
        .map((x) => ({ step: stepById[x.step], status: x.status })),
      contributions: p.enrichment.contributions.filter((c) => c.shareable),
      // Only items on the public roadmap; hidden rows stay internal.
      roadmap: itemsOf(p).map((n) => roadmap.byName[n]).filter((i) => i && i.public),
    };
  }

  /* ---------- saving ---------- */

  async function putFile(id, record) {
    const res = await fetch(`api/enrichment/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    });
    if (!res.ok) throw new Error(`Save failed: ${res.status}`);
  }

  // Saves to data/enrichment.local.js through scripts/serve.mjs. Without the
  // server (a file:// page, or a plain static server) it keeps a draft in this
  // browser instead, and flushDrafts() writes it to the file later.
  async function save(id, record) {
    const rec = normalize({ ...record, updatedAt: new Date().toISOString() });
    const p = byId[id];
    // Date each placement's current status, so flow can be measured later.
    const was = new Map((p?.enrichment.placements || []).map((x) => [x.step, x]));
    rec.placements = rec.placements.map((x) => {
      const old = was.get(x.step);
      return old && old.status === x.status && old.since ? { ...x, since: old.since } : { ...x, since: rec.updatedAt };
    });
    try {
      await putFile(id, rec);
      ENR.partners[id] = rec;
      const d = readDrafts(); delete d[id]; writeDrafts(d);
      if (p) { p.enrichment = rec; p.sync = "local"; }
      return "file";
    } catch {
      const d = readDrafts(); d[id] = rec; writeDrafts(d);
      if (p) { p.enrichment = rec; p.sync = "browser"; }
      return "browser";
    }
  }

  async function flushDrafts() {
    const d = readDrafts();
    let moved = 0;
    for (const [id, rec] of Object.entries(d)) {
      try {
        await putFile(id, rec);
        ENR.partners[id] = rec;
        delete d[id];
        if (byId[id]) byId[id].sync = "local";
        moved++;
      } catch { break; } // no server; try again next time
    }
    writeDrafts(d);
    return moved;
  }

  function draftCount() { return Object.keys(readDrafts()).length; }

  function exportDrafts() {
    return JSON.stringify({ version: 1, partners: readDrafts() }, null, 2);
  }

  window.PartnerModel = {
    available: partners.length > 0,
    pulledAt: RAW?.pulledAt || null,
    via: RAW?.via || null, // "connector" (scripts/import-partners.mjs) or "api" (scripts/pull-partners.mjs)
    source: RAW?.source || "tracker",
    loops, loopById, steps, stepById,
    kinds, placementStatus, contributionStatus,
    partners, byId, roadmap, itemsOf,
    emptyRecord, placements, loopsOf, placedAt, inLoop,
    commonsEntry, ledger, suggest, partnerView,
    save, flushDrafts, draftCount, exportDrafts,
  };
})();
