// Partner pipeline. Three views of the Potluck Partner Tracker:
//   - Stages: one column per pipeline stage, as before.
//   - Flywheels: where each partner sits in the flywheels, what they have
//     contributed, and who still needs a placement.
//   - Notion: the raw rows exactly as pulled, with no enrichment.
// Partner data comes from data/partners.local.js; the flywheel enrichment from
// data/enrichment.local.js, both read through PartnerModel (partners-model.js).
// Partners join the roadmap (roadmap/roadmap.js, plus data/roadmap.local.js when
// present) on the tracker's "Roadmap items" field.

(function () {
  const M = window.PartnerModel;
  const STAGES = [
    { name: "Inbound", hint: "Triaged within 5 working days" },
    { name: "Radar", hint: "Fit call: which flywheel, gap, level" },
    { name: "Developing", hint: "Working session, spec, prototype" },
    { name: "Confirmed", hint: "Signed, or no paper needed" },
    { name: "Live", hint: "Shipped in a showcase, repo or router" },
    { name: "Deferred", hint: "Parked with a revisit date" },
    { name: "No status", hint: "Rows missing a Partner Status" },
  ];
  // Stale thresholds from the technical-partnerships workflow:
  // owned rows untouched for 14 days, Live rows untouched for 30.
  const STALE_DAYS = { Radar: 14, Developing: 14, Confirmed: 14, Live: 30 };
  const PAST_INBOUND = new Set(["Radar", "Developing", "Confirmed", "Live"]);
  // Partners this far along should be tied to something on the roadmap.
  const NEEDS_ITEM = new Set(["Confirmed", "Live"]);
  const NO_OWNER = "__none__";
  const UNPLACED = "__unplaced__";
  const DAY = 86400000;
  const VIEWS = [
    { id: "stages", label: "Stages" },
    { id: "flywheels", label: "Flywheels" },
    { id: "raw", label: "Notion (raw)" },
  ];
  // The raw view's columns: key in partners.local.js -> property name in Notion.
  const RAW_COLUMNS = [
    ["name", "Partner"], ["status", "Partner Status"], ["types", "Contributor Type"],
    ["milestones", "Milestone"], ["sources", "Source"], ["mou", "MOU Status"], ["nda", "NDA signed"],
    ["owners", "Relationship Owner"], ["inbound", "Inbound Date"], ["website", "Website"],
    ["offer", "Offer"], ["ask", "Ask"], ["notes", "Status Notes"], ["roadmapItems", "Roadmap items"],
    ["offers", "Offers"], ["reach", "Reach"],
    ["lanes", "Lane"], ["flywheel", "Flywheel"], ["flywheelSteps", "Flywheel step"], ["level", "Level"],
    ["showcases", "Showcase"], ["engCounterpart", "Eng counterpart"], ["nextStep", "Next step"],
    ["nextStepDate", "Next step date"], ["contributionSummary", "Contributions"], ["edited", "Last edited time"],
  ];
  const SYNC = {
    none: "",
    notion: "In Notion",
    local: "Saved here, not yet in Notion",
    browser: "Saved in this browser only",
  };

  const $ = (id) => document.getElementById(id);

  if (!M.available) {
    showEmpty();
    return;
  }

  const RM = M.roadmap;
  const haveItemField = M.partners.some((p) => Array.isArray(p.roadmapItems));

  const now = Date.now();
  const partners = M.partners.map((p) => {
    const stage = STAGES.some((s) => s.name === p.status) ? p.status : "No status";
    const owners = p.owners || [];
    const age = p.edited ? Math.floor((now - Date.parse(p.edited)) / DAY) : null;
    const items = M.itemsOf(p);
    const offers = p.offers || [];
    const text = [p.name, p.offer, p.ask, p.notes, ...(p.types || []), ...items, ...offers].join(" ").toLowerCase();
    return Object.assign(p, { stage, owners, age, items, offers, text });
  });

  function flagsOf(p) {
    const flags = [];
    if (PAST_INBOUND.has(p.stage) && p.owners.length === 0) flags.push("No owner");
    if (p.owners.length && STALE_DAYS[p.stage] && p.age !== null && p.age >= STALE_DAYS[p.stage]) {
      flags.push(`Untouched ${p.age} days`);
    }
    if (PAST_INBOUND.has(p.stage) && !M.placements(p).length) flags.push("No flywheel placement");
    if (haveItemField && NEEDS_ITEM.has(p.stage) && !p.items.length) flags.push("No roadmap item");
    const unknown = RM.available ? p.items.filter((n) => !RM.byName[n]) : [];
    if (unknown.length) flags.push(`Not on the roadmap: ${unknown.join(", ")}`);
    return flags;
  }

  // Inbound is most of the tracker (form submissions), so it starts collapsed.
  const state = {
    view: "stages", q: "", owner: "", type: "", milestone: "", flywheel: "", item: "", offers: "",
    attention: false, hidden: new Set(["Inbound"]), sort: { key: "name", dir: 1 },
  };
  let draft = null; // the open partner's enrichment, being edited

  $("lede").textContent =
    `${partners.length} partners in the ${M.source}, pulled ${formatWhen(M.pulledAt)}.`;
  $("toolbar").hidden = false;
  $("views").hidden = false;
  fillSelect("owner", "All owners", uniq(partners.flatMap((p) => p.owners)), [[NO_OWNER, "No owner"]]);
  fillSelect("type", "All types", uniq(partners.flatMap((p) => p.types || [])));
  fillSelect("milestone", "All milestones", uniq(partners.flatMap((p) => p.milestones || [])));
  fillSelect("item", "All roadmap items", uniq(partners.flatMap((p) => p.items)), [[NO_OWNER, "No roadmap item"]]);
  fillSelect("offers", "Anything", uniq(partners.flatMap((p) => p.offers)));
  $("flywheel").innerHTML = [["", "All flywheels"], [UNPLACED, "No placement yet"], ...M.loops.map((l) => [l.id, l.title])]
    .map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");

  $("views").innerHTML = VIEWS.map((v) =>
    `<button type="button" class="tab" role="tab" data-view="${v.id}">${esc(v.label)}</button>`).join("");
  $("views").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]");
    if (b) setHash({ view: b.dataset.view });
  });

  $("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  for (const key of ["owner", "type", "milestone", "flywheel", "item", "offers"]) {
    $(key).addEventListener("change", (e) => { state[key] = e.target.value; render(); });
  }
  $("attention").addEventListener("change", (e) => { state.attention = e.target.checked; render(); });
  $("detail").addEventListener("click", (e) => { if (e.target === $("detail")) $("detail").close(); });
  $("detail").addEventListener("close", () => { if (readHash().partner) setHash({ partner: null }); });
  $("board").addEventListener("click", (e) => {
    const el = e.target.closest("[data-id]");
    if (el) setHash({ partner: el.dataset.id });
    const th = e.target.closest("[data-sort]");
    if (th) {
      const key = th.dataset.sort;
      state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : 1 };
      render();
    }
  });
  window.addEventListener("hashchange", syncHash);

  syncHash();
  M.flushDrafts().then((n) => { if (n) render(); renderSyncNote(); });

  /* ---------- routing: #view=flywheels&partner=<id> ---------- */

  function readHash() {
    const q = new URLSearchParams(location.hash.slice(1));
    const view = VIEWS.some((v) => v.id === q.get("view")) ? q.get("view") : "stages";
    return { view, partner: q.get("partner") };
  }

  function setHash(change) {
    const cur = readHash();
    const next = { ...cur, ...change };
    const q = new URLSearchParams();
    if (next.view !== "stages") q.set("view", next.view);
    if (next.partner) q.set("partner", next.partner);
    const hash = q.toString();
    if (location.hash.slice(1) !== hash) location.hash = hash;
    else syncHash();
  }

  function syncHash() {
    const h = readHash();
    if (h.view !== state.view || !$("board").childElementCount) {
      state.view = h.view;
      render();
    }
    if (h.partner && M.byId[h.partner]) {
      // Arriving from a roadmap link: make sure the partner's column is showing.
      if (state.hidden.delete(M.byId[h.partner].stage)) render();
      if (!$("detail").open || $("detail").dataset.id !== h.partner) openDetail(h.partner);
    } else if ($("detail").open) {
      $("detail").close();
    }
  }

  /* ---------- filtering ---------- */

  function matches(p) {
    if (state.q && !p.text.includes(state.q)) return false;
    if (state.owner === NO_OWNER && p.owners.length) return false;
    if (state.owner && state.owner !== NO_OWNER && !p.owners.includes(state.owner)) return false;
    if (state.type && !(p.types || []).includes(state.type)) return false;
    if (state.milestone && !(p.milestones || []).includes(state.milestone)) return false;
    if (state.item === NO_OWNER && p.items.length) return false;
    if (state.item && state.item !== NO_OWNER && !p.items.includes(state.item)) return false;
    if (state.offers && !p.offers.includes(state.offers)) return false;
    if (state.flywheel === UNPLACED && M.placements(p).length) return false;
    if (state.flywheel && state.flywheel !== UNPLACED && !M.loopsOf(p).includes(state.flywheel)) return false;
    if (state.attention && !flagsOf(p).length) return false;
    return true;
  }

  function render() {
    const shown = partners.filter(matches);
    const byStage = new Map(STAGES.map((s) => [s.name, []]));
    for (const p of shown) byStage.get(p.stage).push(p);
    for (const list of byStage.values()) {
      list.sort((a, b) => flagsOf(b).length - flagsOf(a).length || (a.age ?? 1e9) - (b.age ?? 1e9));
    }
    const stages = STAGES.filter((s) => s.name !== "No status" || byStage.get(s.name).length);
    const visible = shown.filter((p) => !state.hidden.has(p.stage));

    document.querySelectorAll("#views [data-view]").forEach((b) => {
      b.setAttribute("aria-selected", b.dataset.view === state.view ? "true" : "false");
    });
    $("board").className = `board board--${state.view}`;
    renderStages(stages, byStage);
    renderAttention();
    renderSyncNote();
    if (state.view === "flywheels") renderFlywheels(visible);
    else if (state.view === "raw") renderRaw(visible);
    else renderBoard(stages.filter((s) => !state.hidden.has(s.name)), byStage);
  }

  function renderStages(stages, byStage) {
    const total = partners.length;
    $("stages").innerHTML = stages.map((s) => {
      const n = byStage.get(s.name).length;
      const all = partners.filter((p) => p.stage === s.name).length;
      const on = !state.hidden.has(s.name);
      return `<button type="button" class="stage-tile${on ? " is-on" : ""}" data-stage="${esc(s.name)}"
          aria-pressed="${on}" title="${on ? "Hide" : "Show"} the ${esc(s.name)} column">
        <span class="stage-name">${esc(s.name)}</span>
        <span class="stage-count">${n}${n !== all ? `<small> of ${all}</small>` : ""}</span>
        <span class="stage-bar" aria-hidden="true"><span style="width:${total ? (all / total) * 100 : 0}%"></span></span>
        <span class="stage-hint">${esc(s.hint)}</span>
      </button>`;
    }).join("");
    $("stages").querySelectorAll(".stage-tile").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.stage;
        state.hidden.has(name) ? state.hidden.delete(name) : state.hidden.add(name);
        render();
      });
    });
  }

  function renderAttention() {
    const flagged = partners.map(flagsOf);
    const unowned = flagged.filter((f) => f.includes("No owner")).length;
    const stale = flagged.filter((f) => f.some((x) => x.startsWith("Untouched"))).length;
    const unplaced = flagged.filter((f) => f.includes("No flywheel placement")).length;
    const noItem = flagged.filter((f) => f.includes("No roadmap item")).length;
    const offMap = flagged.filter((f) => f.some((x) => x.startsWith("Not on the roadmap"))).length;
    const any = flagged.filter((f) => f.length).length;
    const parts = [
      `${unowned} past Inbound with no owner`,
      `${stale} owned but untouched (14 days, or 30 once Live)`,
      `${unplaced} past Inbound with no flywheel placement`,
    ];
    if (haveItemField) parts.push(`${noItem} Confirmed or Live with no roadmap item`);
    if (offMap) parts.push(`${offMap} naming a roadmap item that doesn't exist`);
    const note = $("attention-note");
    note.hidden = !any;
    note.innerHTML = `<span class="flag-icon" aria-hidden="true">!</span>
      <span><strong>${any} need attention:</strong> ${parts.join(", ")}.</span>`;
  }

  function renderSyncNote() {
    const drafts = M.draftCount();
    const unpushed = partners.filter((p) => p.sync === "local").length;
    const note = $("sync-note");
    const parts = [];
    if (drafts) {
      parts.push(`<span><strong>${drafts} partner${drafts === 1 ? "" : "s"} saved in this browser only.</strong>
        Start <code>node scripts/serve.mjs</code> and reload to save to file, or
        <button type="button" class="linklike" id="export-drafts">download them</button>.</span>`);
    }
    if (unpushed) {
      parts.push(`<span><strong>${unpushed} partner${unpushed === 1 ? " has" : "s have"} flywheel edits not yet in Notion.</strong>
        Run <code>node scripts/push-enrichment.mjs</code> to review, then add <code>--write</code>.</span>`);
    }
    note.hidden = !parts.length;
    note.innerHTML = parts.join("");
    $("export-drafts")?.addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([M.exportDrafts()], { type: "application/json" }));
      a.download = "enrichment-drafts.json";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  /* ---------- stages view ---------- */

  function renderBoard(stages, byStage) {
    if (!stages.length) {
      $("board").innerHTML = `<p class="board-empty">All columns are hidden. Click a stage above to show it.</p>`;
      return;
    }
    $("board").innerHTML = stages.map((s) => {
      const list = byStage.get(s.name);
      return `<div class="column">
        <h2 class="column-head">${esc(s.name)} <span>${list.length}</span></h2>
        <ul class="cards-list">${list.map((p) => card(p)).join("") || `<li class="column-empty">Nothing matches</li>`}</ul>
      </div>`;
    }).join("");
  }

  function card(p, opts = {}) {
    const blurb = p.offer || p.notes || p.ask || "";
    const tags = [...(p.types || []), ...(p.milestones || [])];
    const flags = flagsOf(p);
    const placed = opts.placement ? [] : M.placements(p);
    return `<li><button type="button" class="card${flags.length ? " is-flagged" : ""}" data-id="${esc(p.id)}">
      <span class="card-name">${window.Portrait ? `<span class="card-face" aria-hidden="true">${window.Portrait.svg(p, { size: 30, label: false })}</span>` : ""}${esc(p.name || "Untitled")}</span>
      <span class="card-meta">${esc(p.stage)} · ${esc(p.owners.join(", ") || "No owner")}${p.age !== null ? ` · edited ${ago(p.age)}` : ""}</span>
      ${opts.placement ? placementLine(opts.placement) : ""}
      ${!opts.placement && blurb ? `<span class="card-blurb">${esc(clip(blurb, 140))}</span>` : ""}
      ${placed.length ? `<span class="pills">${placed.map(placementPill).join("")}</span>` : ""}
      ${opts.suggest ? suggestionLine(p) : ""}
      ${tags.length && !opts.placement ? `<span class="pills">${tags.map((t) => `<span class="pill pill--quiet">${esc(t)}</span>`).join("")}</span>` : ""}
      ${p.items.length ? `<span class="pills">${p.items.map((t) => `<span class="pill pill--item">${esc(t)}</span>`).join("")}</span>` : ""}
      ${contributionLine(p)}
      ${flags.map((f) => `<span class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</span>`).join("")}
      ${p.sync === "local" || p.sync === "browser" ? `<span class="sync-mark">${esc(SYNC[p.sync])}</span>` : ""}
    </button></li>`;
  }

  function placementPill(x) {
    const s = M.stepById[x.step];
    return `<span class="pill pill--${s.loop === "commons" ? "coral" : "teal"} pill--${x.status}">${esc(s.label)}</span>`;
  }

  function placementLine(x) {
    const status = M.placementStatus.find((s) => s.id === x.status)?.label || x.status;
    return `<span class="card-placement"><span class="status status--${esc(x.status)}">${esc(status)}</span>${x.note ? ` ${esc(clip(x.note, 110))}` : ""}</span>`;
  }

  function suggestionLine(p) {
    const s = M.suggest(p)[0];
    if (!s) return "";
    return `<span class="card-suggest">Suggested: <strong>${esc(M.stepById[s.step].label)}</strong> · ${esc(s.reason)}</span>`;
  }

  function contributionLine(p) {
    const cs = p.enrichment.contributions;
    if (!cs.length) return "";
    const inCommons = cs.filter((c) => c.status === "commons").length;
    return `<span class="card-contrib">${cs.length} contribution${cs.length === 1 ? "" : "s"}${inCommons ? `, ${inCommons} in the commons` : ""}</span>`;
  }

  /* ---------- flywheels view ---------- */

  function renderFlywheels(list) {
    const unplaced = list.filter((p) => !M.placements(p).length && p.stage !== "Deferred");
    unplaced.sort((a, b) => STAGES.findIndex((s) => s.name === b.stage) - STAGES.findIndex((s) => s.name === a.stage));
    const ledger = M.ledger(list);

    const columns = M.loops.map((loop) => {
      const groups = M.steps.filter((s) => s.loop === loop.id).map((step) => {
        const here = M.placedAt(step.id).filter((x) => list.includes(x.partner));
        return { step, here };
      });
      const count = new Set(groups.flatMap((g) => g.here.map((x) => x.partner.id))).size;
      return `<div class="column column--${loop.id === "commons" ? "coral" : "teal"}">
        <h2 class="column-head">${esc(loop.title)} <span>${count}</span></h2>
        ${groups.map(({ step, here }) => `
          <section class="step-group">
            <h3 class="step-head">${esc(step.title)} <span>${esc(step.sub)}</span></h3>
            ${step.process ? `<p class="step-done">Done when: ${esc(step.process.done)}</p>` : ""}
            <ul class="cards-list">${here.map((x) => card(x.partner, { placement: x.placement })).join("") ||
              `<li class="column-empty">No one here yet</li>`}</ul>
          </section>`).join("")}
      </div>`;
    }).join("");

    $("board").innerHTML = `
      ${ledgerStrip(ledger)}
      <div class="flywheel-columns">
        <div class="column column--queue">
          <h2 class="column-head">Needs a placement <span>${unplaced.length}</span></h2>
          <p class="column-note">Which flywheel, and which step? Open a partner to place them.</p>
          <ul class="cards-list">${unplaced.map((p) => card(p, { suggest: true })).join("") ||
            `<li class="column-empty">Everyone shown has a placement</li>`}</ul>
        </div>
        ${columns}
      </div>`;
  }

  function ledgerStrip(ledger) {
    const { counts, byKind, byStep } = ledger;
    const total = counts.pledged + counts.delivered + counts.commons;
    const amount = (kind, status) => byKind[kind]?.amount[status] || 0;
    const money = (n) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
    const capital = amount("capital", "pledged") + amount("capital", "delivered") + amount("capital", "commons");
    const compute = amount("compute", "pledged") + amount("compute", "delivered") + amount("compute", "commons");
    const steps = Object.entries(byStep).map(([id, s]) => {
      const n = s.pledged + s.delivered + s.commons;
      return `<li><span class="ledger-step">${esc(M.stepById[id].title)}</span>
        <span class="ledger-bar" aria-hidden="true">
          <span class="seg seg--commons" style="flex:${s.commons}"></span>
          <span class="seg seg--delivered" style="flex:${s.delivered}"></span>
          <span class="seg seg--pledged" style="flex:${s.pledged}"></span>
          <span class="seg seg--empty" style="flex:${n ? 0 : 1}"></span>
        </span>
        <span class="ledger-n">${n}</span></li>`;
    }).join("");
    return `<section class="ledger" aria-label="Contributions to the commons">
      <div class="ledger-tiles">
        <div class="ledger-tile"><span class="ledger-label">In the commons</span><span class="ledger-value">${counts.commons}<small> of ${total}</small></span></div>
        <div class="ledger-tile"><span class="ledger-label">Delivered, not yet open</span><span class="ledger-value">${counts.delivered}</span></div>
        <div class="ledger-tile"><span class="ledger-label">Pledged</span><span class="ledger-value">${counts.pledged}</span></div>
        <div class="ledger-tile"><span class="ledger-label">Capital</span><span class="ledger-value">${capital ? money(capital) : "–"}</span></div>
        <div class="ledger-tile"><span class="ledger-label">Compute</span><span class="ledger-value">${compute ? compute.toLocaleString() + "<small> GPU-hours</small>" : "–"}</span></div>
      </div>
      <div class="ledger-feeds">
        <p class="ledger-caption">Where contributions land in the commons flywheel
          <span class="key"><i class="seg--commons"></i>In the commons <i class="seg--delivered"></i>Delivered <i class="seg--pledged"></i>Pledged</span></p>
        <ul>${steps}</ul>
      </div>
    </section>`;
  }

  /* ---------- raw view ---------- */

  function rawValue(p, key) {
    const v = p[key];
    if (Array.isArray(v)) return v.join(", ");
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (key === "edited" && v) return v.slice(0, 10);
    return v ?? "";
  }

  function renderRaw(list) {
    const cols = RAW_COLUMNS.filter(([key]) => partners.some((p) => p[key] !== undefined));
    const { key, dir } = state.sort;
    const rows = [...list].sort((a, b) => String(rawValue(a, key)).localeCompare(String(rawValue(b, key))) * dir);
    $("board").innerHTML = `
      <p class="raw-note">${rows.length} rows as pulled from Notion, ${formatWhen(M.pulledAt)}. Nothing here is added by this dashboard. Click a row for its flywheel details.</p>
      <div class="raw-wrap"><table class="raw">
        <thead><tr>${cols.map(([k, label]) =>
          `<th scope="col" data-sort="${k}" aria-sort="${k === key ? (dir > 0 ? "ascending" : "descending") : "none"}">${esc(label)}${k === key ? (dir > 0 ? " ↑" : " ↓") : ""}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((p) => `<tr data-id="${esc(p.id)}" tabindex="0">${cols.map(([k]) => {
          const v = String(rawValue(p, k));
          return `<td${v.length > 60 ? ` title="${esc(v)}"` : ""}>${esc(clip(v, 90))}</td>`;
        }).join("")}</tr>`).join("")}</tbody>
      </table></div>`;
    $("board").querySelectorAll("tr[data-id]").forEach((tr) => {
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") setHash({ partner: tr.dataset.id }); });
    });
  }

  /* ---------- detail and editor ---------- */

  function openDetail(id) {
    const p = M.byId[id];
    if (!p) return;
    draft = structuredClone(p.enrichment);
    const rows = [
      ["Stage", p.stage],
      ["Owner", p.owners.join(", ") || "No owner"],
      ["Contributor type", (p.types || []).join(", ")],
      ["Milestone", (p.milestones || []).join(", ")],
      ["Roadmap items", p.items.length ? "__items__" : ""],
      ["Says they offer", p.offers.join(", ")],
      ["Reach", p.reach],
      ["Source", (p.sources || []).join(", ")],
      ["MOU", p.mou],
      ["NDA signed", p.nda ? "Yes" : ""],
      ["Inbound", p.inbound],
      ["Lane", (p.lanes || []).join(", ")],
      ["Level", p.level],
      ["Last edited", p.edited ? `${p.edited.slice(0, 10)} (${ago(p.age)})` : ""],
    ].filter(([, v]) => v);
    const prose = [["Offer", p.offer], ["Ask", p.ask], ["Status notes", p.notes]].filter(([, v]) => v);
    const site = safeUrl(p.website);
    const flags = flagsOf(p);
    $("detail").dataset.id = id;
    $("detail-body").innerHTML = `
      <div class="detail-head">
        <h2 id="detail-title">${esc(p.name || "Untitled")}</h2>
        <button type="button" class="detail-close" aria-label="Close">×</button>
      </div>
      ${flags.map((f) => `<p class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</p>`).join("")}
      <div class="detail-grid">
        <section class="detail-notion" aria-labelledby="from-notion">
          <h3 id="from-notion" class="section-label">From Notion</h3>
          <dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === "__items__" ? itemLinks(p.items) : esc(v)}</dd>`).join("")}</dl>
          ${prose.map(([k, v]) => `<h4>${esc(k)}</h4><p class="prose">${esc(v)}</p>`).join("")}
          <p class="detail-links">
            ${safeUrl(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a>` : ""}
            ${site ? `<a href="${esc(site)}" target="_blank" rel="noopener">Website</a>` : ""}
          </p>
        </section>
        <section class="detail-enrich" aria-labelledby="in-flywheels">
          <h3 id="in-flywheels" class="section-label">In the flywheels
            <span class="sync-mark" id="sync-state">${esc(SYNC[p.sync])}</span></h3>
          <form id="enrich" autocomplete="off"></form>
        </section>
      </div>`;
    $("detail-body").querySelector(".detail-close").addEventListener("click", () => $("detail").close());
    renderEditor(p);
    if (!$("detail").open) $("detail").showModal();
  }

  function itemLinks(names) {
    return names.map((n) => RM.byName[n]
      ? `<a href="roadmap.html#item=${encodeURIComponent(n)}">${esc(n)}</a> <span class="muted-inline">${esc(itemStatus(RM.byName[n]))}</span>`
      : `${esc(n)} <span class="muted-inline">(not on the roadmap)</span>`).join(", ");
  }

  function itemStatus(i) {
    return { live: "live", building: "in progress", missing: "not started" }[i.status] || i.status || "";
  }

  // Roadmap items a contribution can name: the partner's own first, then the rest.
  function itemOptions(p, selected) {
    if (!RM.available) return "";
    const own = p.items.filter((n) => RM.byName[n]);
    const rest = RM.items.map((i) => i.name).filter((n) => !own.includes(n)).sort((a, b) => a.localeCompare(b));
    const opt = (n) => `<option value="${esc(n)}"${n === selected ? " selected" : ""}>${esc(n)} (${esc(itemStatus(RM.byName[n]))})</option>`;
    return `<option value="">None</option>
      ${own.length ? `<optgroup label="This partner's roadmap items">${own.map(opt).join("")}</optgroup>` : ""}
      <optgroup label="All roadmap items">${rest.map(opt).join("")}</optgroup>`;
  }

  function stepOptions(selected) {
    return M.loops.map((l) => `<optgroup label="${esc(l.title)}">${M.steps.filter((s) => s.loop === l.id).map((s) =>
      `<option value="${s.id}"${s.id === selected ? " selected" : ""}>${esc(s.title)}: ${esc(s.sub)}</option>`).join("")}</optgroup>`).join("");
  }

  function options(list, selected) {
    return list.map((o) => `<option value="${esc(o.id)}"${o.id === selected ? " selected" : ""}>${esc(o.label)}</option>`).join("");
  }

  function renderEditor(p) {
    const form = $("enrich");
    const suggestions = M.suggest({ ...p, enrichment: draft });
    const kindOpts = Object.entries(M.kinds).map(([id, k]) => ({ id, label: k.label }));
    form.innerHTML = `
      <fieldset>
        <legend>Placements <span class="legend-hint">Which flywheel and which step this partner works through</span></legend>
        ${draft.placements.map((x, i) => {
          const proc = M.stepById[x.step]?.process;
          return `<div class="row row--placement" data-list="placements" data-i="${i}">
            <label class="field"><span>Step</span><select data-k="step">${stepOptions(x.step)}</select></label>
            <label class="field"><span>Status</span><select data-k="status">${options(M.placementStatus, x.status)}</select></label>
            <label class="field field--grow"><span>Note</span><input data-k="note" value="${esc(x.note || "")}" placeholder="Why here, what next"></label>
            <button type="button" class="remove" data-remove aria-label="Remove placement">×</button>
            ${proc ? `<dl class="process"><dt>They</dt><dd>${esc(proc.partner)}</dd><dt>We</dt><dd>${esc(proc.us)}</dd><dt>Done when</dt><dd>${esc(proc.done)}</dd></dl>` : ""}
          </div>`;
        }).join("") || `<p class="empty-row">Not placed in any flywheel yet.</p>`}
        <div class="row-actions">
          <button type="button" class="add" data-add="placements">Add placement</button>
          ${suggestions.map((s) => `<button type="button" class="suggest" data-suggest="${s.step}">
            + ${esc(M.stepById[s.step].label)} <span>${esc(s.reason)}</span></button>`).join("")}
        </div>
      </fieldset>

      <fieldset>
        <legend>Contributions <span class="legend-hint">What they put in, and whether it has reached the commons</span></legend>
        ${draft.contributions.map((c, i) => {
          const kind = M.kinds[c.kind];
          return `<div class="row row--contribution" data-list="contributions" data-i="${i}">
            <label class="field"><span>Kind</span><select data-k="kind">${options(kindOpts, c.kind)}</select></label>
            <label class="field field--grow"><span>What</span><input data-k="summary" value="${esc(c.summary || "")}" placeholder="e.g. Swahili speech dataset"></label>
            <label class="field field--amount"><span>Amount${kind?.unit ? ` (${esc(kind.unit)})` : ""}</span><input data-k="amount" type="number" min="0" step="any" value="${esc(c.amount ?? "")}"></label>
            ${RM.available ? `<label class="field"><span>Roadmap item</span><select data-k="item">${itemOptions(p, c.item)}</select></label>` : ""}
            <label class="field"><span>Status</span><select data-k="status">${options(M.contributionStatus, c.status)}</select></label>
            <label class="field"><span>Date</span><input data-k="date" type="date" value="${esc(c.date || "")}"></label>
            <label class="check check--small"><input type="checkbox" data-k="shareable"${c.shareable ? " checked" : ""}> Partner can see</label>
            <button type="button" class="remove" data-remove aria-label="Remove contribution">×</button>
            <p class="lands">Lands in the commons at <strong>${esc(M.stepById[M.commonsEntry(c)].title)}</strong>${
              c.item && RM.byName[c.item]?.status === "live" && c.status !== "commons"
                ? `. <span class="hint">“${esc(c.item)}” is live on the roadmap: is this in the commons now?</span>` : ""}</p>
          </div>`;
        }).join("") || `<p class="empty-row">No contributions logged.</p>`}
        <div class="row-actions"><button type="button" class="add" data-add="contributions">Add contribution</button></div>
      </fieldset>

      <fieldset>
        <legend>Next step</legend>
        <div class="row">
          <label class="field field--grow"><span>What</span><input id="next-step" value="${esc(draft.nextStep || "")}"></label>
          <label class="field"><span>By</span><input id="next-date" type="date" value="${esc(draft.nextStepDate || "")}"></label>
        </div>
      </fieldset>

      <div class="save-bar">
        <button type="submit" class="save">Save</button>
        <span class="save-msg" id="save-msg" role="status"></span>
      </div>`;

    form.oninput = form.onchange = (e) => {
      const t = e.target;
      if (t.id === "next-step") draft.nextStep = t.value;
      else if (t.id === "next-date") draft.nextStepDate = t.value;
      const row = t.closest("[data-list]");
      if (!row || !t.dataset.k) return;
      const item = draft[row.dataset.list][+row.dataset.i];
      item[t.dataset.k] = t.type === "checkbox" ? t.checked : t.type === "number" ? (t.value === "" ? null : +t.value) : t.value;
      $("save-msg").textContent = "Unsaved changes";
      // Step and kind change the hints under the row.
      if (e.type === "change" && ["step", "kind", "item", "status"].includes(t.dataset.k)) renderEditor(p);
    };
    form.onclick = (e) => {
      const add = e.target.closest("[data-add]");
      const sug = e.target.closest("[data-suggest]");
      const rm = e.target.closest("[data-remove]");
      if (add?.dataset.add === "placements") {
        draft.placements.push({ step: suggestions[0]?.step || "invite", status: "proposed", note: "" });
      } else if (add?.dataset.add === "contributions") {
        const step = M.stepById[draft.placements[0]?.step];
        const kind = step?.process?.kinds?.[0] || "code";
        draft.contributions.push({ id: newId(), kind, summary: "", amount: null, item: p.items.length === 1 ? p.items[0] : "", status: "pledged", date: "", shareable: false });
      } else if (sug) {
        draft.placements.push({ step: sug.dataset.suggest, status: "proposed", note: "" });
      } else if (rm) {
        const row = rm.closest("[data-list]");
        draft[row.dataset.list].splice(+row.dataset.i, 1);
      } else {
        return;
      }
      renderEditor(p);
      $("save-msg").textContent = "Unsaved changes";
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      $("save-msg").textContent = "Saving…";
      const where = await M.save(p.id, draft);
      draft = structuredClone(p.enrichment);
      $("save-msg").textContent = where === "file"
        ? "Saved to data/enrichment.local.js"
        : "Saved in this browser only: start scripts/serve.mjs to save to file";
      $("sync-state").textContent = SYNC[p.sync];
      render();
    };
  }

  function newId() {
    return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- empty state and helpers ---------- */

  function showEmpty() {
    $("lede").textContent = "No partner data on this machine yet.";
    $("stages").hidden = true;
    const empty = $("empty");
    empty.hidden = false;
    empty.innerHTML = `
      <h2>Pull the tracker from Notion</h2>
      <p>Partner data is private, so it never goes into this repo. Each person pulls it to their own machine:</p>
      <ol>
        <li>Create an internal integration at <a href="https://www.notion.so/profile/integrations">notion.so/profile/integrations</a> with read access, and copy its token.</li>
        <li>On the Potluck Partner Tracker in Notion, open <em>⋯ → Connections</em> and add the integration.</li>
        <li>Put <code>NOTION_TOKEN=…</code> in a <code>.env</code> file at the repo root.</li>
        <li>Run <code>node scripts/pull-partners.mjs</code>, then <code>node scripts/serve.mjs</code>, and open <a href="http://localhost:8000/pipeline.html">localhost:8000/pipeline.html</a>.</li>
      </ol>`;
  }

  function fillSelect(id, allLabel, values, extra = []) {
    const opts = [["", allLabel], ...extra, ...values.map((v) => [v, v])];
    $(id).innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
  }

  function uniq(list) { return [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b)); }
  function clip(s, n) { return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; }
  function ago(days) { return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`; }
  function formatWhen(iso) {
    if (!iso) return "at an unknown time";
    const d = new Date(iso);
    return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : ""; }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
})();
