// The story (index.html): the model pages as one scroll. The flywheel diagram stays pinned
// while the text moves past it; each passage ("beat") names a view of the diagram, and the
// one nearest the middle of the screen sets it. The diagram itself is drawn by app.js, which
// follows the URL hash, so a beat only has to set the hash. Clicking a step in the diagram
// scrolls to its beat. Then two plain chapters: the ways in, and where the work stands.
(function () {
  "use strict";

  const F = window.FLYWHEELS, W = window.WAYS_IN, R = window.ROADMAP_DATA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TONE = { commons: "coral", funder: "pink", alpha: "sky", compute: "lime" };

  /* ---------- beats: one per loop, one per step ---------- */

  const loops = [F.commons, ...F.loops];
  const nodeTitle = {};
  for (const l of loops) for (const n of l.nodes) nodeTitle[n.id] = n.title;
  const beats = [];
  loops.forEach((l, li) => {
    const joins = l.attach ? `It leaves the commons flywheel at ${nodeTitle[l.attach.from]} and rejoins it at ${nodeTitle[l.attach.to]}.` : "";
    beats.push({ go: l.id, loop: l.id, head: true, kicker: `Chapter ${li + 1}`, title: l.title, sub: l.tagline, text: [...(l.about || []).slice(0, 2), joins].filter(Boolean), principles: l.principles });
    l.nodes.forEach((n, i) => beats.push({ go: `${l.id}/${n.id}`, loop: l.id, kicker: `${l.tab} · step ${i + 1} of ${l.nodes.length}`, title: n.title, sub: (n.sub || []).join(" "), text: n.about || [], links: n.links }));
  });
  beats.push({ go: "all", loop: "all", head: true, kicker: "All together", title: "Four wheels, one commons", sub: "Each outer loop feeds the one in the middle",
    text: ["Funders bring capital in at Map and hand it on at Invite. Alpha takes what is showcased to real users and sends what they learn back to the Map. Compute donors turn a showcase into served capacity, and that capacity goes back to the builders.", "No loop works alone. The commons flywheel is the only one that touches all the others."] });

  $("beats").innerHTML = beats.map((b, i) => `<article class="beat${b.head ? " beat--head" : ""} beat--${TONE[b.loop] || "ink"}" data-go="${esc(b.go)}" data-i="${i}" id="beat-${esc(b.go.replace("/", "-"))}">
      <p class="beat-kicker">${esc(b.kicker)}</p>
      <h2>${esc(b.title)}</h2>
      ${b.sub ? `<p class="beat-sub">${esc(b.sub)}</p>` : ""}
      ${b.text.map((t) => `<p>${esc(t)}</p>`).join("")}
      ${b.principles ? `<ul class="beat-list">${b.principles.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
      ${(b.links || []).map((l) => `<p><a class="beat-link" href="${esc(l.href)}">${esc(l.text)} →</a></p>`).join("")}
    </article>`).join("");

  const els = [...document.querySelectorAll(".beat")];
  let active = -1, quiet = 0;

  function setHash(go) {
    const hash = "#" + go;
    if (location.hash === hash) return;
    history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  function pick() {
    const line = innerHeight * 0.46;
    const story = $("wheels").getBoundingClientRect();
    if (story.bottom < line || story.top > innerHeight) return; // the wheels are off screen
    let best = 0, dist = Infinity;
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = r.top <= line && r.bottom >= line ? 0 : Math.min(Math.abs(r.top - line), Math.abs(r.bottom - line));
      if (d < dist) { dist = d; best = i; }
    });
    if (best === active) return;
    active = best;
    els.forEach((el, i) => el.classList.toggle("is-active", i === best));
    if (Date.now() > quiet) setHash(beats[best].go);
    markToc();
  }
  let raf = 0;
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; pick(); markToc(); }); };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);

  // A click in the diagram or on a tab changes the hash through app.js: go to that beat.
  function toBeat(go, smooth) {
    const i = beats.findIndex((b) => b.go === go);
    if (i < 0) return;
    quiet = Date.now() + 900;
    const r = els[i].getBoundingClientRect();
    scrollTo({ top: scrollY + r.top - innerHeight * 0.3, behavior: smooth ? "smooth" : "auto" });
  }
  addEventListener("hashchange", () => {
    const go = decodeURIComponent(location.hash.slice(1).split("?")[0]);
    if (active >= 0 && beats[active].go === go) return;
    if (document.getElementById(go)) return; // a chapter anchor, the browser handles it
    toBeat(go, true);
  });

  /* ---------- the camera: frame whichever loops are showing ---------- */

  const svg = $("diagram");
  let cam = null, camRaf = 0;
  function frame(smooth) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    svg.querySelectorAll(".node, .edge, .hub-card, .loop-label").forEach((g) => {
      if (g.closest(".loop-part:not(.is-visible)")) return;
      const b = g.getBBox(); if (!b.width) return;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
    });
    if (!isFinite(x0)) return;
    const pad = 28, to = [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2];
    const from = cam || svg.getAttribute("viewBox").split(/\s+/).map(Number);
    cancelAnimationFrame(camRaf);
    if (!smooth || matchMedia("(prefers-reduced-motion: reduce)").matches) { cam = to; svg.setAttribute("viewBox", to.join(" ")); return; }
    const t0 = performance.now(), ease = (t) => 1 - Math.pow(1 - t, 3);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 650), k = ease(t);
      cam = from.map((v, i) => v + (to[i] - v) * k);
      svg.setAttribute("viewBox", cam.map((v) => v.toFixed(1)).join(" "));
      if (t < 1) camRaf = requestAnimationFrame(step);
    };
    camRaf = requestAnimationFrame(step);
  }
  addEventListener("hashchange", () => frame(true));
  frame(false);

  /* ---------- chapters list in the hero ---------- */

  const chapters = [...loops.map((l) => ({ id: `beat-${l.id}`, name: l.tab, tone: TONE[l.id] })), { id: "ways-in", name: "Ways in", tone: "ink" }, { id: "proof", name: "Where it stands", tone: "ink" }];
  $("toc").innerHTML = chapters.map((c, i) => `<li><a href="#${c.id}" data-id="${c.id}" class="toc--${c.tone}"><span>${i + 1}</span>${esc(c.name)}</a></li>`).join("");
  $("toc").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a) return;
    e.preventDefault();
    quiet = Date.now() + 900;
    const r = document.getElementById(a.dataset.id).getBoundingClientRect();
    scrollTo({ top: scrollY + r.top - (a.dataset.id.startsWith("beat-") ? innerHeight * 0.3 : 24), behavior: "smooth" });
  });
  function markToc() {
    let cur = null;
    for (const c of chapters) if (document.getElementById(c.id).getBoundingClientRect().top < innerHeight * 0.6) cur = c.id;
    $("toc").querySelectorAll("a").forEach((a) => a.classList.toggle("is-current", a.dataset.id === cur));
  }

  /* ---------- ways in ---------- */

  const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  $("ways-h").textContent = `${WORDS[W.paths.length] || W.paths.length} ways in`;
  $("ways-lede").textContent = W.lede;
  const stepName = (ref) => { const [loop, node] = ref.split("/"); return { loop, name: nodeTitle[node] || node, ref }; };
  $("ways").innerHTML = W.paths.map((p) => `<article class="way${p.proposed ? " way--proposed" : ""}">
      <p class="way-no">${String(p.n).padStart(2, "0")}<span>${p.setup === "self" ? "Self-serve" : "Through us"}${p.proposed ? " · proposed" : ""}</span></p>
      <h3>${esc(p.name)}</h3>
      <p class="way-action">${esc(p.action)}</p>
      <p class="way-who">${esc(p.who)}</p>
      <p class="way-back"><b>They get back</b> ${esc(p.back)}</p>
      <p class="way-steps">${p.enters.map(stepName).map((s) => `<a class="way-step way-step--${TONE[s.loop]}" href="#${esc(s.ref)}">${esc(s.name)}</a>`).join("")}</p>
      <a class="beat-link" href="ways-in.html#${encodeURIComponent(p.id)}">See the mock-up →</a>
    </article>`).join("");
  $("ways").addEventListener("click", (e) => {
    const a = e.target.closest(".way-step"); if (!a) return;
    e.preventDefault(); toBeat(a.getAttribute("href").slice(1), true);
  });

  /* ---------- where it stands ---------- */

  const items = (R && R.items) || [];
  const n = (s) => items.filter((i) => i.status === s).length;
  const asks = items.filter((i) => i.looking_for_partner).length;
  const cards = [
    items.length ? { big: `${n("live")} of ${items.length}`, label: "roadmap items live", text: `${n("building")} more are being built, and ${asks} are looking for a partner. Each item is set against what the closed products ship.`, href: "roadmap.html", link: "Open the roadmap" } : null,
    { big: "5 steps", label: "tested on open data", text: "An experiment runs each step of the commons flywheel on ecosyste.ms data about software packages, and shows where the wheel turns and where it stalls.", href: "demos/ecosystems/demo.html", link: "Run the experiment" },
    { big: String(W.paths.length), label: "product mock-ups", text: "One for each way in: the page, badge or card a partner would actually meet on aipotluck.org, currentai.org or in Alpha.", href: "demos.html", link: "See all the demos" },
  ].filter(Boolean);
  $("proof-cards").innerHTML = cards.map((c) => `<a class="proof-card" href="${c.href}"><span class="proof-big">${esc(c.big)}</span><span class="proof-label">${esc(c.label)}</span><span class="proof-text">${esc(c.text)}</span><span class="beat-link">${esc(c.link)} →</span></a>`).join("");

  // Arriving with a hash: go there. Otherwise start on the first beat.
  const first = decodeURIComponent(location.hash.slice(1));
  if (first && beats.some((b) => b.go === first)) requestAnimationFrame(() => toBeat(first, false));
  pick(); markToc();
})();
