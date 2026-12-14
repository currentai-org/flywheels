// The nav on every page, in two groups. "The model" explains the strategy and is
// public. "Partners" is the working tool: it reads partner data from this machine,
// so on the public site those pages only say how to set it up.
//
// Also on every page: the masthead's live pattern field (potluck-field.js), a light /
// dark / system switch remembered on this machine, and a ⌘K finder for pages and partners.
(function () {
  "use strict";
  const GROUPS = [
    { label: "The model", pages: [["index.html", "Flywheels"], ["roadmap.html", "Roadmap"]] },
    { label: "Partners", pages: [["today.html", "Today"], ["pipeline.html", "Pipeline"], ["atlas.html", "Atlas"], ["weave.html", "Weave"], ["movement.html", "Movement"]] },
  ];
  // Pages the story links out to. They stay out of the nav, but the finder knows them.
  const DEEPER = [["flywheels.html", "Flywheel explorer"], ["ways-in.html", "Ways in"], ["demos.html", "Demos"]];
  const MODE_KEY = "flywheels.mode";
  const MODES = ["system", "light", "dark"];
  const root = document.documentElement;
  const saved = (() => { try { return localStorage.getItem(MODE_KEY); } catch { return null; } })();
  if (saved === "light" || saved === "dark") root.dataset.mode = saved;

  const nav = document.querySelector("nav.brand");
  if (!nav) return;
  const here = location.pathname.split("/").pop() || "index.html";
  const deep = DEEPER.find(([href]) => href === here);
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  nav.classList.add("nav");
  nav.innerHTML = `<span class="nav-org">Current AI</span>` + GROUPS.map((g) =>
    `<span class="nav-group"><span class="nav-label">${esc(g.label)}</span>${g.pages.map(([href, name]) =>
      href === here ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${href}">${esc(name)}</a>`).join("")}${
      deep && g.label === "The model" ? `<span aria-current="page">${esc(deep[1])}</span>` : ""}</span>`).join("") +
    `<span class="nav-tools">
      <button type="button" class="nav-tool" id="find-open" aria-label="Find a page or partner">Find <kbd>${mac ? "⌘" : "Ctrl "}K</kbd></button>
      <button type="button" class="nav-tool" id="mode" aria-label="Colour mode"></button>
    </span>`;

  /* ---------- light / dark / system ---------- */

  const modeBtn = document.getElementById("mode");
  function showMode() {
    const m = root.dataset.mode || "system";
    modeBtn.textContent = m === "system" ? "◐ Auto" : m === "light" ? "○ Light" : "● Dark";
    modeBtn.setAttribute("aria-label", `Colour mode: ${m}. Click to change.`);
  }
  modeBtn.addEventListener("click", () => {
    const next = MODES[(MODES.indexOf(root.dataset.mode || "system") + 1) % MODES.length];
    if (next === "system") delete root.dataset.mode; else root.dataset.mode = next;
    try { next === "system" ? localStorage.removeItem(MODE_KEY) : localStorage.setItem(MODE_KEY, next); } catch {}
    showMode();
    window.dispatchEvent(new CustomEvent("modechange"));
  });
  showMode();

  /* ---------- the masthead's pattern field ---------- */

  const head = nav.closest(".masthead");
  const here_ = document.currentScript && document.currentScript.src;
  const base = here_ ? here_.slice(0, here_.lastIndexOf("/") + 1) : "assets/";
  function load(src, done) { const s = document.createElement("script"); s.src = base + src; s.onload = done; document.head.appendChild(s); }
  if (head) {
    const field = document.createElement("div");
    field.className = "masthead-field";
    head.prepend(field);
    load("potluck-field.js", () => window.PotluckField && window.PotluckField.mount(field, { pointerTarget: head }));
  }

  /* ---------- ⌘K finder ---------- */

  let finder = null;
  function openFinder() {
    if (!finder) finder = buildFinder();
    finder.open();
  }
  document.getElementById("find-open").addEventListener("click", openFinder);
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openFinder(); }
    else if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); openFinder(); }
  });

  function buildFinder() {
    const el = document.createElement("div");
    el.className = "finder"; el.hidden = true;
    el.innerHTML = `<div class="finder-box" role="dialog" aria-modal="true" aria-label="Find">
      <input class="finder-input" type="text" placeholder="Find a page or partner…" aria-label="Find a page or partner" role="combobox" aria-expanded="true" aria-controls="finder-list" autocomplete="off">
      <ul class="finder-list" id="finder-list" role="listbox"></ul>
      <p class="finder-hint">↑ ↓ to move · Enter to open · Esc to close${window.PartnerModel && window.PartnerModel.available ? "" : " · partners show on the Partners pages"}</p></div>`;
    document.body.appendChild(el);
    const input = el.querySelector("input"), list = el.querySelector("ul");
    const pages = [...GROUPS.flatMap((g) => g.pages.map(([href, name]) => ({ kind: g.label, name, href }))), ...DEEPER.map(([href, name]) => ({ kind: "The model", name, href }))];
    const M = window.PartnerModel;
    const partners = M && M.available ? M.partners.map((p) => ({ kind: p.status || "Partner", name: p.name, href: `atlas.html#p=${encodeURIComponent(p.id)}`, p })) : [];
    let shown = [], sel = 0, lastFocus = null;

    function render() {
      const q = input.value.trim().toLowerCase();
      const score = (x) => { const n = x.name.toLowerCase(); return !q ? 1 : n.startsWith(q) ? 3 : n.includes(q) ? 2 : 0; };
      shown = [...pages, ...partners].map((x) => [score(x), x]).filter(([s]) => s > 0)
        .sort((a, b) => b[0] - a[0]).slice(0, q ? 40 : 12).map(([, x]) => x);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.innerHTML = shown.map((x, i) => `<li class="finder-item" role="option" id="fi-${i}" aria-selected="${i === sel}" data-i="${i}">
        ${x.p && window.Portrait ? `<span class="finder-face">${window.Portrait.svg(x.p, { size: 28 })}</span>` : ""}
        <span>${esc(x.name)}</span><span class="finder-kind">${esc(x.kind)}</span></li>`).join("") ||
        `<li class="finder-item"><span>Nothing matches</span></li>`;
      input.setAttribute("aria-activedescendant", shown.length ? `fi-${sel}` : "");
      const cur = list.querySelector('[aria-selected="true"]'); if (cur) cur.scrollIntoView({ block: "nearest" });
    }
    function go(i) {
      const x = shown[i]; if (!x) return;
      const [path, hash] = x.href.split("#");
      close();
      if (path === here && hash) { location.hash = hash; window.dispatchEvent(new HashChangeEvent("hashchange")); }
      else location.href = x.href;
    }
    function close() { el.hidden = true; if (lastFocus) lastFocus.focus(); }
    input.addEventListener("input", () => { sel = 0; render(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); render(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
      else if (e.key === "Enter") { e.preventDefault(); go(sel); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab") e.preventDefault();
    });
    list.addEventListener("click", (e) => { const li = e.target.closest("[data-i]"); if (li) go(+li.dataset.i); });
    el.addEventListener("mousedown", (e) => { if (e.target === el) close(); });
    return { open() { lastFocus = document.activeElement; el.hidden = false; input.value = ""; sel = 0; render(); input.focus(); } };
  }
})();
