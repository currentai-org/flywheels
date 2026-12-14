// The nav on every page, in two groups. "The model" explains the strategy and is
// public. "Partners" is the working tool: it reads partner data from this machine,
// so on the public site those pages only say how to set it up.
(function () {
  "use strict";
  const GROUPS = [
    { label: "The model", pages: [["index.html", "Flywheels"], ["ways-in.html", "Ways in"], ["demos.html", "Demos"], ["roadmap.html", "Roadmap"]] },
    { label: "Partners", pages: [["today.html", "Today"], ["pipeline.html", "Pipeline"], ["potluck.html", "Grid"], ["movement.html", "Movement"]] },
  ];
  const nav = document.querySelector("nav.brand");
  if (!nav) return;
  const here = location.pathname.split("/").pop() || "index.html";
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  nav.classList.add("nav");
  nav.innerHTML = `<span class="nav-org">Current AI</span>` + GROUPS.map((g) =>
    `<span class="nav-group"><span class="nav-label">${esc(g.label)}</span>${g.pages.map(([href, name]) =>
      href === here ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${href}">${esc(name)}</a>`).join("")}</span>`).join("");
})();
