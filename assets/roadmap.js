// AI Potluck roadmap: draws window.ROADMAP_DATA (roadmap/roadmap.js, committed) as a board.
// Two optional files add private detail on your own machine, both written by scripts and
// both gitignored:
//   window.ROADMAP_LOCAL  data/roadmap.local.js   hidden items, owners, health, status notes
//   window.PARTNER_DATA   data/partners.local.js  partners, joined on their "Roadmap items"
//
// Links are hash state, so a view can be shared: #view=asks, #epic=F7, #status=live,
// #item=rag (opens one item).

(function () {
  const $ = (id) => document.getElementById(id);
  const data = window.ROADMAP_DATA;
  const local = window.ROADMAP_LOCAL || null;
  const partnerData = window.PARTNER_DATA && Array.isArray(window.PARTNER_DATA.partners) ? window.PARTNER_DATA : null;

  if (!data || !Array.isArray(data.items)) {
    $("main").innerHTML = `<section class="empty"><h2>No roadmap data</h2>
      <p>Run <code>node scripts/pull-roadmap.mjs</code> to write <code>roadmap/roadmap.js</code>, then reload.</p></section>`;
    return;
  }

  const STATUS = {
    live: { label: "Live", pill: "live", hint: "Deployed in the stack, with a partner or team improving it." },
    building: { label: "In progress", pill: "in progress", hint: "Open source product or partner identified. Integration and deployment underway." },
    missing: { label: "Later", pill: "later", hint: "No product or owner identified yet." },
  };
  const PARTNER_STAGES = ["Inbound", "Radar", "Developing", "Confirmed", "Live", "Deferred"];
  const COMMITTED = new Set(["Developing", "Confirmed", "Live"]);
  const stages = data.stages || [];
  const stageIndex = Object.fromEntries(stages.map((s, i) => [s.key, i]));
  const epics = data.epics || {};
  const guide = Object.fromEntries((data.field_guide || []).map((g) => [g.field, g.description]));

  // ---------- items, with private detail when this machine has it ----------

  const items = [
    ...data.items.map((i) => ({ ...i, hidden: false })),
    ...((local && local.hidden) || []).map((i) => ({ ...i, hidden: true })),
  ].map((i) => ({
    ...i,
    internal: local && local.internal ? local.internal[i.name] || null : null,
    partners: [],
  }));
  const byName = new Map(items.map((i) => [i.name, i]));

  const unknownSlugs = new Map(); // slug -> partner names
  if (partnerData) {
    for (const p of partnerData.partners) {
      for (const slug of p.roadmapItems || []) {
        const item = byName.get(slug);
        if (item) item.partners.push(p);
        else unknownSlugs.set(slug, [...(unknownSlugs.get(slug) || []), p.name]);
      }
    }
    for (const i of items) {
      i.partners.sort((a, b) => PARTNER_STAGES.indexOf(b.status) - PARTNER_STAGES.indexOf(a.status));
    }
  }
  for (const i of items) {
    i.flags = [];
    const inPipeline = i.partners.some((p) => COMMITTED.has(p.status));
    if (partnerData && i.looking_for_partner && !inPipeline) i.flags.push("No partner past Radar");
    i.text = [i.name, i.description, i.os_product, ...(i.maintainers || []), ...(i.compare || []),
      ...(i.os_options || []), ...i.partners.map((p) => p.name)].join(" ").toLowerCase();
  }

  // ---------- views ----------

  const VIEWS = [
    {
      key: "status", label: "By status",
      hint: "Everything on the roadmap, by how far along it is.",
      filter: () => true,
      columns: [
        { key: "live", label: "Live", test: (i) => i.status === "live" },
        { key: "building", label: "In progress", test: (i) => i.status === "building" },
        { key: "missing", label: "Later", test: (i) => i.status !== "live" && i.status !== "building" },
      ],
    },
    {
      key: "asks", label: "Open asks",
      hint: "Where a partner could make the difference: items marked as looking for a partner, and items nobody has started.",
      filter: (i) => i.looking_for_partner || i.status === "missing",
      columns: [
        { key: "looking", label: "Looking for a partner", test: (i) => i.looking_for_partner },
        { key: "missing", label: "Not started", test: (i) => !i.looking_for_partner && i.status === "missing" },
      ],
    },
    {
      key: "claude", label: "Claude parity",
      hint: "Everything Claude does that the open stack needs too, by how far along the open version is.",
      filter: (i) => i.claude && i.claude.does_this === true,
      columns: [
        { key: "live", label: "Live", test: (i) => i.status === "live" },
        { key: "building", label: "In progress", test: (i) => i.status === "building" },
        { key: "missing", label: "Later", test: (i) => i.status !== "live" && i.status !== "building" },
      ],
    },
  ];

  const state = { view: "status", q: "", epic: "", status: "", item: "", showHidden: !!local, capacityOpen: false };
  readHash();

  // ---------- one-time setup ----------

  $("views").innerHTML = VIEWS.map((v) =>
    `<button type="button" class="tab" role="tab" data-view="${v.key}">${esc(v.label)}</button>`).join("");
  $("views").querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    state.view = b.dataset.view; state.status = ""; render();
  }));

  const epicIds = [...new Set(items.map((i) => i.epic).filter(Boolean))].sort(epicSort);
  $("epic").innerHTML = [["", "All epics"], ...epicIds.map((e) => [e, epics[e] ? `${e} · ${clip(epics[e], 48)}` : e])]
    .map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("");
  $("epic").addEventListener("change", (e) => { state.epic = e.target.value; render(); });
  $("q").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });
  if (local) {
    $("hidden-toggle").hidden = false;
    $("show-hidden").addEventListener("change", (e) => { state.showHidden = e.target.checked; render(); });
    const note = $("local-note");
    note.hidden = false;
    note.textContent = `Showing private detail from this machine: owners, health and status notes` +
      `${partnerData ? ", and partners from the tracker" : ""}. None of it is in the public files.`;
  }
  $("detail").addEventListener("click", (e) => { if (e.target === $("detail")) $("detail").close(); });
  $("detail").addEventListener("close", () => { if (state.item) { state.item = ""; writeHash(); } });
  window.addEventListener("hashchange", () => { readHash(); render(); });

  $("footer-source").innerHTML =
    `Pulled ${esc(formatWhen(data.pulledAt))} from the <a href="${esc(safeUrl(data.source && data.source.sheet))}">AI Potluck Roadmap sheet</a>. ` +
    `Refresh with <code>node scripts/pull-roadmap.mjs</code>. ` +
    `<a href="https://github.com/currentai-org/flywheels">Source on GitHub</a>.`;

  render();

  // ---------- render ----------

  function pool() {
    return items.filter((i) => state.showHidden || !i.hidden);
  }

  function render() {
    const view = VIEWS.find((v) => v.key === state.view) || VIEWS[0];
    state.view = view.key;
    $("q").value = state.q;
    $("epic").value = state.epic;
    if (local) $("show-hidden").checked = state.showHidden;
    $("views").querySelectorAll("[data-view]").forEach((b) => {
      const on = b.dataset.view === view.key;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on);
    });
    $("view-hint").textContent = view.hint;

    const base = pool();
    renderHeadline(base);
    renderCapacity(base);

    const shown = base.filter((i) => view.filter(i) && matches(i));
    renderAttention(shown);
    const columns = view.columns.filter((c) => !state.status || c.key === state.status);
    $("board").classList.toggle("board--three", columns.length === 3);
    $("board").innerHTML = columns.map((c) => column(c, shown.filter(c.test))).join("");
    $("board").querySelectorAll("[data-item]").forEach((el) =>
      el.addEventListener("click", () => openItem(el.dataset.item)));
    $("board").querySelectorAll("[data-clear-status]").forEach((el) =>
      el.addEventListener("click", () => { state.status = ""; render(); }));

    writeHash();
    if (state.item && !$("detail").open) openItem(state.item);
  }

  function matches(i) {
    if (state.q && !i.text.includes(state.q)) return false;
    if (state.epic && i.epic !== state.epic) return false;
    return true;
  }

  function renderHeadline(list) {
    const live = list.filter((i) => i.status === "live").length;
    const claude = list.filter((i) => i.claude && i.claude.does_this === true);
    const claudeLive = claude.filter((i) => i.status === "live").length;
    const asks = list.filter((i) => i.looking_for_partner).length;
    const committed = (data.team && data.team.orgs) || [];
    const fte = committed.reduce((s, o) => s + (o.fte_engineering || 0), 0);
    const tiles = [
      { n: `${live}<small> of ${list.length}</small>`, label: "items live", sub: "in the open stack today", view: "status", status: "live" },
      { n: `${claudeLive}<small> of ${claude.length}</small>`, label: "Claude features matched", sub: "live in the open stack", view: "claude", status: "live" },
      { n: `${asks}`, label: "open asks", sub: "items looking for a partner", view: "asks", status: "looking" },
      { n: `${fmt(fte)}<small> FTE</small>`, label: "engineering committed", sub: `by ${committed.length} organisations`, view: null },
    ];
    $("headline").innerHTML = tiles.map((t) => {
      const inner = `<span class="stage-count">${t.n}</span>
        <span class="stage-name">${esc(t.label)}</span>
        <span class="stage-hint">${esc(t.sub)}</span>`;
      return t.view
        ? `<button type="button" class="stage-tile is-on headline-tile" data-go-view="${t.view}" data-go-status="${t.status}">${inner}</button>`
        : `<div class="stage-tile is-on headline-tile">${inner}</div>`;
    }).join("");
    $("headline").querySelectorAll("[data-go-view]").forEach((b) => b.addEventListener("click", () => {
      state.view = b.dataset.goView; state.status = b.dataset.goStatus; render();
      $("views").scrollIntoView({ behavior: "smooth", block: "start" });
    }));
  }

  // Estimated person-hours to reach each tier, against what partners have committed.
  // Same model as roadmap-v2: MVP is the sum of hours.mvp; Civic adds each item's civic hours
  // on top of its MVP hours; Claude-level adds each item's claude hours on top of civic.
  function renderCapacity(list) {
    const team = data.team || { orgs: [], hours_per_fte_year: 2000 };
    const committed = team.orgs.reduce((s, o) => s + (o.hours_committed || 0), 0);
    const sorted = [...list].sort((a, b) =>
      (a.ready_by || "9999").localeCompare(b.ready_by || "9999") || a.name.localeCompare(b.name));
    const h = (v) => (typeof v === "number" && v > 0 ? v : 0);
    const tiers = [
      { key: "mvp", label: "MVP", color: "var(--tier-mvp)", segs: sorted.map((i) => [i, h(i.hours.mvp)]) },
      { key: "civic", label: "Civic", color: "var(--tier-civic)", segs: sorted.map((i) => [i, h(i.hours.civic) - h(i.hours.mvp)]) },
      { key: "claude", label: "Claude-level", color: "var(--tier-claude)", segs: sorted.map((i) => [i, h(i.hours.claude) - h(i.hours.civic)]) },
    ];
    let carried = 0;
    for (const t of tiers) {
      t.segs = t.segs.filter(([, v]) => v > 0);
      t.own = t.segs.reduce((s, [, v]) => s + v, 0);
      t.base = carried;
      t.total = carried + t.own;
      carried = t.total;
    }
    const shown = state.capacityOpen ? tiers : tiers.slice(0, 1);
    const fte = (hours) => fmt(hours / team.hours_per_fte_year);
    const orgNames = [...team.orgs].sort((a, b) => b.hours_committed - a.hours_committed).map((o) => o.name).join(", ");

    $("capacity").innerHTML = `
      <div class="capacity-head">
        <h2>Estimated person-hours</h2>
        <button type="button" class="link-button" id="capacity-toggle" aria-expanded="${state.capacityOpen}">
          ${state.capacityOpen ? "Hide Civic and Claude-level" : "Show Civic and Claude-level"}</button>
      </div>
      ${shown.map((t) => {
        const scale = t.total || 1;
        let cursor = t.base;
        const marks = t.key === "mvp" ? stageMarks(t) : [];
        const marker = Math.min(committed / scale, 1) * 100;
        return `<div class="capacity-row">
          <div class="capacity-label"><strong>${esc(t.label)}</strong>
            <span>${fmt(t.total)} hours · ${fte(t.total)} FTE-years</span></div>
          <div class="capacity-bar" role="img" aria-label="${esc(t.label)}: ${fmt(t.total)} hours estimated, ${fmt(committed)} committed">
            ${t.base ? `<span class="seg seg--base" style="left:0;width:${(t.base / scale) * 100}%"
              title="${esc(tiers[tiers.indexOf(t) - 1].label)}: ${fmt(t.base)} hours"></span>` : ""}
            ${t.segs.map(([item, v]) => {
              const left = (cursor / scale) * 100;
              cursor += v;
              return `<button type="button" class="seg" data-item="${esc(item.name)}" style="left:${left}%;width:${(v / scale) * 100}%;background:${t.color}"
                title="${esc(item.name)}: ${fmt(v)} hours${item.stage ? ` · ${esc(item.stage)}` : ""}"></button>`;
            }).join("")}
            <span class="committed" style="left:${marker}%" title="Committed: ${fmt(committed)} hours a year from ${esc(orgNames)}"></span>
            ${marks.map((m) => `<span class="mark" style="left:${m.left}%"><span>${esc(m.label)}</span></span>`).join("")}
          </div>
        </div>`;
      }).join("")}
      <p class="capacity-note"><span class="committed-key"></span> Committed: ${fmt(committed)} hours a year
        (${fte(committed)} FTE) from ${team.orgs.length} organisations. Hover a segment for the item; click it to open it.</p>`;

    $("capacity-toggle").addEventListener("click", () => { state.capacityOpen = !state.capacityOpen; render(); });
    $("capacity").querySelectorAll("[data-item]").forEach((el) =>
      el.addEventListener("click", () => openItem(el.dataset.item)));

    function stageMarks(t) {
      const out = [];
      let cursor = 0;
      const seen = new Set();
      for (const [item, v] of t.segs) {
        const s = item.stage;
        if (s && !seen.has(s) && ["beta", "expanded beta", "pre-release", "release"].includes(s)) {
          seen.add(s);
          out.push({ label: cap(s), left: (cursor / (t.total || 1)) * 100 });
        }
        cursor += v;
      }
      return out;
    }
  }

  function renderAttention(shown) {
    const note = $("attention-note");
    const parts = [];
    if (!partnerData) {
      note.hidden = true;
      return;
    }
    const unpartnered = shown.filter((i) => i.flags.length).length;
    if (unpartnered) parts.push(`${unpartnered} looking for a partner with nobody past Radar in the tracker`);
    if (unknownSlugs.size) {
      parts.push(`${unknownSlugs.size === 1 ? "1 roadmap name in the tracker matches" : `${unknownSlugs.size} roadmap names in the tracker match`} no item here: ` +
        [...unknownSlugs.entries()].map(([s, who]) => `"${s}" (${who.join(", ")})`).join(", "));
    }
    note.hidden = !parts.length;
    note.innerHTML = `<span class="flag-icon" aria-hidden="true">!</span><span>${esc(parts.join(". "))}.</span>`;
  }

  function column(col, list) {
    const groups = new Map();
    for (const i of list) {
      const key = i.stage && stageIndex[i.stage] !== undefined ? i.stage : "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    }
    const ordered = [...groups.entries()].sort(([a], [b]) =>
      (a === "" ? 99 : stageIndex[a]) - (b === "" ? 99 : stageIndex[b]));
    const body = ordered.map(([key, group]) => {
      group.sort((a, b) => (a.ready_by || "9999").localeCompare(b.ready_by || "9999") || (a.id ?? 0) - (b.id ?? 0));
      const s = stages[stageIndex[key]];
      const head = s ? `${cap(s.key)} · ${shortDate(s.date)}${s.event ? ` · ${s.event}` : ""}` : "No stage yet";
      return `<li class="stage-group"><h3>${esc(head)}</h3>
        <ul class="cards-list">${group.map(card).join("")}</ul></li>`;
    }).join("");
    return `<div class="column column--${esc(col.key)}">
      <h2 class="column-head"><span class="dot" aria-hidden="true"></span>${esc(col.label)}
        ${state.status ? `<button type="button" class="link-button" data-clear-status>Show all columns</button>` : ""}
        <span>${list.length}</span></h2>
      <ul class="groups">${body || `<li class="column-empty">Nothing matches</li>`}</ul>
    </div>`;
  }

  function card(i) {
    const tags = [];
    if (i.looking_for_partner) tags.push(`<span class="pill pill--ask">Looking for partner</span>`);
    if (i.hidden) tags.push(`<span class="pill pill--private">Not public</span>`);
    if (i.internal && i.internal.health) tags.push(`<span class="pill pill--health pill--${esc(i.internal.health)}">${esc(i.internal.health)}</span>`);
    const partners = i.partners.length
      ? `<span class="card-partners">${i.partners.slice(0, 3).map((p) =>
          `<span class="partner-chip partner-chip--${esc((p.status || "").toLowerCase())}">${esc(p.name)}</span>`).join("")}
          ${i.partners.length > 3 ? `<span class="partner-more">+${i.partners.length - 3}</span>` : ""}</span>`
      : "";
    const foot = [
      i.maintainers.length ? `<span><b>Maintainers:</b> ${esc(i.maintainers.join(", "))}</span>` : "",
      i.os_product ? `<span class="trunc"><b>Building on:</b> ${esc(i.os_product)}</span>` : "",
    ].filter(Boolean).join("");
    return `<li><button type="button" class="card rm-card${i.looking_for_partner ? " is-ask" : ""}${i.flags.length ? " is-flagged" : ""}" data-item="${esc(i.name)}">
      <span class="card-name">${i.emoji ? `<span aria-hidden="true">${esc(i.emoji)}</span> ` : ""}${esc(i.name)}</span>
      ${i.description ? `<span class="card-blurb clamp">${esc(i.description)}</span>` : ""}
      ${tags.length ? `<span class="pills">${tags.join("")}</span>` : ""}
      ${partners}
      ${i.flags.map((f) => `<span class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</span>`).join("")}
      ${foot ? `<span class="card-foot">${foot}</span>` : ""}
      ${hoursStrip(i.hours)}
    </button></li>`;
  }

  function hoursStrip(hours) {
    const tiers = [["mvp", "var(--tier-mvp)"], ["civic", "var(--tier-civic)"], ["claude", "var(--tier-claude)"]]
      .filter(([k]) => hours && hours[k] > 0);
    if (!tiers.length) return "";
    const max = Math.max(...tiers.map(([k]) => hours[k]));
    return `<span class="hours-strip" aria-hidden="true">${tiers.slice().reverse().map(([k, c]) =>
      `<span style="width:${Math.max((hours[k] / max) * 100, 3)}%;background:${c}"></span>`).join("")}</span>`;
  }

  // ---------- detail ----------

  function openItem(name) {
    const i = byName.get(name);
    if (!i) return;
    state.item = name;
    writeHash();
    const st = STATUS[i.status] || { pill: i.status || "unknown", hint: "" };
    const s = stages[stageIndex[i.stage]];
    const facts = [
      ["Stage", s ? `${cap(s.key)}, ${shortDate(i.ready_by || s.date)}${s.event ? ` (${s.event})` : ""}` : i.ready_by || ""],
      ["Epic", i.epic ? `${i.epic}${epics[i.epic] ? ` · ${epics[i.epic]}` : ""}` : ""],
      ["Claude does this", i.claude && i.claude.does_this !== null
        ? `${i.claude.does_this ? "Yes" : "No"}${i.claude.confidence ? ` (${i.claude.confidence} sure)` : ""}` : ""],
      ["Location", i.location],
    ].filter(([, v]) => v);
    const internal = i.internal ? [
      ["Owner", i.internal.owner], ["Health", i.internal.health],
    ].filter(([, v]) => v) : [];
    const deps = i.dependencies.map((d) => byName.has(d)
      ? `<button type="button" class="pill pill--link" data-item="${esc(d)}">${esc(d)}</button>`
      : `<span class="pill">${esc(d)}</span>`).join("");
    const dependents = items.filter((x) => x.dependencies.includes(i.name) && (state.showHidden || !x.hidden));
    const maint = i.maintainers.map((m, k) => {
      const u = safeUrl(i.maintainers_url[k]);
      return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(m)}</a>` : esc(m);
    }).join(", ");
    const product = i.os_product ? `${safeUrl(i.os_product_url)
      ? `<a href="${esc(i.os_product_url)}" target="_blank" rel="noopener">${esc(i.os_product)}</a>` : esc(i.os_product)}` : "";
    const pipelineLink = (p) => `pipeline.html#partner=${encodeURIComponent(p.id)}`;
    // Where each partner sits in the flywheels, from the pipeline's enrichment (when loaded).
    const PM = window.PartnerModel;
    const placedAs = (p) => {
      const mp = PM && PM.available && PM.byId[p.id];
      if (!mp) return "";
      const steps = PM.placements(mp).map((x) => PM.stepById[x.step].label);
      return steps.length ? `<span class="partner-steps">${esc(steps.join(", "))}</span>` : "";
    };

    $("detail-body").innerHTML = `
      <div class="detail-head">
        <h2 id="detail-title">${i.emoji ? `<span aria-hidden="true">${esc(i.emoji)}</span> ` : ""}${esc(i.name)}</h2>
        <button type="button" class="detail-close" aria-label="Close">×</button>
      </div>
      <p class="pills">
        <span class="pill pill--status pill--${esc(i.status || "")}" title="${esc(st.hint)}">${esc(st.pill)}</span>
        ${i.looking_for_partner ? `<span class="pill pill--ask">Looking for partner</span>` : ""}
        ${i.hidden ? `<span class="pill pill--private">Not on the public roadmap</span>` : ""}
      </p>
      ${i.flags.map((f) => `<p class="flag"><span class="flag-icon" aria-hidden="true">!</span>${esc(f)}</p>`).join("")}
      ${i.description ? `<p class="prose">${esc(i.description)}</p>` : ""}
      <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}
        ${maint ? `<dt>Maintainers</dt><dd>${maint}</dd>` : ""}
        ${product ? `<dt>Building on</dt><dd>${product}</dd>` : ""}
      </dl>
      ${i.os_product_description ? `<p class="prose muted">${esc(i.os_product_description)}</p>` : ""}
      ${i.os_product_links.length ? `<p class="detail-links">${i.os_product_links.filter((l) => safeUrl(l.url)).map((l) =>
        `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join("")}</p>` : ""}
      ${i.os_options.length ? `<h3>Open source options</h3><p class="pills">${i.os_options.map((o) => `<span class="pill">${esc(o)}</span>`).join("")}</p>` : ""}
      ${i.compare.length ? `<h3>Compare with</h3><p class="pills">${i.compare.map((o) => `<span class="pill">${esc(o)}</span>`).join("")}</p>` : ""}
      ${deps ? `<h3>Depends on</h3><p class="pills">${deps}</p>` : ""}
      ${dependents.length ? `<h3>Needed by</h3><p class="pills">${dependents.map((d) =>
        `<button type="button" class="pill pill--link" data-item="${esc(d.name)}">${esc(d.name)}</button>`).join("")}</p>` : ""}
      ${hoursDetail(i.hours)}
      ${partnerData ? `<h3>Partners in the tracker</h3>${i.partners.length
        ? `<ul class="partner-list">${i.partners.map((p) => `<li><a href="${pipelineLink(p)}">${esc(p.name)}</a>
            <span class="partner-chip partner-chip--${esc((p.status || "").toLowerCase())}">${esc(p.status || "No status")}</span>${placedAs(p)}</li>`).join("")}</ul>`
        : `<p class="prose muted">None yet. Add this item's name to a partner's <em>Roadmap items</em> in the tracker.</p>`}` : ""}
      ${i.internal ? `<div class="internal">
        <h3>Internal</h3>
        ${internal.length ? `<dl class="facts">${internal.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
        ${i.internal.status_note ? `<h4>Status</h4><p class="prose">${esc(i.internal.status_note)}</p>` : ""}
        ${i.internal.notes ? `<h4>Notes</h4><p class="prose">${esc(i.internal.notes)}</p>` : ""}
        ${i.internal.additional_notes ? `<h4>More notes</h4><p class="prose">${esc(i.internal.additional_notes)}</p>` : ""}
      </div>` : ""}`;
    $("detail-body").querySelector(".detail-close").addEventListener("click", () => $("detail").close());
    $("detail-body").querySelectorAll("[data-item]").forEach((el) =>
      el.addEventListener("click", () => openItem(el.dataset.item)));
    if (!$("detail").open) $("detail").showModal();
    $("detail").scrollTop = 0;
  }

  function hoursDetail(hours) {
    const rows = [["mvp", "MVP", "var(--tier-mvp)"], ["civic", "Civic", "var(--tier-civic)"], ["claude", "Claude-level", "var(--tier-claude)"]]
      .filter(([k]) => hours && hours[k] > 0);
    if (!rows.length) return "";
    const max = Math.max(...rows.map(([k]) => hours[k]));
    return `<h3>Estimated person-hours</h3><div class="hours-detail">${rows.map(([k, label, c]) =>
      `<div class="hours-row" title="${esc(guide[`hours_to_${k}`] || "")}"><span>${esc(label)}</span>
        <span class="hours-bar"><span style="width:${Math.max((hours[k] / max) * 100, 2)}%;background:${c}"></span></span>
        <span class="num">${fmt(hours[k])}</span></div>`).join("")}</div>`;
  }

  // ---------- hash state ----------

  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    state.view = p.get("view") || "status";
    state.epic = p.get("epic") || "";
    state.q = (p.get("q") || "").toLowerCase();
    state.status = p.get("status") || "";
    state.item = p.get("item") || "";
    if (p.has("public")) state.showHidden = false;
  }

  function writeHash() {
    const p = new URLSearchParams();
    if (state.view !== "status") p.set("view", state.view);
    if (state.status) p.set("status", state.status);
    if (state.epic) p.set("epic", state.epic);
    if (state.q) p.set("q", state.q);
    if (state.item) p.set("item", state.item);
    const hash = p.toString();
    if (hash !== location.hash.slice(1)) history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
  }

  // ---------- helpers ----------

  function epicSort(a, b) {
    const [, la, na] = a.match(/^([A-Z]+)(\d*)/) || [, a, ""];
    const [, lb, nb] = b.match(/^([A-Z]+)(\d*)/) || [, b, ""];
    return la.localeCompare(lb) || (Number(na) || 0) - (Number(nb) || 0);
  }
  function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
  function clip(s, n) { return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; }
  function fmt(n) { return Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 }); }
  function shortDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
    return new Date(iso + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  function formatWhen(iso) {
    if (!iso) return "at an unknown time";
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : ""; }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
})();
