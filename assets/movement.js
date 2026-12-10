// Are the wheels turning? Reads data/history.local.js (scripts/build-history.mjs)
// and shows, week by week, how partners move through the pipeline stages and how
// roadmap items move from missing to building to live.
//
// A partner's stage at a given time: the "to" of its last move before then; before
// its first move, that move's "from"; with no moves at all, its current stage.
(function () {
  "use strict";

  const H = window.PARTNER_HISTORY;
  const $ = (id) => document.getElementById(id);
  const DAY = 86400000;
  const STAGES = ["Inbound", "Radar", "Developing", "Confirmed", "Live"];
  const SERIES = [...STAGES, "Deferred"];
  const OPEN = new Set(["Radar", "Developing", "Confirmed"]);
  const STALL_DAYS = 30;

  if (!H) {
    $("empty").hidden = false;
    $("empty").innerHTML = `<h2>No history on this machine</h2>
      <p>Partner history is private, so it isn't in this repo. To build it:</p>
      <ol>
        <li>Pull the tracker: <code>node scripts/pull-partners.mjs</code>. Each pull saves a dated snapshot.</li>
        <li>Run <code>node scripts/build-history.mjs</code> and reload.</li>
      </ol>
      <p>One snapshot gives a baseline; moves show up from the second pull on. See the README for backfilling from Notion's version history.</p>`;
    return;
  }

  /* ---------- model ---------- */

  const idx = (s) => STAGES.indexOf(s);
  const t = (iso) => (iso ? Date.parse(iso) : NaN);
  const stageMoves = H.events.filter((e) => e.kind === "stage" || e.kind === "removed");

  // Every partner seen, including ones since removed from the tracker.
  const byId = new Map(H.partners.map((p) => [p.id, { ...p, moves: [] }]));
  for (const e of stageMoves) {
    if (!byId.has(e.id)) byId.set(e.id, { id: e.id, name: e.name, status: null, types: [], moves: [], gone: true });
    byId.get(e.id).moves.push(e);
  }
  const all = [...byId.values()];
  for (const p of all) {
    p.moves.sort((a, b) => a.at.localeCompare(b.at));
    const added = p.moves.find((m) => m.from === null && m.kind === "stage");
    p.start = t(p.inbound) <= t(p.created) ? t(p.inbound) : t(p.created);
    if (added) p.start = t(added.at);
    if (Number.isNaN(p.start)) p.start = t(p.moves[0]?.at) || t(H.firstPull);
  }

  function stageAt(p, when) {
    if (when < p.start) return null;
    let s;
    for (const m of p.moves) {
      if (t(m.at) <= when) s = m.to;
      else return s === undefined ? m.from : s;
    }
    return s === undefined ? p.status : s;
  }

  // History is only trusted from the backfill's start, or else the first pull.
  const historyStart = t(H.backfillFrom) || t(H.firstPull);

  function monday(ms) {
    const d = new Date(ms);
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.getTime();
  }
  const fmt = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  const median = (xs) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };

  /* ---------- controls ---------- */

  const state = { type: "", weeks: 12 };
  const types = [...new Set(all.flatMap((p) => p.types || []))].sort();
  $("type").innerHTML = [`<option value="">All types</option>`, ...types.map((x) => `<option>${esc(x)}</option>`)].join("");
  $("type").addEventListener("change", (e) => { state.type = e.target.value; render(); });
  $("weeks").addEventListener("change", (e) => { state.weeks = Number(e.target.value); render(); });
  $("toolbar").hidden = false;

  const from = H.backfillFrom ? `Notion's version history from ${fmt(t(H.backfillFrom))}, then ` : "";
  $("lede").textContent = `${H.partners.length} partners now. History: ${from}${H.snapshots} snapshot${H.snapshots === 1 ? "" : "s"}` +
    (H.lastPull ? `, last pulled ${fmt(t(H.lastPull))}.` : ".");
  if (H.snapshots < 2 && !H.backfillFrom) {
    $("coverage").hidden = false;
    $("coverage").textContent = "Only a baseline so far. Moves appear once there is a second pull, or a backfill.";
  }

  /* ---------- render ---------- */

  function render() {
    const people = all.filter((p) => !state.type || (p.types || []).includes(state.type));
    const ids = new Set(people.map((p) => p.id));
    const thisWeek = monday(Date.now());
    let first = monday(Math.min(...people.map((p) => p.start).filter(Number.isFinite), thisWeek));
    if (state.weeks) first = Math.max(first, thisWeek - (state.weeks - 1) * 7 * DAY);
    const weeks = [];
    for (let w = first; w <= thisWeek; w += 7 * DAY) weeks.push(w);

    const moves = stageMoves.filter((m) => ids.has(m.id) && m.kind === "stage");
    const rows = weeks.map((w) => flowFor(people, moves, w, w + 7 * DAY));
    const rmRows = weeks.map((w) => roadmapFor(w, w + 7 * DAY));

    renderTiles(people, moves);
    renderSteps(rows, rmRows, people, moves, weeks);
    renderStock(people, weeks);
    renderFlow(rows, weeks);
    renderStalled(people);
    renderRecent(moves);
  }

  function flowFor(people, moves, a, b) {
    const inWeek = moves.filter((m) => t(m.at) >= a && t(m.at) < b);
    const fwd = (m) => idx(m.from) > -1 && idx(m.to) > idx(m.from);
    return {
      inbound: people.filter((p) => p.start >= a && p.start < b).length,
      qualified: inWeek.filter((m) => m.from === "Inbound" && idx(m.to) > 0).length,
      forward: inWeek.filter(fwd).length,
      back: inWeek.filter((m) => m.from && (m.to === "Deferred" || (idx(m.to) > -1 && idx(m.to) < idx(m.from)))).length,
      confirmed: inWeek.filter((m) => m.to === "Confirmed" && idx(m.from) < idx("Confirmed")).length,
      live: inWeek.filter((m) => m.to === "Live").length,
    };
  }

  function roadmapFor(a, b) {
    const ev = (H.roadmap?.events || []).filter((e) => e.at && t(e.at) >= a && t(e.at) < b);
    return {
      added: ev.filter((e) => e.from === null).length,
      started: ev.filter((e) => e.to === "building").length,
      live: ev.filter((e) => e.to === "live").length,
    };
  }

  // Days from arrival to first reaching Confirmed (or Live), for moves in the window.
  function daysToConfirmed(people, moves, since) {
    const out = [];
    for (const p of people) {
      const m = moves.find((m) => m.id === p.id && (m.to === "Confirmed" || m.to === "Live") && idx(m.from) < idx("Confirmed"));
      if (m && t(m.at) >= since && Number.isFinite(p.start) && p.start >= historyStart - 365 * DAY) {
        out.push((t(m.at) - p.start) / DAY);
      }
    }
    return out;
  }

  function renderTiles(people, moves) {
    const now = Date.now();
    const a = now - 28 * DAY, b = now - 56 * DAY;
    const last = flowFor(people, moves, a, now + DAY), prior = flowFor(people, moves, b, a);
    const d = median(daysToConfirmed(people, moves, now - 90 * DAY));
    const tiles = [
      ["New inbound", last.inbound, prior.inbound],
      ["Qualified", last.qualified, prior.qualified],
      ["Moved forward", last.forward, prior.forward],
      ["Reached Confirmed", last.confirmed, prior.confirmed],
      ["Went Live", last.live, prior.live],
    ];
    $("tiles").innerHTML = tiles.map(([label, n, before]) => `
      <div class="tile"><span class="tile-label">${label}</span>
        <span class="tile-value">${n}</span>
        <span class="tile-sub">${before} the four weeks before</span></div>`).join("") + `
      <div class="tile"><span class="tile-label">Days to Confirmed</span>
        <span class="tile-value">${d === null ? "–" : Math.round(d)}</span>
        <span class="tile-sub">median, partners confirmed in the last 90 days</span></div>`;
    $("tiles").insertAdjacentHTML("afterbegin", `<p class="tiles-head">Last four weeks</p>`);
  }

  function renderSteps(rows, rmRows, people, moves, weeks) {
    const sum = (list, k) => list.reduce((n, r) => n + r[k], 0);
    const since = weeks[0];
    const quick = people.filter((p) => p.start >= since && p.moves.some((m) => m.from === "Inbound" && idx(m.to) > 0 && t(m.at) - p.start <= 14 * DAY)).length;
    const arrived = people.filter((p) => p.start >= since).length;
    const d = median(daysToConfirmed(people, moves, since));
    const rm = Object.values(H.roadmap?.items || {});
    const count = (s) => rm.filter((i) => i.status === s).length;
    const stepEvents = H.events.filter((e) => e.kind === "step" && t(e.at) >= since);
    const placed = (step) => stepEvents.filter((e) => e.step === step && (e.to === "active" || e.to === "done")).length;
    const spark = (key, list = rows) => sparkline(list.map((r) => r[key]));
    const cards = [
      ["Commons · Map", `${sum(rmRows, "added")} roadmap items added`, rm.length ? `${rm.length} on the roadmap now` : "No roadmap snapshots yet", spark("added", rmRows)],
      ["Commons · Discover", `${sum(rows, "inbound")} new partners`, arrived ? `${Math.round((100 * quick) / arrived)}% qualified within 14 days` : "", spark("inbound")],
      ["Commons · Invite", `${sum(rows, "confirmed")} reached Confirmed`, d === null ? "" : `median ${Math.round(d)} days from arrival`, spark("confirmed")],
      ["Commons · Build", `${sum(rmRows, "started")} items started building`, rm.length ? `${count("building")} building now` : "", spark("started", rmRows)],
      ["Commons · Showcase", `${sum(rmRows, "live")} items went live`, `${sum(rows, "live")} partners went Live`, spark("live", rmRows)],
    ];
    // Placements in the other flywheels come from the tracker's "Flywheel data" field once it is pushed.
    const FL = window.FLYWHEELS;
    for (const loop of FL?.loops || []) {
      for (const s of loop.nodes || []) {
        const n = placed(s.id);
        if (n) cards.push([`${loop.title.replace(/ flywheel$/, "")} · ${s.title}`, `${n} placements went active or done`, "", ""]);
      }
    }
    if (!H.events.some((e) => e.kind === "step")) {
      cards.push(["Funder, Alpha, Compute", "No step history yet", "Placements reach Notion through push-enrichment.mjs; once they do, each pull records them.", ""]);
    }
    $("steps-panel").hidden = false;
    $("steps").innerHTML = cards.map(([title, main, sub, sp]) => `
      <div class="step-card"><span class="step-title">${esc(title)}</span>
        <span class="step-main">${esc(main)}</span>
        ${sub ? `<span class="step-sub">${esc(sub)}</span>` : ""}${sp}</div>`).join("");
  }

  function sparkline(values) {
    if (values.length < 2) return "";
    const w = 160, h = 28, max = Math.max(1, ...values);
    const bw = w / values.length;
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true">${values.map((v, i) => {
      const bh = v ? Math.max(2, (v / max) * (h - 2)) : 0;
      return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5"></rect>`;
    }).join("")}</svg>`;
  }

  function renderStock(people, weeks) {
    const shown = weeks.filter((w) => w + 7 * DAY > historyStart);
    $("stock-panel").hidden = false;
    if (!shown.length) { $("stock").innerHTML = `<p class="mv-sub">No history yet.</p>`; return; }
    const data = shown.map((w) => {
      const end = Math.min(w + 7 * DAY - 1, Date.now());
      const c = Object.fromEntries(SERIES.map((s) => [s, 0]));
      for (const p of people) { const s = stageAt(p, end); if (s in c) c[s]++; }
      return { w, c, total: SERIES.reduce((n, s) => n + c[s], 0) };
    });
    const W = 720, Hh = 240, padL = 32, padB = 22, padT = 8;
    const max = Math.max(1, ...data.map((d) => d.total));
    const step = (W - padL) / data.length;
    const bw = Math.min(36, step - 6);
    const y = (v) => padT + (Hh - padT - padB) * (1 - v / max);
    const ticks = niceTicks(max);
    let svg = ticks.map((v) => `<line class="grid" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"></line>
      <text class="axis" x="${padL - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("");
    data.forEach((d, i) => {
      const x = padL + i * step + (step - bw) / 2;
      let acc = 0;
      SERIES.forEach((s) => {
        const v = d.c[s];
        if (!v) return;
        const top = y(acc + v), bottom = y(acc);
        svg += `<rect class="seg seg--${s.toLowerCase()}" x="${x}" y="${top + 1}" width="${bw}" height="${Math.max(1, bottom - top - 2)}" rx="2"></rect>`;
        acc += v;
      });
      svg += `<rect class="hit" data-i="${i}" x="${padL + i * step}" y="${padT}" width="${step}" height="${Hh - padT - padB}"></rect>`;
      if (data.length <= 14 || i % Math.ceil(data.length / 12) === 0) {
        svg += `<text class="axis" x="${x + bw / 2}" y="${Hh - 6}" text-anchor="middle">${fmt(d.w)}</text>`;
      }
    });
    $("stock").innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Partners at each stage at the end of each week">${svg}</svg>`;
    $("legend").innerHTML = SERIES.map((s) => `<span><i class="swatch seg--${s.toLowerCase()}"></i>${s}</span>`).join("");
    const tip = $("tip");
    $("stock").querySelectorAll(".hit").forEach((r) => {
      r.addEventListener("mouseenter", () => {
        const d = data[Number(r.dataset.i)];
        tip.innerHTML = `<strong>Week of ${fmt(d.w)}</strong>` + [...SERIES].reverse()
          .map((s) => `<div><i class="swatch seg--${s.toLowerCase()}"></i>${s}<b>${d.c[s]}</b></div>`).join("") +
          `<div class="tip-total">Total<b>${d.total}</b></div>`;
        tip.hidden = false;
        const box = r.getBoundingClientRect(), host = $("stock-panel").getBoundingClientRect();
        tip.style.left = `${Math.min(box.right - host.left + 8, host.width - 180)}px`;
        tip.style.top = `${box.top - host.top}px`;
      });
      r.addEventListener("mouseleave", () => { tip.hidden = true; });
    });
  }

  function niceTicks(max) {
    const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) || mag;
    const out = [];
    for (let v = 0; v <= max; v += step) out.push(v);
    return out;
  }

  function renderFlow(rows, weeks) {
    const cols = [["inbound", "New"], ["qualified", "Qualified"], ["forward", "Forward"], ["back", "Back or deferred"], ["confirmed", "Confirmed"], ["live", "Live"]];
    $("flow-panel").hidden = false;
    $("flow").innerHTML = `<thead><tr><th>Week of</th>${cols.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead><tbody>` +
      rows.map((r, i) => ({ r, w: weeks[i] })).reverse().map(({ r, w }) => {
        const before = w + 7 * DAY <= historyStart;
        return `<tr${before ? ` class="before"` : ""}><td>${fmt(w)}</td>${cols.map(([k]) =>
          `<td>${before && k !== "inbound" ? "–" : r[k] || ""}</td>`).join("")}</tr>`;
      }).join("") + `</tbody>`;
  }

  function renderStalled(people) {
    const now = Date.now();
    const list = people.filter((p) => !p.gone && OPEN.has(p.status)).map((p) => {
      const last = p.moves.length ? t(p.moves.at(-1).at) : p.start;
      return { p, days: Math.floor((now - Math.max(last, Number.isFinite(p.start) ? p.start : 0)) / DAY), known: last >= historyStart };
    }).filter((x) => x.days >= STALL_DAYS).sort((a, b) => b.days - a.days);
    $("stalled-panel").hidden = false;
    $("stalled").innerHTML = list.length ? list.map(({ p, days, known }) =>
      `<li><a href="pipeline.html#partner=${encodeURIComponent(p.id)}">${esc(p.name || "Untitled")}</a>
        <span class="muted">${esc(p.status)} · ${known ? "" : "at least "}${days} days</span></li>`).join("")
      : `<li class="muted">Nothing stuck for ${STALL_DAYS} days.</li>`;
  }

  function renderRecent(moves) {
    const since = Date.now() - 30 * DAY;
    const list = moves.filter((m) => t(m.at) >= since).reverse();
    $("recent-panel").hidden = false;
    $("recent").innerHTML = list.length ? list.map((m) =>
      `<li><span class="muted">${fmt(t(m.at))}</span> ${esc(m.name || "Untitled")}:
        ${m.from ? `${esc(m.from)} → ` : "added at "}${esc(m.to || "removed")}</li>`).join("")
      : `<li class="muted">No moves in the last 30 days.</li>`;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  render();
})();
