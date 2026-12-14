// The weave (weave.html). A cloth on one screen: the warp, running down, is the thirteen
// steps of the flywheels in the order work moves; the weft, running across, is the layers
// of the stack (assets/potluck-layers.js). Where a partner is placed at a step, their
// portrait sits on that crossing. A crossing with nobody on it is bare cloth: a gap.
//
// Along each layer a thread joins one occupied step to the next, like an exquisite corpse:
// nobody draws the whole line, but it carries on. The knot on a thread opens the
// conversation between the neighbours either side of it.
(function () {
  "use strict";

  const M = window.PartnerModel, P = window.Portrait;
  const $ = (id) => document.getElementById(id);

  if (!M || !M.available) {
    $("empty").hidden = false;
    $("empty").innerHTML = `<h2>No partner data on this machine</h2>
      <p>Partner data stays local. Import it (the README has the two steps), place partners on
      <a href="today.html">Today</a>, then reload.</p>`;
    return;
  }

  /* ---------- warp: the flywheels, walked in order ---------- */

  const FLY = window.FLYWHEELS;
  const columns = [];
  for (const n of FLY.commons.nodes) {
    columns.push({ step: M.stepById[n.id], loop: "commons" });
    for (const l of FLY.loops) {
      if (l.attach?.from === n.id) for (const m of l.nodes) columns.push({ step: M.stepById[m.id], loop: l.id });
    }
  }
  const colOf = Object.fromEntries(columns.map((c, i) => [c.step.id, i]));

  // What each step hands on to the next one: the line a partner speaks at the knot.
  const VOICE = {
    map: "names the gap", match: "finds money for it", codesign: "turns the money into a program",
    discover: "brings someone who can fill it", invite: "signs up to build it", build: "builds it in the open",
    showcase: "lands it in Alpha", customize: "tunes Alpha for their setting", pilot: "puts it in front of real users",
    feedback: "sends back what they learned", deploy: "serves real users", prove: "proves it works",
    pledge: "adds compute",
  };

  /* ---------- weft: layers of the stack ---------- */

  const LAYERS = [...(window.POTLUCK_LAYERS || [])];
  const layerOfItem = {};
  for (const L of LAYERS) for (const i of L.items) layerOfItem[i] = L.id;
  LAYERS.push({ id: "elsewhere", label: "Elsewhere in the stack", items: [], extra: true });
  LAYERS.push({ id: "table", label: "Around the table", hint: "No roadmap item yet", items: [], extra: true });
  // Without a roadmap item, fall back on what the partner says it offers, then on
  // where it is placed. Only partners with none of these sit around the table.
  const OFFER_LAYER = {
    "Foundation model": "models", "Fine-tuning capabilities": "models", "Compute": "compute",
    "Datasets / multilingual data": "data", "Benchmarking / eval": "safety", "Safety tooling": "safety",
    "Application layer": "apps",
  };
  const STEP_LAYER = { pledge: "compute", deploy: "compute", map: "map" };
  function layerOf(p) {
    const items = M.itemsOf(p);
    for (const i of items) if (layerOfItem[i]) return layerOfItem[i];
    if (items.length) return "elsewhere";
    for (const o of p.offers || []) if (OFFER_LAYER[o]) return OFFER_LAYER[o];
    for (const x of M.placements(p)) if (STEP_LAYER[x.step]) return STEP_LAYER[x.step];
    return "table";
  }

  /* ---------- state ---------- */

  const state = { proposed: true, selected: null, first: true };
  $("proposed").addEventListener("change", (e) => { state.proposed = e.target.checked; render(); });
  $("toolbar").hidden = false;

  function strands() {
    const out = [];
    for (const p of M.partners) {
      for (const x of M.placements(p)) {
        if (!state.proposed && x.status === "proposed") continue;
        if (colOf[x.step] === undefined) continue;
        out.push({ p, x, col: colOf[x.step], layer: layerOf(p) });
      }
    }
    return out;
  }

  /* ---------- drawing ---------- */

  const LABEL_W = 216, TOTAL_W = 34, HEAD_H = 66, ROW_H = 88, FOOT_H = 30, WEFT_H = 40, GAP = 12;
  const oct = (cx, cy, r) => {
    const c = r * 0.42;
    return `${cx - r + c},${cy - r} ${cx + r - c},${cy - r} ${cx + r},${cy - r + c} ${cx + r},${cy + r - c} ${cx + r - c},${cy + r} ${cx - r + c},${cy + r} ${cx - r},${cy + r - c} ${cx - r},${cy - r + c}`;
  };
  let geo = null;

  function render() {
    const all = strands();
    const rows = LAYERS.filter((L) => !L.extra || all.some((s) => s.layer === L.id));
    const cells = new Map(); // "layer|col" -> strands
    for (const s of all) {
      const k = `${s.layer}|${s.col}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(s);
    }
    const rank = { done: 0, active: 1, proposed: 2 };
    for (const list of cells.values()) list.sort((a, b) => (rank[a.x.status] - rank[b.x.status]) || (a.p.name || "").localeCompare(b.p.name || ""));

    const W = Math.max(980, Math.floor($("grid").clientWidth) - 26);
    const colW = (W - LABEL_W - TOTAL_W) / columns.length;
    const colX = columns.map((_, i) => LABEL_W + i * colW);
    const endX = LABEL_W + columns.length * colW;
    const bandW = colW - GAP;
    const H = HEAD_H + rows.length * ROW_H + FOOT_H;
    const bottom = HEAD_H + rows.length * ROW_H;
    const rowY = (r) => HEAD_H + r * ROW_H + ROW_H / 2;

    const occupied = (layer) => columns.map((_, c) => c).filter((c) => cells.has(`${layer}|${c}`));
    const near = (layer, col) => {
      const o = occupied(layer), i = o.indexOf(col);
      return { before: i > 0 ? o[i - 1] : null, after: i > -1 && i < o.length - 1 ? o[i + 1] : null };
    };

    let s = "";
    // Heads: one bar per flywheel, then the step names.
    let start = 0;
    for (let i = 1; i <= columns.length; i++) {
      if (i === columns.length || columns[i].loop !== columns[start].loop) {
        const loop = M.loopById[columns[start].loop];
        const x0 = colX[start] + GAP / 2, x1 = (i === columns.length ? endX : colX[i]) - GAP / 2;
        const title = loop.title.replace(/\s*flywheel$/i, "");
        s += `<rect class="wv-bar wv-${loop.id}" x="${x0}" y="6" width="${x1 - x0}" height="18"></rect>
          <text class="wv-bar-label" x="${(x0 + x1) / 2}" y="19" text-anchor="middle">${esc(x1 - x0 < 90 ? title.slice(0, 7) : title)}</text>`;
        start = i;
      }
    }
    const colCount = columns.map((_, c) => new Set(all.filter((st) => st.col === c).map((st) => st.p.id)).size);
    columns.forEach((c, i) => {
      s += `<text class="wv-step${colCount[i] ? "" : " is-bare"}" x="${colX[i] + colW / 2}" y="46" text-anchor="middle">${esc(c.step.title)}</text>`;
    });

    // The cloth. Weft first, the warp over it, then the weft again where it passes over.
    rows.forEach((L, r) => {
      const y = rowY(r) - WEFT_H / 2;
      s += `<rect class="wv-weft" x="${LABEL_W - 6}" y="${y}" width="${endX - LABEL_W + 12}" height="${WEFT_H}"></rect>`;
    });
    columns.forEach((c, i) => {
      s += `<rect class="wv-warp wv-${c.loop}" style="--c:${i}" x="${colX[i] + GAP / 2}" y="${HEAD_H - 8}" width="${bandW}" height="${bottom - HEAD_H + 12}"></rect>`;
    });
    rows.forEach((L, r) => {
      const y = rowY(r) - WEFT_H / 2;
      columns.forEach((c, i) => {
        if ((r + i) % 2) return;
        const x = colX[i] + GAP / 2 - 3, w = bandW + 6;
        s += `<rect class="wv-over" x="${x}" y="${y}" width="${w}" height="${WEFT_H}"></rect>
          <line class="wv-edge" x1="${x}" x2="${x + w}" y1="${y}" y2="${y}"></line><line class="wv-edge" x1="${x}" x2="${x + w}" y1="${y + WEFT_H}" y2="${y + WEFT_H}"></line>`;
      });
    });

    // Layer names and counts.
    rows.forEach((L, r) => {
      const n = new Set(all.filter((st) => st.layer === L.id).map((st) => st.p.id)).size;
      s += `<text class="wv-layer${n ? "" : " is-bare"}" x="${LABEL_W - 16}" y="${rowY(r) + (L.hint ? -2 : 4)}" text-anchor="end">${esc(L.label)}</text>`;
      if (L.hint) s += `<text class="wv-hint" x="${LABEL_W - 16}" y="${rowY(r) + 13}" text-anchor="end">${esc(L.hint)}</text>`;
      s += `<text class="wv-count${n ? "" : " is-bare"}" x="${endX + TOTAL_W - 4}" y="${rowY(r) + 4}" text-anchor="end">${n || "·"}</text>`;
    });
    columns.forEach((c, i) => {
      s += `<text class="wv-count${colCount[i] ? "" : " is-bare"}" x="${colX[i] + colW / 2}" y="${bottom + 22}" text-anchor="middle">${colCount[i] || "·"}</text>`;
    });

    // Threads and knots: the line carried from one occupied step to the next along a layer.
    const knots = [];
    rows.forEach((L, r) => {
      const o = occupied(L.id);
      for (let j = 1; j < o.length; j++) {
        const a = o[j - 1], b = o[j];
        const xa = colX[a] + colW / 2, xb = colX[b] + colW / 2;
        s += `<line class="wv-thread" data-row="${esc(L.id)}" x1="${xa}" x2="${xb}" y1="${rowY(r)}" y2="${rowY(r)}"></line>`;
        knots.push({ x: (xa + xb) / 2, y: rowY(r), layer: L.id, from: a, col: b, left: cells.get(`${L.id}|${a}`), right: cells.get(`${L.id}|${b}`) });
      }
    });
    for (const k of knots) {
      const sel = state.selected?.type === "fold" && state.selected.id === `${k.layer}|${k.col}`;
      s += `<polygon class="wv-knot${sel ? " is-selected" : ""}" data-fold="${k.layer}|${k.col}" points="${oct(k.x, k.y, 5)}" tabindex="0" role="button" aria-label="Conversation between ${esc(columns[k.from].step.title)} and ${esc(columns[k.col].step.title)}"></polygon>`;
    }

    // Portraits on the crossings.
    rows.forEach((L, r) => {
      columns.forEach((c, i) => {
        const list = cells.get(`${L.id}|${i}`);
        if (!list) return;
        const cx = colX[i] + colW / 2, cy = rowY(r);
        const more = list.length > 4 ? list.length - 3 : 0;
        const show = more ? list.slice(0, 3) : list;
        const n = show.length + (more ? 1 : 0);
        const size = n === 1 ? Math.min(52, bandW - 6) : Math.min(34, (bandW + 4) / 2 - 1);
        const perRow = n === 1 ? 1 : 2, gap = 3;
        const rowsN = Math.ceil(n / perRow);
        const y0 = cy - (rowsN * size + (rowsN - 1) * gap) / 2;
        const slot = (k) => {
          const rr = Math.floor(k / perRow), inRow = Math.min(perRow, n - rr * perRow);
          return [cx - (inRow * size + (inRow - 1) * gap) / 2 + (k % perRow) * (size + gap), y0 + rr * (size + gap)];
        };
        s += `<g class="wv-cell" style="--c:${i}">`;
        show.forEach((st, k) => {
          const [x, y] = slot(k);
          const id = `${st.p.id}|${st.x.step}`;
          const sel = state.selected?.type === "strand" && state.selected.id === id;
          s += `<g class="wv-face wv-face--${st.x.status}${sel ? " is-selected" : ""}" data-strand="${esc(id)}" data-p="${esc(st.p.id)}" data-name="${esc(st.p.name)}" tabindex="0" role="button" aria-label="${esc(st.p.name)}, ${esc(c.step.title)}, ${esc(st.x.status)}">
            <rect class="wv-face-back" x="${x - 1.5}" y="${y - 1.5}" width="${size + 3}" height="${size + 3}"></rect>
            ${P.svg(st.p, { size, label: false, letters: true }).replace("<svg ", `<svg x="${x}" y="${y}" `)}
            ${st.x.status === "done" ? `<polygon class="wv-done" points="${oct(x + size - 1, y + 1, 5)}"></polygon>` : ""}
          </g>`;
        });
        if (more) {
          const [x, y] = slot(show.length);
          s += `<g class="wv-more" data-cell="${esc(L.id)}|${i}" tabindex="0" role="button" aria-label="${more} more at ${esc(c.step.title)}">
            <rect x="${x}" y="${y}" width="${size}" height="${size}"></rect><text x="${x + size / 2}" y="${y + size / 2 + 4}" text-anchor="middle">+${more}</text></g>`;
        }
        s += `</g>`;
      });
    });

    $("grid").innerHTML = `<svg class="wv${state.first ? " is-first" : ""}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="Partners by flywheel step and stack layer">${s}</svg><div class="wv-tip" id="tip" hidden></div>`;
    state.first = false;
    geo = { cells, knots, near, rows };
    const grid = $("grid");
    grid.querySelectorAll("[data-strand]").forEach((el) => on(el, () => select({ type: "strand", id: el.dataset.strand })));
    grid.querySelectorAll("[data-fold]").forEach((el) => on(el, () => select({ type: "fold", id: el.dataset.fold })));
    grid.querySelectorAll("[data-cell]").forEach((el) => on(el, () => select({ type: "cell", id: el.dataset.cell })));
    // Hover a partner: every crossing they sit on stays lit, the rest of the cloth dims.
    const svg = grid.querySelector("svg"), tip = $("tip");
    grid.querySelectorAll(".wv-face").forEach((el) => {
      const enter = () => {
        svg.classList.add("has-focus");
        grid.querySelectorAll(`.wv-face[data-p="${CSS.escape(el.dataset.p)}"]`).forEach((x) => x.classList.add("is-me"));
        const b = el.getBoundingClientRect(), g = grid.getBoundingClientRect();
        tip.textContent = el.dataset.name; tip.hidden = false;
        tip.style.left = `${b.left - g.left + grid.scrollLeft + b.width / 2}px`; tip.style.top = `${b.top - g.top + grid.scrollTop - 6}px`;
      };
      const leave = () => { svg.classList.remove("has-focus"); grid.querySelectorAll(".is-me").forEach((x) => x.classList.remove("is-me")); tip.hidden = true; };
      el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave);
      el.addEventListener("focus", enter); el.addEventListener("blur", leave);
    });

    const placed = new Set(all.map((x) => x.p.id)).size;
    const core = rows.filter((L) => !L.extra);
    const filled = core.reduce((n, L) => n + columns.filter((_, c) => cells.has(`${L.id}|${c}`)).length, 0);
    $("lede").textContent = `${placed} partners on the cloth. ${filled} of ${core.length * columns.length} crossings of step and layer have someone on them; the bare ones are the gaps.`;
    renderSide();
  }

  function on(el, fn) {
    el.addEventListener("click", fn);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } });
  }

  function select(sel) {
    state.selected = state.selected && state.selected.type === sel.type && state.selected.id === sel.id ? null : sel;
    render();
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.selected) { state.selected = null; render(); } });

  /* ---------- the panel: a partner, a crossing, or a conversation ---------- */

  const face = (p, size) => `<span class="wv-who-face">${P.svg(p, { size: size || 40, label: false, letters: true })}</span>`;
  function line(st) {
    return `<div class="voice">${face(st.p)}<p><b>${esc(st.p.name)}</b> <span class="muted">${esc(M.stepById[st.x.step].label)} · ${esc(st.x.status)}</span><br>
      ${esc(VOICE[st.x.step] || "")}${st.x.note ? `: <q>${esc(st.x.note)}</q>` : "."}</p></div>`;
  }

  // One side speaks, then the other; each partner once. Then what they share.
  function conversation(left, right) {
    const shared = [];
    for (const a of left) for (const b of right) {
      for (const i of M.itemsOf(a.p)) if (M.itemsOf(b.p).includes(i)) shared.push(`${a.p.name} and ${b.p.name} on ${i}`);
    }
    return `<div class="exchange">${left.map(line).join("")}</div>
      <div class="exchange exchange--reply">${right.map(line).join("")}</div>
      ${shared.length ? `<p class="shared">Shared: ${shared.map(esc).join("; ")}.</p>` : ""}`;
  }

  function renderSide() {
    const side = $("side"), sel = state.selected, { cells, knots, near } = geo;
    const close = `<button type="button" class="wv-close" id="close" aria-label="Close">Close</button>`;
    const done = (html) => {
      side.hidden = !sel; side.innerHTML = html;
      $("close")?.addEventListener("click", () => { state.selected = null; render(); });
    };
    if (!sel) return done("");
    if (sel.type === "fold") {
      const k = knots.find((x) => `${x.layer}|${x.col}` === sel.id);
      if (!k) { state.selected = null; return renderSide(); }
      const L = LAYERS.find((l) => l.id === k.layer);
      return done(`${close}<p class="eyebrow">${esc(L.label)}</p><h2>${esc(columns[k.from].step.title)} to ${esc(columns[k.col].step.title)}</h2>${conversation(k.left, k.right)}`);
    }
    if (sel.type === "cell") {
      const list = cells.get(sel.id);
      if (!list) { state.selected = null; return renderSide(); }
      const [layer, col] = sel.id.split("|");
      return done(`${close}<p class="eyebrow">${esc(LAYERS.find((l) => l.id === layer).label)}</p><h2>${esc(columns[+col].step.title)}: ${list.length} partners</h2><div class="exchange">${list.map(line).join("")}</div>`);
    }
    const [pid, step] = sel.id.split("|");
    const p = M.byId[pid];
    const layer = p && layerOf(p), col = colOf[step];
    const here = p && (cells.get(`${layer}|${col}`) || []).find((s) => s.p.id === pid);
    if (!here) { state.selected = null; return renderSide(); }
    const nb = near(layer, col);
    const before = nb.before === null ? [] : cells.get(`${layer}|${nb.before}`);
    const after = nb.after === null ? [] : cells.get(`${layer}|${nb.after}`);
    const beside = (cells.get(`${layer}|${col}`) || []).filter((s) => s.p.id !== pid);
    done(`${close}<div class="wv-hero">${face(p, 88)}<div><p class="eyebrow">${esc(p.status || "No status")} · ${esc(LAYERS.find((l) => l.id === layer).label)}</p><h2>${esc(p.name)}</h2></div></div>
      <div class="pills">${M.placements(p).map((x) => `<span class="pill pill--${esc(x.status)}">${esc(M.stepById[x.step].label)}</span>`).join("")}</div>
      <p>${esc(M.stepById[step].label)}: ${esc(VOICE[step] || "")}${here.x.note ? `: <q>${esc(here.x.note)}</q>` : "."}</p>
      ${before.length ? `<h3>Picks up from ${esc(columns[nb.before].step.title)}</h3><div class="exchange">${before.map(line).join("")}</div>` : ""}
      ${after.length ? `<h3>Hands on to ${esc(columns[nb.after].step.title)}</h3><div class="exchange exchange--reply">${after.map(line).join("")}</div>` : ""}
      ${beside.length ? `<h3>At the same step</h3><div class="exchange">${beside.map(line).join("")}</div>` : ""}
      ${!before.length && !after.length ? `<p class="muted">No neighbours on either side yet. The thread breaks here.</p>` : ""}
      <p><a href="atlas.html#p=${encodeURIComponent(pid)}">Open in the atlas</a> · <a href="pipeline.html#view=flywheels&partner=${encodeURIComponent(pid)}">in the pipeline</a></p>`);
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  let t = null;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(render, 120); });
  render();
})();
