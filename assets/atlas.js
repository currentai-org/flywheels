// The atlas: every partner as a portrait on one grid, placed by what they bring.
//
// 1. Each partner becomes a vector: word weights (tf-idf) from what they offer and ask
//    and from the tracker's notes, plus their contributor types, what they say they
//    offer, the layer of the stack their roadmap items sit in, and the flywheels they
//    are placed on.
// 2. A small t-SNE (exact, a few hundred iterations — fine for a few hundred partners)
//    lays those vectors out in 2D so that partners who say similar things land together.
// 3. The cloud is settled onto a grid: cut into rows by height, each row ordered by width.
// 4. k-means over the cloud finds the neighbourhoods; each is named by the words that set
//    it apart, and counted (how many, how many live), so a crowded neighbourhood with
//    nobody live is a gap worth a look.
// Hover a portrait to see its nearest neighbours in the vectors (not just on the grid):
// the conversations waiting to happen. Everything runs here, on this machine.
(function () {
  "use strict";

  const M = window.PartnerModel;
  const P = window.Portrait;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!M || !M.available) {
    $("empty").hidden = false;
    $("empty").innerHTML = `<h2>No partner data on this machine</h2>
      <p>Partner data stays local. Ask Claude to read the tracker through the Notion connector, run
      <code>node scripts/import-partners.mjs</code>, then reload. The model pages work without it.</p>`;
    return;
  }

  const partners = M.partners.slice();
  const n = partners.length;

  /* ---------- 1. vectors ---------- */

  const STOP = new Set(("the and for with that this from are was were has have had our their they them you your its into about " +
    "will would can could also not but all any some more most other than then there here what which who whom when where why how " +
    "via per out over under just like very much many such each been being both own same few only one two three new next last " +
    "use used using make made get got want wants need needs open public work working works team teams org orgs organization " +
    "partner partners partnership potluck current call calls met meet meeting follow follows email emails slack form reached " +
    "reach spoke talk talked intro note notes recap yes may might should still well good great sure think thought know told said " +
    "asked ask asks offer offers offering interested interest years year experience bring brings based including across " +
    "help helps helping support supports building build built provide provides providing people world global first around " +
    "within focus focused focuses through these those while able part already lot lots really around since across various " +
    "currently potentially possible possibly something someone done layer expertise industry innovation http https www com org net html").split(" "));
  const OWNER_WORDS = new Set(partners.flatMap((p) => (p.owners || []).flatMap((o) => o.toLowerCase().split(/\s+/))));

  // Words mostly written with a capital mid-sentence are names: people, places, products. Keep them out.
  const capital = new Map(), total = new Map();
  function words(text) {
    const out = [];
    const re = /[A-Za-z][A-Za-z-]{2,}/g; let m;
    while ((m = re.exec(text))) {
      const w = m[0].toLowerCase().replace(/-+$/, "");
      const prev = text.slice(Math.max(0, m.index - 2), m.index);
      const midSentence = !/^\s*$|[.:•\n]\s*$/.test(prev) && m.index > 0;
      total.set(w, (total.get(w) || 0) + 1);
      if (/^[A-Z]/.test(m[0])) capital.set(w, (capital.get(w) || 0) + (midSentence ? 1 : 0.5));
      out.push(w);
    }
    return out;
  }
  const docs = partners.map((p) => ({
    strong: words([p.offer, p.ask].filter(Boolean).join(" . ")),
    weak: words(p.notes || ""),
  }));
  const isName = (w) => (capital.get(w) || 0) > 0.6 * (total.get(w) || 1);
  const df = new Map();
  docs.forEach((d) => { for (const w of new Set([...d.strong, ...d.weak])) df.set(w, (df.get(w) || 0) + 1); });
  const keep = (w) => !STOP.has(w) && !OWNER_WORDS.has(w) && !isName(w) && df.get(w) >= 2 && df.get(w) <= n * 0.3;

  const LAYERS = window.POTLUCK_LAYERS || [];
  const layerOfItem = {};
  for (const L of LAYERS) for (const i of L.items) layerOfItem[i] = L.label;

  const loopsOf = (p) => [...new Set(M.placements(p).filter((x) => x.status !== "declined").map((x) => M.stepById[x.step]?.loop).filter(Boolean))];
  const vecs = partners.map((p, i) => {
    const v = new Map();
    const add = (k, x) => v.set(k, (v.get(k) || 0) + x);
    for (const w of docs[i].strong) if (keep(w)) add("w:" + w, 1);
    for (const w of docs[i].weak) if (keep(w)) add("w:" + w, 0.4);
    for (const [k, x] of v) v.set(k, (1 + Math.log(x)) * Math.log(n / df.get(k.slice(2))));
    // Normalise the words, then add the structured fields at fixed weights.
    let norm = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
    for (const [k, x] of v) v.set(k, x / norm);
    for (const t of p.types || []) add("t:" + t, 0.55);
    for (const o of p.offers || []) add("o:" + o, 0.5);
    for (const it of M.itemsOf(p)) add("l:" + (layerOfItem[it] || "other"), 0.45);
    for (const l of loopsOf(p)) add("f:" + l, 0.4);
    norm = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
    for (const [k, x] of v) v.set(k, x / norm);
    return v;
  });
  function cos(a, b) { let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; for (const [k, v] of x) { const w = y.get(k); if (w) s += v * w; } return s; }
  const sim = Array.from({ length: n }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const s = cos(vecs[i], vecs[j]); sim[i][j] = sim[j][i] = s; }
  const neighbours = partners.map((_, i) => [...sim[i].keys()].filter((j) => j !== i && sim[i][j] > 0.08)
    .sort((a, b) => sim[i][b] - sim[i][a]).slice(0, 6));

  /* ---------- 2. t-SNE ---------- */

  let seedX = 42;
  const rand = () => { seedX = (seedX * 1664525 + 1013904223) >>> 0; return seedX / 4294967296; };
  function tsne() {
    const perplexity = Math.min(18, (n - 1) / 3);
    const D = sim.map((row) => Array.from(row, (s) => (1 - s) ** 2));
    const Pm = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      let lo = 0, hi = Infinity, beta = 1;
      const target = Math.log(perplexity);
      for (let it = 0; it < 60; it++) {
        let sum = 0, H = 0;
        for (let j = 0; j < n; j++) { if (j === i) continue; const pj = Math.exp(-D[i][j] * beta); Pm[i * n + j] = pj; sum += pj; }
        sum = sum || 1e-12;
        for (let j = 0; j < n; j++) { if (j === i) continue; const pj = Pm[i * n + j] / sum; Pm[i * n + j] = pj; if (pj > 1e-12) H -= pj * Math.log(pj); }
        if (Math.abs(H - target) < 1e-4) break;
        if (H > target) { lo = beta; beta = hi === Infinity ? beta * 2 : (beta + hi) / 2; } else { hi = beta; beta = (beta + lo) / 2; }
      }
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const v = Math.max((Pm[i * n + j] + Pm[j * n + i]) / (2 * n), 1e-12); Pm[i * n + j] = Pm[j * n + i] = v;
    }
    const Y = Array.from({ length: n }, () => [(rand() - 0.5) * 1e-2, (rand() - 0.5) * 1e-2]);
    const gains = Array.from({ length: n }, () => [1, 1]);
    const vel = Array.from({ length: n }, () => [0, 0]);
    const Q = new Float64Array(n * n);
    const iters = 650;
    for (let t = 0; t < iters; t++) {
      const exag = t < 120 ? 6 : 1, mom = t < 250 ? 0.5 : 0.8;
      let qsum = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = Y[i][0] - Y[j][0], dy = Y[i][1] - Y[j][1];
        const q = 1 / (1 + dx * dx + dy * dy); Q[i * n + j] = Q[j * n + i] = q; qsum += 2 * q;
      }
      for (let i = 0; i < n; i++) {
        let gx = 0, gy = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const q = Q[i * n + j], mult = 4 * (exag * Pm[i * n + j] - q / qsum) * q;
          gx += mult * (Y[i][0] - Y[j][0]); gy += mult * (Y[i][1] - Y[j][1]);
        }
        const g = [gx, gy];
        for (let d = 0; d < 2; d++) {
          gains[i][d] = Math.sign(g[d]) !== Math.sign(vel[i][d]) ? gains[i][d] + 0.2 : Math.max(0.01, gains[i][d] * 0.8);
          vel[i][d] = mom * vel[i][d] - 120 * gains[i][d] * g[d];
          Y[i][d] += vel[i][d];
        }
      }
    }
    return Y;
  }
  const Y = tsne();

  /* ---------- 4. neighbourhoods (k-means on the cloud) ---------- */

  const K = Math.max(4, Math.min(9, Math.round(Math.sqrt(n / 3))));
  // Strong words only (offer and ask) name a neighbourhood; notes still shape the layout.
  const strongVec = docs.map((d) => { const v = new Map(); for (const w of d.strong) if (keep(w)) v.set(w, (v.get(w) || 0) + 1); return v; });
  const globalMean = new Map();
  strongVec.forEach((v) => { for (const [k, x] of v) globalMean.set(k, (globalMean.get(k) || 0) + Math.min(1, x) / n); });
  let region = new Array(n).fill(0), regions = [];
  function neighbourhoods(pts) {
    let s = 7;
    const r_ = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    let C = [pts[Math.floor(r_() * n)]];
    while (C.length < K) { // k-means++ seeding
      const d = pts.map((y) => Math.min(...C.map((c) => (y[0] - c[0]) ** 2 + (y[1] - c[1]) ** 2)));
      let r = r_() * d.reduce((a, b) => a + b, 0), i = 0; while ((r -= d[i]) > 0 && i < n - 1) i++;
      C.push(pts[i]);
    }
    let A = new Array(n).fill(0);
    for (let it = 0; it < 40; it++) {
      A = pts.map((y) => C.reduce((best, c, k) => ((y[0] - c[0]) ** 2 + (y[1] - c[1]) ** 2 < (y[0] - C[best][0]) ** 2 + (y[1] - C[best][1]) ** 2 ? k : best), 0));
      C = C.map((c, k) => { const m = pts.filter((_, i) => A[i] === k); return m.length ? [m.reduce((s, y) => s + y[0], 0) / m.length, m.reduce((s, y) => s + y[1], 0) / m.length] : c; });
    }
    region = A;
    regions = Array.from({ length: K }, (_, k) => {
      const members = partners.map((_, i) => i).filter((i) => region[i] === k);
      const mean = new Map();
      for (const i of members) for (const [w, x] of strongVec[i]) mean.set(w, (mean.get(w) || 0) + Math.min(1, x) / members.length);
      const words_ = [...mean].map(([w, x]) => [w, x - (globalMean.get(w) || 0)]).filter(([, x]) => x > 0)
        .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);
      const live = members.filter((i) => partners[i].status === "Live").length;
      return { k, members, words: words_, live, label: words_.slice(0, 2).join(" · ") || "no words yet" };
    }).filter((g) => g.members.length);
    const idx = new Map(regions.map((g, j) => [g.k, j])); region = region.map((k) => idx.get(k)); regions.forEach((g, j) => (g.k = j));
  }
  neighbourhoods(Y);

  /* ---------- 3. settling onto a grid, and the other arrangements ---------- */

  const STAGES = ["Live", "Confirmed", "Developing", "Radar", "Inbound", "Deferred"];
  const ARRANGE = [
    ["similarity", "Similarity"],
    ["stage", "Stage"],
    ["type", "Type"],
    ["flywheel", "Flywheel"],
  ];
  const state = { arrange: "similarity", colour: "type", q: "", names: false, sel: null, hover: null };
  let cell = 84, cols = 10, pos = [], groupHeads = [];

  function measure() {
    const w = $("grid").parentElement.clientWidth - 32;
    cell = w < 560 ? 52 : w < 900 ? 58 : 62;
    cols = Math.max(4, Math.floor(w / cell));
  }

  // Order inside a group: follow the cloud, so neighbours stay near each other.
  const order1d = partners.map((_, i) => i).sort((a, b) => (Y[a][0] + Y[a][1] * 0.15) - (Y[b][0] + Y[b][1] * 0.15));
  const rank = new Array(n); order1d.forEach((i, r) => (rank[i] = r));

  function layout() {
    measure();
    pos = new Array(n); groupHeads = [];
    if (state.arrange === "similarity") {
      // Settle the cloud onto the grid: scale it to the grid's shape, then give each partner
      // the free cell nearest its point, from the middle out, so the grid has no holes.
      const rows = Math.ceil(n / cols);
      const xs = Y.map((y) => y[0]), ys = Y.map((y) => y[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const tx = Y.map((y) => [((y[0] - x0) / (x1 - x0 || 1)) * (cols - 1), ((y[1] - y0) / (y1 - y0 || 1)) * (rows - 1)]);
      const cx = (cols - 1) / 2, cy = (rows - 1) / 2;
      const order = partners.map((_, i) => i).sort((a, b) => Math.hypot(tx[a][0] - cx, tx[a][1] - cy) - Math.hypot(tx[b][0] - cx, tx[b][1] - cy));
      const taken = new Set();
      for (const i of order) {
        let best = null, bd = Infinity;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          if (taken.has(r * cols + c)) continue;
          const d = (c - tx[i][0]) ** 2 + (r - tx[i][1]) ** 2;
          if (d < bd) { bd = d; best = [c, r]; }
        }
        taken.add(best[1] * cols + best[0]); pos[i] = best;
      }
      neighbourhoods(pos);
      return rows;
    }
    const key = state.arrange === "stage" ? (p) => p.status || "Inbound"
      : state.arrange === "type" ? (p) => (p.types && p.types.length ? p.types.slice().sort().join(" + ") : "No type yet")
      : (p) => { const l = loopsOf(p); return l.length ? M.loopById[l[0]].tab : "Not placed yet"; };
    const groups = new Map();
    partners.forEach((p, i) => { const k = key(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    let names = [...groups.keys()];
    if (state.arrange === "stage") names.sort((a, b) => STAGES.indexOf(a) - STAGES.indexOf(b));
    else names.sort((a, b) => (/^No|^Not/.test(a) - /^No|^Not/.test(b)) || groups.get(b).length - groups.get(a).length);
    let r = 0;
    for (const g of names) {
      const ids = groups.get(g).sort((a, b) => rank[a] - rank[b]);
      groupHeads.push({ label: g, row: r, count: ids.length, live: ids.filter((i) => partners[i].status === "Live").length });
      r += 0.5; // room for the head
      ids.forEach((i, x) => (pos[i] = [x % cols, r + Math.floor(x / cols)]));
      r += Math.ceil(ids.length / cols) + 0.35;
    }
    return r;
  }

  /* ---------- drawing ---------- */

  const grid = $("grid");
  const lines = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  lines.setAttribute("class", "atlas-lines"); lines.setAttribute("aria-hidden", "true");
  const labels = document.createElement("div"); labels.className = "atlas-labels"; labels.setAttribute("aria-hidden", "true");
  const cells = partners.map((p, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "atlas-cell"; b.dataset.i = i; b.tabIndex = -1;
    b.setAttribute("aria-label", `${p.name}, ${p.status}${p.types?.length ? ", " + p.types.join(" and ") : ""}`);
    b.style.setProperty("--d", `${(still ? 0 : Math.min(1.6, rank[i] / n * 1.3 + Math.random() * 0.2)).toFixed(2)}s`);
    grid.appendChild(b);
    return b;
  });
  const bordersSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  bordersSvg.setAttribute("class", "atlas-borders"); bordersSvg.setAttribute("aria-hidden", "true");
  const borders = document.createElementNS("http://www.w3.org/2000/svg", "path");
  bordersSvg.appendChild(borders);
  grid.append(bordersSvg, lines, labels);

  function paint() {
    cells.forEach((b, i) => {
      b.innerHTML = P.svg(partners[i], { size: cell - 10, colourBy: state.colour, label: false }) +
        `<span class="atlas-name">${esc(partners[i].name)}</span>`;
    });
  }

  function place() {
    const rows = layout();
    grid.style.setProperty("--cell", cell + "px");
    grid.style.width = cols * cell + "px";
    grid.style.height = Math.ceil(rows * cell) + "px";
    cells.forEach((b, i) => { b.style.transform = `translate(${pos[i][0] * cell}px, ${pos[i][1] * cell}px)`; });
    lines.setAttribute("viewBox", `0 0 ${cols * cell} ${Math.ceil(rows * cell)}`);
    lines.setAttribute("width", cols * cell); lines.setAttribute("height", Math.ceil(rows * cell));
    for (const a of ["viewBox", "width", "height"]) bordersSvg.setAttribute(a, lines.getAttribute(a));
    if (state.arrange === "similarity") {
      // Neighbourhood borders: an ink edge wherever two touching cells belong to different ones.
      const at = new Map(pos.map((q, i) => [q[0] + "," + q[1], i]));
      const segs = [];
      pos.forEach(([c, r], i) => {
        const right = at.get(c + 1 + "," + r), down = at.get(c + "," + (r + 1));
        if (right != null && region[right] !== region[i]) segs.push(`M${(c + 1) * cell} ${r * cell}v${cell}`);
        if (down != null && region[down] !== region[i]) segs.push(`M${c * cell} ${(r + 1) * cell}h${cell}`);
      });
      borders.setAttribute("d", segs.join(""));
      // Each neighbourhood's name sits on the member nearest its middle; names that would collide step down.
      const placed = [];
      labels.innerHTML = regions.filter((g) => g.members.length >= 3).map((g) => {
        const mx = g.members.reduce((s, i) => s + pos[i][0], 0) / g.members.length, my = g.members.reduce((s, i) => s + pos[i][1], 0) / g.members.length;
        const at_ = g.members.reduce((b, i) => (Math.hypot(pos[i][0] - mx, pos[i][1] - my) < Math.hypot(pos[b][0] - mx, pos[b][1] - my) ? i : b), g.members[0]);
        let x = (pos[at_][0] + 0.5) * cell, y = (pos[at_][1] + 0.5) * cell;
        while (placed.some(([px, py]) => Math.abs(px - x) < 190 && Math.abs(py - y) < 24)) y += 26;
        placed.push([x, y]);
        return `<span class="atlas-region" style="left:${x}px;top:${y}px">${esc(g.label)}<b>${g.members.length}${g.live ? ` · ${g.live} live` : " · none live"}</b></span>`;
      }).join("");
      // Keep every name inside the grid.
      const gw = cols * cell;
      labels.querySelectorAll(".atlas-region").forEach((el) => {
        const half = el.offsetWidth / 2, x = parseFloat(el.style.left);
        el.style.left = Math.max(half, Math.min(gw - half, x)) + "px";
      });
    } else {
      borders.setAttribute("d", "");
      labels.innerHTML = groupHeads.map((h) => `<span class="atlas-head" style="top:${h.row * cell}px">${esc(h.label)}<b>${h.count}${h.live && state.arrange !== "stage" ? ` · ${h.live} live` : ""}</b></span>`).join("");
    }
    links();
  }

  function links() {
    const focus = state.hover ?? state.sel;
    grid.classList.toggle("has-focus", focus != null);
    cells.forEach((b, i) => {
      const near = focus != null && (i === focus || neighbours[focus].includes(i));
      b.classList.toggle("is-near", near);
      b.classList.toggle("is-selected", i === state.sel);
    });
    if (focus == null) { lines.innerHTML = ""; return; }
    const c = (i) => [(pos[i][0] + 0.5) * cell, (pos[i][1] + 0.45) * cell];
    const [x0, y0] = c(focus);
    lines.innerHTML = neighbours[focus].map((j, k) => {
      const [x1, y1] = c(j), mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - Math.hypot(x1 - x0, y1 - y0) * 0.18;
      return `<path d="M${x0} ${y0} Q${mx} ${my} ${x1} ${y1}" style="--k:${k}" pathLength="1" stroke-width="${1 + sim[focus][j] * 3}"/>`;
    }).join("");
  }

  function filter() {
    const q = state.q.trim().toLowerCase();
    let hits = 0;
    cells.forEach((b, i) => {
      const p = partners[i];
      const hit = !q || [p.name, p.offer, p.ask, ...(p.types || []), ...(p.offers || []), ...M.itemsOf(p)].join(" ").toLowerCase().includes(q);
      b.classList.toggle("is-dim", !hit); if (hit) hits++;
    });
    grid.classList.toggle("is-filtering", !!q);
    $("q").setAttribute("aria-description", q ? `${hits} match` : "");
  }

  /* ---------- the side panel ---------- */

  function side() {
    const i = state.sel;
    if (i == null) {
      const unplaced = partners.filter((p) => !loopsOf(p).length).length;
      const quiet = regions.filter((g) => g.members.length >= 6 && !g.live).sort((a, b) => b.members.length - a.members.length);
      $("side").innerHTML = `<p class="side-eyebrow">The atlas</p><h2>${n} partners, ${regions.length} neighbourhoods</h2>
        <p>Hover anyone to see who they would talk to. Click to open them here; arrow keys walk the grid.</p>
        ${quiet.length ? `<h3>Busy, nobody live</h3><p class="muted">Neighbourhoods with a crowd and no live partner yet: the gaps to look at first.</p>
          <ul class="side-list">${quiet.map((g) => `<li><button type="button" class="linkish" data-region="${g.k}">${esc(g.label)}</button> <span class="muted">${g.members.length}</span></li>`).join("")}</ul>` : ""}
        <h3>Not placed on a flywheel</h3><p><b class="big">${unplaced}</b> <span class="muted">of ${n}. Their plates are empty. <a href="today.html#place">Place them on Today</a>.</span></p>`;
      return;
    }
    const p = partners[i];
    const near = neighbours[i];
    const steps = new Map();
    for (const j of near) for (const x of M.placements(partners[j])) if (x.status !== "declined") steps.set(x.step, (steps.get(x.step) || 0) + 1);
    const mine = new Set(M.placements(p).map((x) => x.step));
    const hint = [...steps].filter(([s]) => !mine.has(s)).sort((a, b) => b[1] - a[1])[0];
    const g = regions[region[i]];
    $("side").innerHTML = `<div class="side-face">${P.svg(p, { size: 132, colourBy: state.colour })}</div>
      <p class="side-eyebrow">${esc(p.status)}${p.types?.length ? " · " + esc(p.types.join(", ")) : ""}</p>
      <h2>${esc(p.name)}</h2>
      ${p.offer ? `<p>${esc(p.offer.length > 280 ? p.offer.slice(0, 278) + "…" : p.offer)}</p>` : `<p class="muted">No offer in the tracker yet.</p>`}
      ${p.ask ? `<p class="muted"><b>Asks:</b> ${esc(p.ask.length > 180 ? p.ask.slice(0, 178) + "…" : p.ask)}</p>` : ""}
      <h3>On the plate</h3>
      ${M.placements(p).length ? `<p>${M.placements(p).map((x) => `<span class="pill pill--${esc(x.status)}">${esc(M.stepById[x.step]?.label || x.step)}</span>`).join(" ")}</p>`
        : `<p class="muted">Not placed on a flywheel yet.${hint ? ` Their neighbours sit at <b>${esc(M.stepById[hint[0]].label)}</b> (${hint[1]} of ${near.length}) — <a href="today.html#place">place them on Today</a>.` : ""}</p>`}
      <h3>Neighbourhood</h3><p>${esc(g.label)} <span class="muted">· ${g.members.length} partners, ${g.live} live</span></p>
      <h3>Would sit next to</h3>
      ${near.length ? `<ul class="side-near">${near.map((j) => `<li><button type="button" class="near" data-i="${j}">${P.svg(partners[j], { size: 34, colourBy: state.colour, label: false })}
        <span><b>${esc(partners[j].name)}</b><span class="muted">${esc(partners[j].status)} · ${Math.round(sim[i][j] * 100)}% alike</span></span></button></li>`).join("")}</ul>`
        : `<p class="muted">Nobody close yet: the tracker says too little about them. An offer or a note would place them.</p>`}
      <p class="side-links">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">Open in Notion ↗</a>` : ""} <a href="pipeline.html">Pipeline</a></p>`;
  }

  function select(i, opts) {
    state.sel = i;
    links(); side();
    if (i != null) {
      cells.forEach((b, k) => (b.tabIndex = k === i ? 0 : -1));
      if (opts && opts.focus) cells[i].focus({ preventScroll: true });
      if (opts && opts.scroll) cells[i].scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
      history.replaceState(null, "", `#p=${encodeURIComponent(partners[i].id)}`);
    } else history.replaceState(null, "", location.pathname);
  }

  /* ---------- controls and events ---------- */

  $("arrange").innerHTML = ARRANGE.map(([id, label]) => `<button type="button" role="tab" class="tab" data-arrange="${id}" aria-selected="${id === state.arrange}">${label}</button>`).join("");
  $("arrange").addEventListener("click", (e) => {
    const b = e.target.closest("[data-arrange]"); if (!b) return;
    state.arrange = b.dataset.arrange;
    $("arrange").querySelectorAll("[data-arrange]").forEach((x) => x.setAttribute("aria-selected", x === b));
    place();
  });
  $("colour").addEventListener("change", (e) => { state.colour = e.target.value; paint(); side(); });
  $("q").addEventListener("input", (e) => { state.q = e.target.value; filter(); });
  $("names").addEventListener("change", (e) => grid.classList.toggle("show-names", e.target.checked));
  $("key").innerHTML = P.legend().map(([t, s, sub]) => `<figure>${s}<figcaption><b>${t}</b>${sub}</figcaption></figure>`).join("");

  grid.addEventListener("pointerover", (e) => { const b = e.target.closest(".atlas-cell"); state.hover = b ? +b.dataset.i : null; links(); });
  grid.addEventListener("pointerleave", () => { state.hover = null; links(); });
  grid.addEventListener("click", (e) => { const b = e.target.closest(".atlas-cell"); if (b) select(+b.dataset.i === state.sel ? null : +b.dataset.i); });
  grid.addEventListener("keydown", (e) => {
    const b = e.target.closest(".atlas-cell"); if (!b) return;
    const i = +b.dataset.i, [x, y] = pos[i];
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Escape") { select(null); return; }
    if (!d) return;
    e.preventDefault();
    let best = null, bd = Infinity;
    partners.forEach((_, j) => {
      const dx = pos[j][0] - x, dy = pos[j][1] - y;
      if (d[0] && Math.sign(dx) !== d[0]) return; if (d[1] && Math.sign(dy) !== d[1]) return;
      const dist = d[0] ? Math.abs(dx) + Math.abs(dy) * 3 : Math.abs(dy) + Math.abs(dx) * 3;
      if (dist < bd) { bd = dist; best = j; }
    });
    if (best != null) select(best, { focus: true });
  });
  grid.addEventListener("focusin", (e) => { const b = e.target.closest(".atlas-cell"); if (b) { state.hover = +b.dataset.i; links(); } });
  grid.addEventListener("focusout", () => { state.hover = null; links(); });
  $("side").addEventListener("click", (e) => {
    const near = e.target.closest("[data-i]"); if (near) { select(+near.dataset.i, { scroll: true }); return; }
    const reg = e.target.closest("[data-region]");
    if (reg) { const g = regions[+reg.dataset.region]; select(g.members.sort((a, b) => rank[a] - rank[b])[Math.floor(g.members.length / 2)], { scroll: true }); }
  });
  window.addEventListener("hashchange", fromHash);
  function fromHash() {
    const m = /p=([^&]+)/.exec(location.hash); if (!m) return;
    const i = partners.findIndex((p) => p.id === decodeURIComponent(m[1]));
    if (i >= 0) select(i, { scroll: true });
  }
  let resizeT; new ResizeObserver(() => { clearTimeout(resizeT); resizeT = setTimeout(() => { const old = cols; measure(); if (cols !== old) { paint(); place(); } }, 120); }).observe(grid.parentElement);

  $("bar").hidden = false; $("body").hidden = false;
  const placed = partners.filter((p) => loopsOf(p).length).length;
  $("lede").innerHTML = `${n} partners at the table, in ${regions.length} neighbourhoods. ${placed} have something on their plate — a place on a flywheel. Partners who say similar things sit side by side; hover one to see who they would talk to.`;
  cells[0].tabIndex = 0;
  paint(); place(); filter(); side();
  requestAnimationFrame(() => grid.classList.add("is-in"));
  fromHash();
})();
