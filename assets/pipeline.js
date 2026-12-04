// Partner pipeline: draws window.PARTNER_DATA (from data/partners.local.js,
// written by scripts/pull-partners.mjs) as a board with one column per stage.
// Partners join the roadmap (roadmap/roadmap.js, plus data/roadmap.local.js when present)
// on the tracker's "Roadmap items" field.

(function () {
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
  const NEEDS_OWNER = new Set(["Radar", "Developing", "Confirmed", "Live"]);
  // Partners this far along should be tied to something on the roadmap.
  const NEEDS_ITEM = new Set(["Confirmed", "Live"]);
  const NO_OWNER = "__none__";
  const DAY = 86400000;

  const $ = (id) => document.getElementById(id);
  const data = window.PARTNER_DATA;

  if (!data || !Array.isArray(data.partners)) {
    showEmpty();
    return;
  }

  const roadmapNames = new Set([
    ...((window.ROADMAP_DATA && window.ROADMAP_DATA.items) || []).map((i) => i.name),
    ...((window.ROADMAP_LOCAL && window.ROADMAP_LOCAL.hidden) || []).map((i) => i.name),
  ]);
  const haveRoadmap = roadmapNames.size > 0;
  const haveItemField = data.partners.some((p) => Array.isArray(p.roadmapItems));

  const now = Date.now();
  const partners = data.partners.map((p) => {
    const stage = STAGES.some((s) => s.name === p.status) ? p.status : "No status";
    const owners = p.owners || [];
    const age = p.edited ? Math.floor((now - Date.parse(p.edited)) / DAY) : null;
    const flags = [];
    if (NEEDS_OWNER.has(stage) && owners.length === 0) flags.push("No owner");
    if (owners.length && STALE_DAYS[stage] && age !== null && age >= STALE_DAYS[stage]) {
      flags.push(`Untouched ${age} days`);
    }
    const items = p.roadmapItems || [];
    if (haveItemField && NEEDS_ITEM.has(stage) && items.length === 0) flags.push("No roadmap item");
    const unknown = haveRoadmap ? items.filter((s) => !roadmapNames.has(s)) : [];
    if (unknown.length) flags.push(`Not on the roadmap: ${unknown.join(", ")}`);
    const text = [p.name, p.offer, p.ask, p.notes, ...(p.types || []), ...items].join(" ").toLowerCase();
    return { ...p, stage, owners, age, flags, items, text };
  });

  // Inbound is most of the tracker (form submissions), so it starts collapsed.
  const state = { q: "", owner: "", type: "", milestone: "", item: "", attention: false, hidden: new Set(["Inbound"]) };

  $("lede").textContent =
    `${partners.length} partners in the ${data.source || "tracker"}, pulled ${formatWhen(data.pulledAt)}.`;
  $("toolbar").hidden = false;
  fillSelect("owner", "All owners", uniq(partners.flatMap((p) => p.owners)), [[NO_OWNER, "No owner"]]);
  fillSelect("type", "All types", uniq(partners.flatMap((p) => p.types || [])));
  fillSelect("milestone", "All milestones", uniq(partners.flatMap((p) => p.milestones || [])));
  fillSelect("item", "All roadmap items", uniq(partners.flatMap((p) => p.items)), [[NO_OWNER, "No roadmap item"]]);

  $("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  for (const key of ["owner", "type", "milestone", "item"]) {
    $(key).addEventListener("change", (e) => { state[key] = e.target.value; render(); });
  }
  $("attention").addEventListener("change", (e) => { state.attention = e.target.checked; render(); });
  $("detail").addEventListener("click", (e) => { if (e.target === $("detail")) $("detail").close(); });

  render();
  openFromHash();
  window.addEventListener("hashchange", openFromHash);
  $("detail").addEventListener("close", () => {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  });

  // #partner=<id> opens one partner, so the roadmap page can link straight to it.
  function openFromHash() {
    const id = new URLSearchParams(location.hash.slice(1)).get("partner");
    const p = id && partners.find((x) => x.id === id);
    if (!p) return;
    state.hidden.delete(p.stage);
    render();
    openDetail(id);
  }

  function matches(p) {
    if (state.q && !p.text.includes(state.q)) return false;
    if (state.owner === NO_OWNER && p.owners.length) return false;
    if (state.owner && state.owner !== NO_OWNER && !p.owners.includes(state.owner)) return false;
    if (state.type && !(p.types || []).includes(state.type)) return false;
    if (state.milestone && !(p.milestones || []).includes(state.milestone)) return false;
    if (state.item === NO_OWNER && p.items.length) return false;
    if (state.item && state.item !== NO_OWNER && !p.items.includes(state.item)) return false;
    if (state.attention && !p.flags.length) return false;
    return true;
  }

  function render() {
    const shown = partners.filter(matches);
    const byStage = new Map(STAGES.map((s) => [s.name, []]));
    for (const p of shown) byStage.get(p.stage).push(p);
    for (const list of byStage.values()) {
      list.sort((a, b) => b.flags.length - a.flags.length || (a.age ?? 1e9) - (b.age ?? 1e9));
    }
    const stages = STAGES.filter((s) => s.name !== "No status" || byStage.get(s.name).length);

    renderStages(stages, byStage);
    renderAttention();
    renderBoard(stages.filter((s) => !state.hidden.has(s.name)), byStage);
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
    const unowned = partners.filter((p) => p.flags.includes("No owner")).length;
    const stale = partners.filter((p) => p.flags.some((f) => f.startsWith("Untouched"))).length;
    const noItem = partners.filter((p) => p.flags.includes("No roadmap item")).length;
    const offMap = partners.filter((p) => p.flags.some((f) => f.startsWith("Not on the roadmap"))).length;
    const flagged = partners.filter((p) => p.flags.length).length;
    const parts = [
      `${unowned} past Inbound with no owner`,
      `${stale} owned but untouched (14 days, or 30 once Live)`,
    ];
    if (haveItemField) parts.push(`${noItem} Confirmed or Live with no roadmap item`);
    if (offMap) parts.push(`${offMap} naming a roadmap item that doesn't exist`);
    const note = $("attention-note");
    note.hidden = !flagged;
    note.innerHTML = `<span class="flag-icon" aria-hidden="true">!</span>
      <strong>${flagged} need attention:</strong> ${parts.join(", ")}.`;
  }

  function renderBoard(stages, byStage) {
    if (!stages.length) {
      $("board").innerHTML = `<p class="board-empty">All columns are hidden. Click a stage above to show it.</p>`;
      return;
    }
    $("board").innerHTML = stages.map((s) => {
      const list = byStage.get(s.name);
      return `<div class="column">
        <h2 class="column-head">${esc(s.name)} <span>${list.length}</span></h2>
        <ul class="cards-list">${list.map(card).join("") || `<li class="column-empty">Nothing matches</li>`}</ul>
      </div>`;
    }).join("");
    $("board").querySelectorAll("[data-id]").forEach((el) => {
      el.addEventListener("click", () => openDetail(el.dataset.id));
    });
  }

  function card(p) {
    const blurb = p.offer || p.notes || p.ask || "";
    const tags = [...(p.types || []), ...(p.milestones || [])];
    return `<li><button type="button" class="card${p.flags.length ? " is-flagged" : ""}" data-id="${esc(p.id)}">
      <span class="card-name">${esc(p.name || "Untitled")}</span>
      <span class="card-meta">${esc(p.owners.join(", ") || "No owner")}${p.age !== null ? ` · edited ${ago(p.age)}` : ""}</span>
      ${blurb ? `<span class="card-blurb">${esc(clip(blurb, 140))}</span>` : ""}
      ${tags.length ? `<span class="pills">${tags.map((t) => `<span class="pill">${esc(t)}</span>`).join("")}</span>` : ""}
      ${p.items.length ? `<span class="pills">${p.items.map((t) => `<span class="pill pill--item">${esc(t)}</span>`).join("")}</span>` : ""}
      ${p.flags.map((f) => `<span class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</span>`).join("")}
    </button></li>`;
  }

  function openDetail(id) {
    const p = partners.find((x) => x.id === id);
    if (!p) return;
    const rows = [
      ["Stage", p.stage],
      ["Owner", p.owners.join(", ") || "No owner"],
      ["Flywheel", p.flywheel],
      ["Level", p.level],
      ["Lane", (p.lanes || []).join(", ")],
      ["Showcase", (p.showcases || []).join(", ")],
      ["Contributor type", (p.types || []).join(", ")],
      ["Milestone", (p.milestones || []).join(", ")],
      ["Roadmap items", p.items.length ? "__items__" : ""],
      ["Source", (p.sources || []).join(", ")],
      ["MOU", p.mou],
      ["NDA signed", p.nda ? "Yes" : ""],
      ["Inbound", p.inbound],
      ["Next step", [p.nextStep, p.nextStepDate].filter(Boolean).join(" · ")],
      ["Last edited", p.edited ? `${p.edited.slice(0, 10)} (${ago(p.age)})` : ""],
    ].filter(([, v]) => v);
    const prose = [["Offer", p.offer], ["Ask", p.ask], ["Status notes", p.notes]].filter(([, v]) => v);
    const site = safeUrl(p.website);
    $("detail-body").innerHTML = `
      <div class="detail-head">
        <h2 id="detail-title">${esc(p.name || "Untitled")}</h2>
        <button type="button" class="detail-close" aria-label="Close">×</button>
      </div>
      ${p.flags.map((f) => `<p class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</p>`).join("")}
      <dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === "__items__" ? itemLinks(p.items) : esc(v)}</dd>`).join("")}</dl>
      ${prose.map(([k, v]) => `<h3>${esc(k)}</h3><p class="prose">${esc(v)}</p>`).join("")}
      <p class="detail-links">
        ${safeUrl(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a>` : ""}
        ${site ? `<a href="${esc(site)}" target="_blank" rel="noopener">Website</a>` : ""}
      </p>`;
    $("detail-body").querySelector(".detail-close").addEventListener("click", () => $("detail").close());
    $("detail").showModal();
  }

  function itemLinks(slugs) {
    return slugs.map((s) => roadmapNames.has(s)
      ? `<a href="roadmap.html#item=${encodeURIComponent(s)}">${esc(s)}</a>`
      : `${esc(s)} <span class="muted-inline">(not on the roadmap)</span>`).join(", ");
  }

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
        <li>Run <code>node scripts/pull-partners.mjs</code>, then reload this page.</li>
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
