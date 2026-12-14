// Today: the partner pipeline as a queue. The sync does the routine work; this page
// lists what is left for a person, with the action beside each row.
//   Place    partners past Inbound with no flywheel step, with suggested steps
//   Advance  placements still proposed on partners that have moved past Radar
//   Qualify  inbound waiting longer than the triage window
//   Chase    no owner, gone quiet, or far along with no roadmap item
//   Moved    stage changes in the last seven days
(function () {
  "use strict";

  const M = window.PartnerModel;
  const H = window.PARTNER_HISTORY;
  const S = window.SYNC_STATUS;
  const $ = (id) => document.getElementById(id);
  const DAY = 86400000;
  const now = Date.now();
  const PAST_INBOUND = new Set(["Radar", "Developing", "Confirmed", "Live"]);
  const STALE_DAYS = { Radar: 14, Developing: 14, Confirmed: 14, Live: 30 };
  const TRIAGE_DAYS = 7; // five working days
  const CAP = 10;
  const open = new Set(); // queues showing every row
  const state = { owner: "", reason: "" };

  /* ---------- sync strip ---------- */

  let served = null; // is scripts/serve.mjs behind this page?
  const serverCheck = location.protocol === "file:"
    ? Promise.resolve(false)
    : fetch("api/health").then((r) => r.ok && r.text()).then((t) => t === "ok").catch(() => false);

  function renderSync(busy) {
    const problems = (S?.steps || []).filter((s) => !s.ok);
    // Lead with how old the partner data is: a sync that skipped the tracker is not fresh.
    const pulled = M?.pulledAt || null;
    // Without a token the tracker comes in by hand through the Notion connector, so a sync that leaves it be is normal.
    const pullFailed = (S?.steps || []).some((s) => s.name === "Partners" && !s.ok);
    const verb = M?.via === "api" ? "pulled" : "imported";
    const stale = pulled && now - Date.parse(pulled) > 2 * DAY;
    const when = !pulled ? "No partner data yet"
      : `Partners ${verb} ${ago(pulled)}` + (S?.at && pullFailed ? `. Last sync ${ago(S.at)} could not reach the tracker` : "")
        + (stale && M?.via !== "api" ? ". Ask Claude to read the tracker through the Notion connector, then run scripts/import-partners.mjs" : "");
    $("sync").innerHTML = `<div class="sync-row">
        <span class="sync-when${problems.length || stale ? " has-problem" : ""}">${busy ? "Syncing…" : esc(when)}</span>
        ${served ? `<button type="button" class="btn" id="sync-now"${busy ? " disabled" : ""}>Sync now</button>`
          : served === false ? `<span class="muted">Run <code>node scripts/serve.mjs</code> to sync from here.</span>` : ""}
      </div>
      ${problems.map((s) => `<p class="sync-problem"><b>${esc(s.name)}:</b> ${esc(s.message)}</p>`).join("")}`;
    $("sync-now")?.addEventListener("click", async () => {
      renderSync(true);
      try { await fetch("api/sync", { method: "POST" }); } catch { /* shown after reload */ }
      location.reload();
    });
  }
  renderSync(false);
  serverCheck.then((ok) => { served = ok; renderSync(false); if (!M?.available) renderSetup(); });

  /* ---------- setup, when there is no data ---------- */

  function renderSetup() {
    const steps = [
      [served === true, "Start the server", "<code>node scripts/serve.mjs</code>, then open <code>localhost:8000/today.html</code>. It syncs on start and every six hours."],
      [Boolean(M?.available), "Import your partners", "Ask Claude to read the tracker through the Notion connector and save the response under <code>data/import/</code>, then run <code>node scripts/import-partners.mjs data/import</code>. No token needed. The README has the query."],
    ];
    $("setup").hidden = false;
    $("setup").innerHTML = `<h2>Set up, once</h2>
      <p>Partner data never leaves this machine. Two steps and the queues below fill themselves.</p>
      <ol class="checklist">${steps.map(([done, title, how]) =>
        `<li class="${done ? "is-done" : ""}"><b>${title}</b>${done ? " · done" : `<br><span>${how}</span>`}</li>`).join("")}</ol>`;
  }

  if (!M || !M.available) { renderSetup(); return; }

  /* ---------- the queues ---------- */

  const days = (iso) => (iso ? Math.floor((now - Date.parse(iso)) / DAY) : null);
  const haveItems = M.partners.some((p) => Array.isArray(p.roadmapItems));

  function queues() {
    const place = [], advance = [], qualify = [], chase = [];
    for (const p of M.partners) {
      const owners = p.owners || [];
      if (state.owner && !owners.includes(state.owner)) continue;
      if (PAST_INBOUND.has(p.status)) {
        if (!M.placements(p).length) place.push({ p, suggestions: M.suggest(p) });
        // The rule between the two ladders: Radar is proposed; past Radar, a step is active.
        if (p.status !== "Radar") for (const x of M.placements(p)) if (x.status === "proposed") advance.push({ p, x });
        const why = [];
        if (!owners.length) why.push("No owner");
        const quiet = days(p.edited);
        if (owners.length && quiet !== null && quiet >= STALE_DAYS[p.status]) why.push(`Quiet for ${quiet} days`);
        if (haveItems && (p.status === "Confirmed" || p.status === "Live") && !M.itemsOf(p).length) why.push("No roadmap item");
        if (why.length) chase.push({ p, why, quiet: quiet || 0 });
      } else if (p.status === "Inbound") {
        const waiting = days(p.inbound || p.created);
        if (waiting !== null && waiting > TRIAGE_DAYS) qualify.push({ p, waiting });
      }
    }
    const rank = (s) => ["Live", "Confirmed", "Developing", "Radar"].indexOf(s);
    const strength = (x) => (x.suggestions.some((s) => !s.weak) ? 2 : x.suggestions.length ? 1 : 0);
    place.sort((a, b) => strength(b) - strength(a) || rank(a.p.status) - rank(b.p.status) || a.p.name.localeCompare(b.p.name));
    qualify.sort((a, b) => a.waiting - b.waiting); // newest first: the ones still warm
    chase.sort((a, b) => rank(a.p.status) - rank(b.p.status) || b.quiet - a.quiet);
    const moved = (H?.events || []).filter((e) => e.kind === "stage" && Date.parse(e.at) >= now - 7 * DAY).reverse();
    return { place, advance, qualify, chase, moved };
  }

  const ownerNames = [...new Set(M.partners.flatMap((p) => p.owners || []))].sort();
  if (ownerNames.length) {
    $("owner-field").hidden = false;
    $("owner").innerHTML = `<option value="">Everyone</option>` + ownerNames.map((o) => `<option>${esc(o)}</option>`).join("");
    $("owner").addEventListener("change", (e) => { state.owner = e.target.value; rerender(); });
  }

  function render() {
    const q = queues();
    const unpushed = M.partners.filter((p) => p.sync === "local").length;
    $("lede").textContent = `${M.partners.length} partners in the tracker. ${state.owner ? `For ${state.owner}: ` : ""}${q.place.length + q.advance.length + q.chase.length} things need a person${state.owner ? "" : `. ${q.qualify.length} inbound ${q.qualify.length === 1 ? "is" : "are"} waiting to be qualified`}.`;
    const tiles = [
      ["place", "Place", q.place.length, "past Inbound, no flywheel step"],
      ["advance", "Advance", q.advance.length, "still proposed, though past Radar"],
      ["qualify", "Qualify", q.qualify.length, `inbound waiting over ${TRIAGE_DAYS} days`],
      ["chase", "Chase", q.chase.length, "no owner, quiet, or no roadmap item"],
      ["moved", "Moved", q.moved.length, H?.snapshots > 1 || H?.backfillFrom ? "stage changes in 7 days" : "needs two imports of the tracker"],
    ];
    $("tiles").hidden = false;
    $("tiles").innerHTML = tiles.map(([id, label, n, sub]) => `<a class="tile" href="#${id}">
      <span class="tile-label">${label}</span><span class="tile-value">${n}</span><span class="tile-sub">${sub}</span></a>`).join("");

    section("place", "Place", "Suggested from contributor type, offers and roadmap items. Accept what's right; decline what isn't, and it won't be suggested again.",
      q.place, ({ p, suggestions }) => `${who(p)}
        <div class="row-actions">${suggestions.length ? suggestions.map((s) => `<span class="suggest${s.weak ? " suggest--weak" : ""}" title="${esc(s.reason)}">
            <span class="suggest-step">${s.weak ? "A guess: " : ""}${esc(M.stepById[s.step].label)}</span>
            <button type="button" class="btn btn--yes" data-accept="${esc(p.id)}|${s.step}" aria-label="Accept ${esc(M.stepById[s.step].label)} for ${esc(p.name)}">Accept</button>
            <button type="button" class="btn btn--no" data-decline="${esc(p.id)}|${s.step}" aria-label="Decline ${esc(M.stepById[s.step].label)} for ${esc(p.name)}">✕</button>
          </span>`).join("") : `<a href="pipeline.html#view=flywheels&partner=${encodeURIComponent(p.id)}">No suggestion. Place by hand</a>`}</div>`,
      q.place.filter((x) => x.suggestions[0] && !x.suggestions[0].weak).length > 1 ? `<button type="button" class="btn" id="accept-all">Accept the first suggestion for all ${q.place.filter((x) => x.suggestions[0] && !x.suggestions[0].weak).length}</button>` : "",
      "Everyone past Inbound has a flywheel step.");

    section("advance", "Advance", "The partner has moved past Radar, but this step is still only proposed. Make it active, or drop it.",
      q.advance, ({ p, x }) => `${who(p)}
        <div class="row-actions"><span class="suggest" title="${esc(x.note || "")}">
          <span class="suggest-step">${esc(M.stepById[x.step].label)}</span>
          <button type="button" class="btn btn--yes" data-status="${esc(p.id)}|${x.step}|active">Make active</button>
          <button type="button" class="btn btn--no" data-status="${esc(p.id)}|${x.step}|declined" aria-label="Drop ${esc(M.stepById[x.step].label)} for ${esc(p.name)}">✕</button>
        </span></div>`,
      "", "Every step matches its partner's stage.");

    section("qualify", "Qualify", "New inbound past the triage window, newest first. Move each to Radar or Deferred in Notion.",
      q.qualify, ({ p, waiting }) => `${who(p, `${waiting} days waiting`)}
        <div class="row-actions">${p.offer ? `<span class="muted clip">${esc(clip(p.offer, 110))}</span>` : ""}${notion(p)}</div>`,
      "", "No inbound is waiting past the triage window.", 5);

    const reasons = [["", "All"], ["No owner", "No owner"], ["Quiet", "Gone quiet"], ["No roadmap item", "No roadmap item"]]
      .map(([key, label]) => [key, label, key ? q.chase.filter((x) => x.why.some((w) => w.startsWith(key))).length : q.chase.length])
      .filter(([key, , n]) => !key || n);
    section("chase", "Chase", "Partners that will stall without a nudge.",
      q.chase.filter((x) => !state.reason || x.why.some((w) => w.startsWith(state.reason))), ({ p, why }) => `${who(p, (p.owners || []).join(", "))}
        <div class="row-actions">${why.map((w) => `<span class="pill pill--coral">${esc(w)}</span>`).join("")}${notion(p)}</div>`,
      `<span class="chips">${reasons.map(([key, label, n]) =>
        `<button type="button" class="chip${state.reason === key ? " is-on" : ""}" data-reason="${key}">${label} ${n}</button>`).join("")}</span>`,
      "Nobody needs chasing.");

    section("moved", "Moved this week", "", q.moved, (e) => `<div class="who"><b>${esc(e.name || "Untitled")}</b>
        <span class="muted">${esc(new Date(e.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</span></div>
        <div class="row-actions"><span>${e.from ? `${esc(e.from)} → ` : "Added at "}${esc(e.to || "removed")}</span></div>`,
      `<a href="movement.html">See the trend</a>`,
      !(H?.snapshots > 1) ? "Each import of the tracker saves a snapshot, and moves show from the second one. Import again after a week of changes."
        : "No stage changes in the last seven days.");

    if (unpushed) {
      $("moved").insertAdjacentHTML("afterend", `<p class="sync-note" id="push-note"><span><b>${unpushed} partner${unpushed === 1 ? " has" : "s have"} flywheel edits not yet in Notion.</b>
        Review with <code>node scripts/push-enrichment.mjs</code>, then add <code>--write</code>. This one stays manual: the tracker is shared.</span></p>`);
    }

    document.querySelectorAll("[data-accept]").forEach((b) => b.addEventListener("click", () => decide(b.dataset.accept, true)));
    document.querySelectorAll("[data-decline]").forEach((b) => b.addEventListener("click", () => decide(b.dataset.decline, false)));
    document.querySelectorAll("[data-status]").forEach((b) => b.addEventListener("click", async () => {
      const [id, step, status] = b.dataset.status.split("|");
      const p = M.byId[id];
      await M.save(id, { ...p.enrichment, placements: p.enrichment.placements.map((x) => (x.step === step ? { ...x, status } : x)) });
      rerender();
    }));
    document.querySelectorAll("[data-reason]").forEach((b) => b.addEventListener("click", () => { state.reason = b.dataset.reason; rerender(); }));
    document.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => { open.add(b.dataset.more); rerender(); }));
    $("accept-all")?.addEventListener("click", async () => {
      for (const { p, suggestions } of q.place) if (suggestions[0] && !suggestions[0].weak) await place(p, suggestions[0], true);
      rerender();
    });
  }

  function rerender() { $("push-note")?.remove(); render(); }

  function section(id, title, sub, list, row, extra, emptyText, cap = CAP) {
    const el = $(id);
    const shown = open.has(id) ? list : list.slice(0, cap);
    el.hidden = false;
    el.innerHTML = `<header class="queue-head"><h2>${title} <span class="count">${list.length}</span></h2>${extra || ""}</header>
      ${sub ? `<p class="queue-sub">${sub}</p>` : ""}
      ${list.length ? `<ul class="rows">${shown.map((x) => `<li class="row">${row(x)}</li>`).join("")}</ul>` : `<p class="queue-empty">${emptyText}</p>`}
      ${list.length > shown.length ? `<button type="button" class="linklike" data-more="${id}">Show all ${list.length}</button>` : ""}`;
  }

  const face = (p) => (window.Portrait ? `<a class="who-face" href="atlas.html#p=${encodeURIComponent(p.id)}" tabindex="-1" aria-hidden="true">${window.Portrait.svg(p, { size: 36, label: false })}</a>` : "");
  const who = (p, extra) => `<div class="who">${face(p)}<div class="who-text"><a href="pipeline.html#partner=${encodeURIComponent(p.id)}"><b>${esc(p.name || "Untitled")}</b></a>
    <span class="muted">${esc([p.status, extra].filter(Boolean).join(" · "))}</span></div></div>`;
  const notion = (p) => (/^https:\/\//.test(p.url || "") ? `<a class="out" href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion</a>` : "");

  // Accepting adds the step; a Radar partner's step starts as proposed. Declining
  // records it too, so the same suggestion doesn't come back.
  function place(p, s, accept) {
    const rec = { ...p.enrichment, placements: [...p.enrichment.placements, {
      step: s.step,
      status: accept ? (p.status === "Radar" ? "proposed" : "active") : "declined",
      note: accept ? `Suggested: ${s.reason}` : `Declined suggestion: ${s.reason}`,
    }] };
    return M.save(p.id, rec);
  }
  async function decide(key, accept) {
    const [id, step] = key.split("|");
    const p = M.byId[id];
    const s = M.suggest(p).find((x) => x.step === step);
    if (p && s) await place(p, s, accept);
    rerender();
  }

  function ago(iso) {
    const mins = Math.round((now - Date.parse(iso)) / 60000);
    if (mins < 2) return "just now";
    if (mins < 90) return `${mins} minutes ago`;
    if (mins < 36 * 60) return `${Math.round(mins / 60)} hours ago`;
    return `${Math.round(mins / 1440)} days ago`;
  }
  function clip(s, n) { return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  render();
})();
