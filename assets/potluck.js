// The weave (weave.html, once "the potluck grid"). Columns walk the flywheels in order (the commons steps, with each
// outer loop's steps after the commons step it leaves from); rows are layers of the
// stack (assets/potluck-layers.js). Each placement is a strand drawn across its cell,
// in its own hand, from the fold on the left to the fold on the right. Every strand
// in a row meets its neighbours at the folds, like an exquisite corpse: nobody draws
// the whole line, but it carries on. Click a strand for the partner, or a knot on a
// fold for the conversation between the neighbours either side of it.
(function () {
  "use strict";

  const M = window.PartnerModel;
  const $ = (id) => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";

  if (!M || !M.available) {
    $("empty").hidden = false;
    $("empty").innerHTML = `<h2>No partner data on this machine</h2>
      <p>Partner data stays local. Pull it with <code>node scripts/pull-partners.mjs</code>, place partners on
      <a href="pipeline.html#view=flywheels">the pipeline's Flywheels view</a>, then reload.</p>`;
    return;
  }

  /* ---------- columns: the flywheels, walked in order ---------- */

  const FLY = window.FLYWHEELS;
  const columns = [];
  for (const n of FLY.commons.nodes) {
    columns.push({ step: M.stepById[n.id], loop: "commons" });
    for (const l of FLY.loops) {
      if (l.attach?.from === n.id) for (const m of l.nodes) columns.push({ step: M.stepById[m.id], loop: l.id });
    }
  }
  const colOf = Object.fromEntries(columns.map((c, i) => [c.step.id, i]));

  // What each step hands on to the next one: the line a partner speaks at the fold.
  const VOICE = {
    map: "names the gap", match: "finds money for it", codesign: "turns the money into a program",
    discover: "brings someone who can fill it", invite: "signs up to build it", build: "builds it in the open",
    showcase: "lands it in Alpha", customize: "tunes Alpha for their setting", pilot: "puts it in front of real users",
    feedback: "sends back what they learned", deploy: "serves real users", prove: "proves it works",
    pledge: "adds compute",
  };

  /* ---------- rows: layers of the stack ---------- */

  const LAYERS = [...(window.POTLUCK_LAYERS || [])];
  const layerOfItem = {};
  for (const L of LAYERS) for (const i of L.items) layerOfItem[i] = L.id;
  LAYERS.push({ id: "elsewhere", label: "Elsewhere in the stack", items: [] });
  LAYERS.push({ id: "table", label: "Around the table", hint: "No roadmap item yet", items: [] });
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

  const state = { proposed: true, selected: null };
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

  const COL_W = 150, EMPTY_W = 58, LABEL_W = 206, HEAD_H = 64, TILE_H = 46, PAD = 14, KNOT = 5;

  // A small seeded random, so each partner always draws in the same hand.
  function rng(seed) {
    let h = 2166136261;
    for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  }

  function hand(x0, x1, y, seed) {
    const r = rng(seed);
    const amp = 1.5 + r() * 4, waves = 1 + Math.floor(r() * 3), phase = r() * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      pts.push([x0 + (x1 - x0) * t, y + Math.sin(phase + t * waves * Math.PI * 2) * amp * Math.sin(t * Math.PI)]);
    }
    return pts.map(([x, yy], i) => `${i ? "L" : ""}${x.toFixed(1)},${yy.toFixed(1)}`).join(" ");
  }

  function render() {
    const all = strands();
    const rows = LAYERS.filter((L) => all.some((s) => s.layer === L.id));
    const cells = new Map(); // "layer|col" -> strands
    for (const s of all) {
      const k = `${s.layer}|${s.col}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(s);
    }
    for (const list of cells.values()) list.sort((a, b) => (a.p.name || "").localeCompare(b.p.name || ""));

    // Steps nobody is placed at stay on the sheet, folded narrow.
    const used = columns.map((_, c) => all.some((st) => st.col === c));
    const colW = used.map((u) => (u ? COL_W : EMPTY_W));
    const colX = [];
    colW.reduce((x, w, i) => { colX[i] = x; return x + w; }, LABEL_W);
    const endX = colX.at(-1) + colW.at(-1);
    // In each row, a partner's neighbours are the nearest occupied steps either side.
    const occupied = (layer) => columns.map((_, c) => c).filter((c) => cells.has(`${layer}|${c}`));
    state.near = (layer, col) => {
      const o = occupied(layer), i = o.indexOf(col);
      return { before: i > 0 ? o[i - 1] : null, after: i > -1 && i < o.length - 1 ? o[i + 1] : null };
    };

    let y = HEAD_H;
    const rowGeo = rows.map((L) => {
      const n = Math.max(1, ...columns.map((_, c) => cells.get(`${L.id}|${c}`)?.length || 0));
      const g = { L, top: y, h: n * TILE_H + PAD * 2 };
      g.mid = g.top + g.h / 2;
      y += g.h;
      return g;
    });
    const W = endX, H = y + 8;
    let labels = "";

    let s = "";
    // Column heads, grouped by flywheel.
    let start = 0;
    for (let i = 1; i <= columns.length; i++) {
      if (i === columns.length || columns[i].loop !== columns[start].loop) {
        const loop = M.loopById[columns[start].loop];
        const x0 = colX[start], x1 = i === columns.length ? endX : colX[i];
        s += `<rect class="band band--${loop.id === "commons" ? "commons" : "outer"}" x="${x0 + 2}" y="6" width="${x1 - x0 - 4}" height="20" rx="6"></rect>
          <text class="band-label" x="${(x0 + x1) / 2}" y="20" text-anchor="middle">${esc(loop.title)}</text>`;
        start = i;
      }
    }
    columns.forEach((c, i) => {
      s += `<text class="col-head${used[i] ? "" : " col-head--empty"}" x="${colX[i] + colW[i] / 2}" y="46" text-anchor="middle">${esc(c.step.title)}</text>`;
    });
    // Rows: paper, labels and the faint line where nobody has drawn yet.
    for (const g of rowGeo) {
      s += `<rect class="paper" x="${LABEL_W}" y="${g.top + 2}" width="${W - LABEL_W}" height="${g.h - 4}" rx="4"></rect>`;
      labels += `<text class="row-head" x="${LABEL_W - 14}" y="${g.mid + 4}" text-anchor="end">${esc(g.L.label)}</text>`;
      if (g.L.hint) labels += `<text class="row-hint" x="${LABEL_W - 14}" y="${g.mid + 19}" text-anchor="end">${esc(g.L.hint)}</text>`;
      s += `<line class="blank" x1="${LABEL_W}" x2="${W}" y1="${g.mid}" y2="${g.mid}"></line>`;
    }
    // The folds between columns.
    for (let i = 0; i <= columns.length; i++) {
      const x = i === columns.length ? endX : colX[i];
      s += `<line class="fold" x1="${x}" x2="${x}" y1="${HEAD_H - 6}" y2="${H - 6}"></line>`;
    }
    // Strands: from the left fold, out to the partner's own line, and back to the right fold.
    const knots = [];
    for (const g of rowGeo) {
      columns.forEach((c, i) => {
        const list = cells.get(`${g.L.id}|${i}`) || [];
        const x0 = colX[i], x1 = x0 + colW[i];
        const top = g.mid - (list.length * TILE_H) / 2;
        list.forEach((st, k) => {
          const yk = top + k * TILE_H + TILE_H / 2;
          const id = `${st.p.id}|${st.x.step}`;
          const sel = state.selected?.type === "strand" && state.selected.id === id;
          const d = `M${x0},${g.mid} C${x0 + 26},${g.mid} ${x0 + 20},${yk} ${x0 + 44},${yk} ` +
            hand(x0 + 44, x1 - 44, yk, st.p.id + st.x.step).replace(/^/, "L") +
            ` C${x1 - 20},${yk} ${x1 - 26},${g.mid} ${x1},${g.mid}`;
          s += `<g class="strand strand--${st.x.status}${sel ? " is-selected" : ""} strand--${c.loop === "commons" ? "commons" : "outer"}" data-strand="${esc(id)}" tabindex="0" role="button" aria-label="${esc(st.p.name)}, ${esc(c.step.title)}, ${esc(st.x.status)}">
            <path class="hit" d="${d}"></path><path class="ink" d="${d}"></path>
            ${st.x.status === "done" ? `<circle class="dot" cx="${x1 - 44}" cy="${yk}" r="3.5"></circle>` : ""}
            <text class="name" x="${x0 + COL_W / 2}" y="${yk - 7}" text-anchor="middle">${esc(clip(shortName(st.p.name), 22))}</text>
          </g>`;
        });
      });
      // A knot between each occupied step and the next one along the row. Where
      // empty steps lie between them, the line is carried across.
      const o = occupied(g.L.id);
      for (let j = 1; j < o.length; j++) {
        const a = o[j - 1], b = o[j];
        const xa = colX[a] + colW[a], xb = colX[b];
        if (xb > xa) s += `<line class="carry" x1="${xa}" x2="${xb}" y1="${g.mid}" y2="${g.mid}"></line>`;
        knots.push({ x: (xa + xb) / 2, y: g.mid, layer: g.L.id, from: a, col: b,
          left: cells.get(`${g.L.id}|${a}`), right: cells.get(`${g.L.id}|${b}`) });
      }
    }
    for (const k of knots) {
      const sel = state.selected?.type === "fold" && state.selected.id === `${k.layer}|${k.col}`;
      s += `<circle class="knot${sel ? " is-selected" : ""}" data-fold="${k.layer}|${k.col}" cx="${k.x}" cy="${k.y}" r="${KNOT}" tabindex="0" role="button" aria-label="Conversation at the fold"></circle>`;
    }

    $("grid").innerHTML = `<div class="grid-inner" style="width:${W}px">
      <svg class="row-labels" viewBox="0 0 ${LABEL_W} ${H}" width="${LABEL_W}" height="${H}" aria-hidden="true">${labels}</svg>
      <svg class="sheet" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="Partners by flywheel step and stack layer">${s}</svg></div>`;
    $("grid").querySelectorAll("[data-strand]").forEach((el) => on(el, () => select({ type: "strand", id: el.dataset.strand })));
    $("grid").querySelectorAll("[data-fold]").forEach((el) => on(el, () => select({ type: "fold", id: el.dataset.fold })));

    const placed = new Set(all.map((x) => x.p.id)).size;
    $("lede").textContent = `${placed} partners, ${all.length} placements, across ${columns.length} steps of the flywheels.`;
    renderSide(cells, knots);
  }

  function on(el, fn) {
    el.addEventListener("click", fn);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } });
  }

  function select(sel) {
    state.selected = state.selected && state.selected.type === sel.type && state.selected.id === sel.id ? null : sel;
    render();
  }

  /* ---------- the side: a partner, or a conversation ---------- */

  function line(st) {
    return `<p class="voice"><b>${esc(st.p.name)}</b> <span class="muted">${esc(M.stepById[st.x.step].label)} · ${esc(st.x.status)}</span><br>
      ${esc(VOICE[st.x.step] || "")}${st.x.note ? `: <q>${esc(st.x.note)}</q>` : "."}</p>`;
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

  function renderSide(cells, knots) {
    const side = $("side");
    const sel = state.selected;
    if (!sel) {
      side.innerHTML = `<h2>How to read it</h2>
        <p>Each column is a step of the flywheels, in the order work moves. Each row is a layer of the stack. Every partner placed at a step draws its own stretch of line across that step, and the stretches meet at the folds.</p>
        <p>A solid line is active, a dashed line is proposed, and a dot means the step is done.</p>
        <p>Click a line for the partner. Click a <span class="knot-key"></span> knot for the conversation between one step and the next occupied one along the row.</p>`;
      return;
    }
    if (sel.type === "fold") {
      const k = knots.find((x) => `${x.layer}|${x.col}` === sel.id);
      if (!k) { state.selected = null; return renderSide(cells, knots); }
      const L = LAYERS.find((l) => l.id === k.layer);
      side.innerHTML = `<h2>${esc(columns[k.from].step.title)} → ${esc(columns[k.col].step.title)}</h2>
        <p class="muted">${esc(L.label)}</p>${conversation(k.left, k.right)}`;
      return;
    }
    const [pid, step] = sel.id.split("|");
    const p = M.byId[pid];
    const layer = layerOf(p);
    const col = colOf[step];
    const here = (cells.get(`${layer}|${col}`) || []).find((s) => s.p.id === pid);
    if (!here) { state.selected = null; return renderSide(cells, knots); }
    const near = state.near(layer, col);
    const before = near.before === null ? [] : cells.get(`${layer}|${near.before}`);
    const after = near.after === null ? [] : cells.get(`${layer}|${near.after}`);
    const beside = (cells.get(`${layer}|${col}`) || []).filter((s) => s.p.id !== pid);
    side.innerHTML = `<h2>${esc(p.name)}</h2>
      <p class="muted">${esc(p.status || "No status")} in the tracker · ${esc(LAYERS.find((l) => l.id === layer).label)}</p>
      <div class="pills">${M.placements(p).map((x) => `<span class="pill pill--${esc(x.status)}">${esc(M.stepById[x.step].label)}</span>`).join("")}</div>
      ${line(here)}
      ${before.length ? `<h3>Picks up from ${esc(columns[near.before].step.title)}</h3><div class="exchange">${before.map(line).join("")}</div>` : ""}
      ${after.length ? `<h3>Hands on to ${esc(columns[near.after].step.title)}</h3><div class="exchange">${after.map(line).join("")}</div>` : ""}
      ${beside.length ? `<h3>At the same step</h3><p>${beside.map((s) => esc(s.p.name)).join(", ")}</p>` : ""}
      ${!before.length && !after.length ? `<p class="muted">No neighbours on either side yet. The line breaks here.</p>` : ""}
      <p><a href="pipeline.html#view=flywheels&partner=${encodeURIComponent(pid)}">Open in the pipeline</a></p>`;
  }

  // "GIZ (Deutsche Gesellschaft…)" reads as "GIZ" on the sheet; the panel has the full name.
  function shortName(name) { return (name || "Untitled").replace(/\s*\([^)]*\)\s*$/, "") || name; }
  function clip(s, n) { return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  render();
})();
