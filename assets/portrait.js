// Portraits: a small generated figure for each partner, drawn from what the tracker says
// about them. Never a photo, never a logo, and never a likeness: faces and hair come in the
// pattern-sheet colours, not skin tones, so a figure makes no claim about what a real
// person or organization looks like. Every part means something:
//
//   ground    who they are: the contributor type's tone (Builder sky, Connector coral,
//             Funder pink; two types split the ground). No type: plain paper. The ground is
//             never covered, so the role reads at every stage.
//   presence  how far along: the person appears as the partner does. Inbound is a dashed
//             ghost on a pale ground, Radar is half there, Developing and Confirmed are fully
//             drawn in colour, and Live adds a hard frame and a lime halo. Deferred is faded.
//   dish      what they bring to the potluck: the plate they hold carries one piece per
//             flywheel placement, in that flywheel's colour (commons coral, funders pink,
//             Alpha sky, compute lime). An empty plate: not placed yet.
//   the rest  (face colour, hair, hat, build) is seeded from the name, so a partner keeps
//             the same face everywhere it appears, and neighbours do not look alike.
//
// Portrait.svg(partner, { size, colourBy, label }) returns an <svg> string; Portrait.legend() the key.
(function () {
  "use strict";

  const TYPE_TONE = { Builder: "sky", Connector: "coral", Funder: "pink" };
  const LOOP_TONE = { commons: "coral", funder: "pink", alpha: "sky", compute: "lime" };
  const STAGE_TONE = { Inbound: "paper", Radar: "sky", Developing: "pink", Confirmed: "coral", Live: "coral", Deferred: "paper" };
  const STAGE_LEVEL = { Inbound: 0, Radar: 1, Developing: 2, Confirmed: 3, Live: 4, Deferred: 1 };
  // Faces and hair use the AI Potluck palette on purpose. Skin tones drawn at random beside
  // a real name would read as a description of that person, and be wrong.
  const FACE = ["#ffffff", "#c7e907", "#ffa3ff", "#b7cacc", "#fbc7bf", "#f7f6f6", "#e3f48a"];
  const HAIR = ["#142e3e", "#435865", "#ff6452", "#c04841", "#272726", "#8d8f93", "#0b252f", "#5f727c"];

  function seed(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(s) { let x = seed(s) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; }
  const f = (n) => Math.round(n * 10) / 10;
  const oct = (cx, cy, r, cut = 0.42) => {
    const c = r * cut;
    return [[cx - r + c, cy - r], [cx + r - c, cy - r], [cx + r, cy - r + c], [cx + r, cy + r - c], [cx + r - c, cy + r], [cx - r + c, cy + r], [cx - r, cy + r - c], [cx - r, cy - r + c]]
      .map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
  };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function loopsOf(p) {
    const M = window.PartnerModel;
    if (!M || !p.enrichment) return [];
    return M.placements(p).filter((x) => x.status !== "declined").map((x) => (M.stepById[x.step] || {}).loop).filter(Boolean);
  }

  function grounds(p, colourBy) {
    if (colourBy === "stage") return [STAGE_TONE[p.status] || "paper"];
    if (colourBy === "flywheel") { const l = [...new Set(loopsOf(p))]; return l.length ? l.slice(0, 2).map((x) => LOOP_TONE[x]) : ["paper"]; }
    const t = (p.types || []).map((x) => TYPE_TONE[x]).filter(Boolean);
    return t.length ? t.slice(0, 2) : ["paper"];
  }

  function svg(p, opts) {
    opts = opts || {};
    const size = opts.size || 96;
    const r = rng(p.id || p.name);
    const tones = grounds(p, opts.colourBy || "type");
    const level = STAGE_LEVEL[p.status] ?? 0;
    const faded = p.status === "Deferred";
    const ghost = level === 0;
    const loops = loopsOf(p);
    const skin = FACE[Math.floor(r() * FACE.length)];
    const hair = HAIR[Math.floor(r() * HAIR.length)];
    const hairStyle = Math.floor(r() * 5);
    const headR = 13 + r() * 3;
    const headY = 38 + r() * 4;
    const shoulder = 25 + r() * 7;
    const shirtInk = r() < 0.55;
    const parts = [`<rect width="100" height="100" class="pt-base"/>`];
    const fig = [];

    // Ground: the role. One tone, or two split on the diagonal.
    if (tones[1] && tones[1] !== tones[0]) {
      parts.push(`<path d="M0 0 L100 0 L0 100 Z" class="pt-g pt-${tones[0]}"/><path d="M100 0 L100 100 L0 100 Z" class="pt-g pt-${tones[1]}"/>`);
    } else parts.push(`<rect width="100" height="100" class="pt-g pt-${tones[0]}"/>`);

    // Live wears a halo.
    if (level === 4) parts.push(`<polygon class="pt-halo" points="${oct(50, headY, headR + 8, 0.42)}"/>`);

    const bTop = headY + headR + 4;
    const bodyD = `M${f(50 - shoulder)} 100 L${f(50 - shoulder)} ${f(bTop + 14)} Q${f(50 - shoulder)} ${f(bTop)} ${f(50 - shoulder + 12)} ${f(bTop)} L${f(50 + shoulder - 12)} ${f(bTop)} Q${f(50 + shoulder)} ${f(bTop)} ${f(50 + shoulder)} ${f(bTop + 14)} L${f(50 + shoulder)} 100 Z`;
    const eyeY = headY + 1, eyeDx = 4.5 + r() * 1.5;
    const eyes = `<rect x="${f(50 - eyeDx - 1.1)}" y="${f(eyeY - 1.1)}" width="2.2" height="2.2" class="pt-face"/><rect x="${f(50 + eyeDx - 1.1)}" y="${f(eyeY - 1.1)}" width="2.2" height="2.2" class="pt-face"/>`;
    const mouth = r() < 0.6 ? `<rect x="47.5" y="${f(eyeY + 5.5)}" width="5" height="1.4" class="pt-face"/>` : "";

    if (ghost) {
      // Inbound: not here yet. An outline of the person they will be.
      fig.push(`<path class="pt-ghost" d="${bodyD}"/><polygon class="pt-ghost" points="${oct(50, headY, headR, 0.36)}"/>${eyes}`);
    } else {
      fig.push(`<path class="${shirtInk ? "pt-ink" : "pt-shirt"}" d="${bodyD}"/>`);
      fig.push(`<rect x="45.5" y="${f(headY + headR - 3)}" width="9" height="9" fill="${skin}" class="pt-head"/>`);
      fig.push(`<polygon points="${oct(50, headY, headR, 0.36)}" fill="${skin}" class="pt-head"/>`);
      const hy = headY, hr = headR;
      if (hairStyle === 0) fig.push(`<path d="M${f(50 - hr)} ${f(hy - 2)} Q${f(50 - hr)} ${f(hy - hr - 3)} 50 ${f(hy - hr - 3)} Q${f(50 + hr)} ${f(hy - hr - 3)} ${f(50 + hr)} ${f(hy - 2)} L${f(50 + hr - 3)} ${f(hy - 6)} Q50 ${f(hy - hr + 2)} ${f(50 - hr + 3)} ${f(hy - 6)} Z" fill="${hair}"/>`);
      else if (hairStyle === 1) fig.push(`<polygon points="${oct(50, hy - hr - 3, 6.5, 0.45)}" fill="${hair}"/><path d="M${f(50 - hr)} ${f(hy - 3)} Q50 ${f(hy - hr - 6)} ${f(50 + hr)} ${f(hy - 3)} L${f(50 + hr)} ${f(hy - 7)} Q50 ${f(hy - hr - 1)} ${f(50 - hr)} ${f(hy - 7)} Z" fill="${hair}"/>`);
      else if (hairStyle === 2) fig.push(`<rect x="${f(50 - hr - 1)}" y="${f(hy - hr - 2)}" width="${f(hr * 2 + 2)}" height="${f(hr * 0.75)}" rx="2" class="pt-cap pt-${tones[0] === "sky" ? "coral" : tones[0] === "coral" ? "lime" : "sky"}"/><rect x="${f(50 - hr - 1)}" y="${f(hy - hr * 0.35)}" width="${f(hr + 8)}" height="2.4" class="pt-ink"/>`);
      else if (hairStyle === 3) fig.push(`<path d="M${f(50 - hr)} ${f(hy)} Q${f(50 - hr - 1)} ${f(hy - hr - 4)} 52 ${f(hy - hr - 2)} Q${f(50 + hr + 2)} ${f(hy - hr)} ${f(50 + hr)} ${f(hy - 1)} L53 ${f(hy - hr + 4)} Z" fill="${hair}"/>`);
      fig.push(eyes + mouth);
    }

    // The dish they bring, held at the chest. A ghost only holds one once it is placed.
    if (!ghost || loops.length) {
      const dishY = Math.min(88, bTop + 20);
      if (!ghost) fig.push(`<rect x="32" y="${f(dishY - 1)}" width="8" height="6" rx="2" fill="${skin}" class="pt-head"/><rect x="60" y="${f(dishY - 1)}" width="8" height="6" rx="2" fill="${skin}" class="pt-head"/>`);
      fig.push(`<path class="pt-plate" d="M30 ${f(dishY)} L70 ${f(dishY)} L65 ${f(dishY + 7)} L35 ${f(dishY + 7)} Z"/>`);
      const pieces = loops.slice(0, 5);
      pieces.forEach((l, i) => {
        const x = 50 + (i - (pieces.length - 1) / 2) * 8.5;
        fig.push(`<polygon class="pt-food pt-${LOOP_TONE[l]}" points="${oct(x, dishY - 4.6, 4.8, 0.45)}"/>`);
      });
    }
    parts.push(`<g class="pt-figure">${fig.join("")}</g>`);

    // Live is framed.
    if (level === 4) parts.push(`<rect class="pt-frame" x="2.5" y="2.5" width="95" height="95"/>`);

    const label = opts.label === false ? "" : `<title>${esc(p.name)}</title>`;
    return `<svg class="portrait portrait--l${level}${faded ? " portrait--faded" : ""}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="${opts.label === false ? "true" : "false"}" focusable="false">${label}${parts.join("")}</svg>`;
  }

  // The key: one specimen per meaning, in three groups.
  function legend() {
    const M = window.PartnerModel;
    const steps = { commons: "build", funder: "match", alpha: "pilot", compute: "pledge" };
    const mk = (id, status, types, loops) => {
      const fake = { id, name: "", status, types, enrichment: { placements: M ? loops.map((l) => ({ step: steps[l], status: "active" })) : [] } };
      return svg(fake, { size: 56, label: false });
    };
    return [
      ["Builder", mk("k1", "Developing", ["Builder"], []), "The ground is the role: sky"],
      ["Connector", mk("k2", "Developing", ["Connector"], []), "Coral"],
      ["Funder", mk("k3", "Developing", ["Funder"], []), "Pink"],
      ["Two roles", mk("k4", "Developing", ["Funder", "Builder"], []), "The ground splits"],
      ["Inbound", mk("k5", "Inbound", ["Builder"], []), "The person appears with the stage: a ghost"],
      ["Radar", mk("k5", "Radar", ["Builder"], []), "Half there"],
      ["Developing", mk("k5", "Developing", ["Builder"], []), "Fully drawn"],
      ["Live", mk("k5", "Live", ["Builder"], ["commons", "alpha"]), "A frame and a halo, the role still showing"],
      ["On the plate", mk("k6", "Developing", ["Connector"], ["commons", "funder", "compute"]), "One piece per flywheel placement, in its colour"],
    ];
  }

  window.Portrait = { svg, legend, TYPE_TONE, LOOP_TONE };
})();
