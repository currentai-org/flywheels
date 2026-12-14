// Portraits: a small generated figure for each partner, drawn from what the tracker says
// about them. Never a photo, never a logo, and never a likeness: faces come in the
// pattern-sheet colours, not skin tones, so a figure makes no claim about what a real
// person or organization looks like. Every part means something:
//
//   ground   who they are: the contributor type's tone (Builder sky, Connector coral,
//            Funder pink; two types split the ground). No type: plain paper.
//   pattern  how far along: Inbound plain, Radar a few dots, Developing the dot sheet,
//            Live the tile sheet (the AI Potluck pattern motifs). Deferred is faded.
//   dish     what they bring to the potluck: the plate they hold is filled in the colour of
//            the flywheel they are placed on (commons coral, funders pink, Alpha sky,
//            compute lime), one piece per placement. An empty plate: not placed yet.
//   halo     Live partners wear one.
//   the rest (face colour, hair, build) is seeded from the name, so a partner keeps the
//            same face everywhere it appears, and no two neighbours look alike by accident.
//
// Portrait.svg(partner, { size, colourBy }) returns an <svg> string; Portrait.legend() the key.
(function () {
  "use strict";

  const TYPE_TONE = { Builder: "sky", Connector: "coral", Funder: "pink" };
  const LOOP_TONE = { commons: "coral", funder: "pink", alpha: "sky", compute: "lime" };
  const STAGE_TONE = { Inbound: "paper", Radar: "sky", Developing: "pink", Confirmed: "coral", Live: "coral", Deferred: "paper" };
  const STAGE_LEVEL = { Inbound: 0, Radar: 1, Developing: 2, Confirmed: 2, Live: 3, Deferred: 0 };
  // Faces and hair use the AI Potluck palette on purpose. Skin tones or dress drawn at random
  // beside a real name would read as a description of that person, and be wrong.
  const FACE = ["#ffffff", "#c7e907", "#ffa3ff", "#b7cacc", "#fbc7bf", "#f7f6f6", "#e3f48a"];
  const HAIR = ["#142e3e", "#435865", "#ff6452", "#c04841", "#272726", "#8d8f93", "#0b252f", "#5f727c"];

  function seed(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(s) { let x = seed(s) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; }
  const oct = (cx, cy, r, cut = 0.42) => {
    const c = r * cut;
    return `${cx - r + c},${cy - r} ${cx + r - c},${cy - r} ${cx + r},${cy - r + c} ${cx + r},${cy + r - c} ${cx + r - c},${cy + r} ${cx - r + c},${cy + r} ${cx - r},${cy + r - c} ${cx - r},${cy - r + c}`;
  };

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
    const loops = loopsOf(p);
    const skin = FACE[Math.floor(r() * FACE.length)];
    const hair = HAIR[Math.floor(r() * HAIR.length)];
    const hairStyle = Math.floor(r() * 5);
    const headR = 13 + r() * 3;
    const headY = 40 + r() * 4;
    const shoulder = 25 + r() * 7;
    const shirtInk = r() < 0.55;
    const parts = [];

    // Ground: one tone, or two split on the diagonal.
    if (tones[1] && tones[1] !== tones[0]) {
      parts.push(`<path d="M0 0 L100 0 L0 100 Z" class="pt-g pt-${tones[0]}"/><path d="M100 0 L100 100 L0 100 Z" class="pt-g pt-${tones[1]}"/>`);
    } else parts.push(`<rect width="100" height="100" class="pt-g pt-${tones[0]}"/>`);

    // Pattern: how far along.
    if (level === 1) for (const [x, y] of [[14, 14], [86, 14], [14, 86 - 60], [86, 30]]) parts.push(`<polygon class="pt-motif" points="${oct(x, y, 2.6)}"/>`);
    if (level >= 2) {
      const step = level === 3 ? 12.5 : 10, rr = level === 3 ? 5.2 : 1.9;
      for (let y = step / 2; y < 100; y += step) for (let x = step / 2; x < 100; x += step) {
        if (Math.hypot(x - 50, y - 62) < 36) continue; // keep the figure clear
        parts.push(`<polygon class="pt-motif${level === 3 ? " pt-motif--tile" : ""}" points="${oct(x, y, rr)}"/>`);
      }
    }

    // Halo: Live.
    if (level === 3) parts.push(`<polygon class="pt-halo" points="${oct(50, headY, headR + 7, 0.42)}"/>`);

    // Body.
    const bTop = headY + headR + 4;
    parts.push(`<path class="${shirtInk ? "pt-ink" : "pt-shirt"}" d="M${50 - shoulder} 100 L${50 - shoulder} ${bTop + 14} Q${50 - shoulder} ${bTop} ${50 - shoulder + 12} ${bTop} L${50 + shoulder - 12} ${bTop} Q${50 + shoulder} ${bTop} ${50 + shoulder} ${bTop + 14} L${50 + shoulder} 100 Z"/>`);
    // Neck and head.
    parts.push(`<rect x="45.5" y="${headY + headR - 3}" width="9" height="9" fill="${skin}" class="pt-head"/>`);
    parts.push(`<polygon points="${oct(50, headY, headR, 0.36)}" fill="${skin}" class="pt-head"/>`);
    // Hair on top.
    if (hairStyle === 0) parts.push(`<path d="M${50 - headR} ${headY - 2} Q${50 - headR} ${headY - headR - 3} 50 ${headY - headR - 3} Q${50 + headR} ${headY - headR - 3} ${50 + headR} ${headY - 2} L${50 + headR - 3} ${headY - 6} Q50 ${headY - headR + 2} ${50 - headR + 3} ${headY - 6} Z" fill="${hair}"/>`);
    else if (hairStyle === 1) parts.push(`<polygon points="${oct(50, headY - headR - 3, 6.5, 0.45)}" fill="${hair}"/><path d="M${50 - headR} ${headY - 3} Q50 ${headY - headR - 6} ${50 + headR} ${headY - 3} L${50 + headR} ${headY - 7} Q50 ${headY - headR - 1} ${50 - headR} ${headY - 7} Z" fill="${hair}"/>`);
    else if (hairStyle === 2) parts.push(`<rect x="${50 - headR - 1}" y="${headY - headR - 2}" width="${headR * 2 + 2}" height="${headR * 0.75}" rx="2" class="pt-cap pt-${tones[0] === "paper" ? "coral" : tones[0]}"/><rect x="${50 - headR - 1}" y="${headY - headR * 0.35}" width="${headR + 8}" height="2.4" class="pt-ink"/>`);
    else if (hairStyle === 3) parts.push(`<path d="M${50 - headR} ${headY} Q${50 - headR - 1} ${headY - headR - 4} ${50 + 2} ${headY - headR - 2} Q${50 + headR + 2} ${headY - headR} ${50 + headR} ${headY - 1} L${50 + 3} ${headY - headR + 4} Z" fill="${hair}"/>`);
    // hairStyle 4: none.
    // Face: two eyes, a quiet mouth.
    const eyeY = headY + 1, eyeDx = 4.5 + r() * 1.5;
    parts.push(`<rect x="${50 - eyeDx - 1.1}" y="${eyeY - 1.1}" width="2.2" height="2.2" class="pt-face"/><rect x="${50 + eyeDx - 1.1}" y="${eyeY - 1.1}" width="2.2" height="2.2" class="pt-face"/>`);
    if (r() < 0.6) parts.push(`<rect x="47.5" y="${eyeY + 5.5}" width="5" height="1.4" class="pt-face"/>`);

    // The dish they bring, held at the chest.
    const dishY = Math.min(88, bTop + 20);
    parts.push(`<rect x="${50 - 18}" y="${dishY - 1}" width="8" height="6" rx="2" fill="${skin}"/><rect x="${50 + 10}" y="${dishY - 1}" width="8" height="6" rx="2" fill="${skin}"/>`);
    parts.push(`<path class="pt-plate" d="M${50 - 20} ${dishY} L${50 + 20} ${dishY} L${50 + 15} ${dishY + 7} L${50 - 15} ${dishY + 7} Z"/>`);
    const pieces = loops.slice(0, 5);
    pieces.forEach((l, i) => {
      const x = 50 + (i - (pieces.length - 1) / 2) * 8.5;
      parts.push(`<polygon class="pt-food pt-${LOOP_TONE[l]}" points="${oct(x, dishY - 4, 4.4, 0.45)}"/>`);
    });

    const label = opts.label === false ? "" : `<title>${String(p.name).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>`;
    return `<svg class="portrait portrait--l${level}${faded ? " portrait--faded" : ""}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="${opts.label === false ? "true" : "false"}" focusable="false">${label}${parts.join("")}</svg>`;
  }

  // The key: one specimen per meaning.
  function legend() {
    const mk = (id, status, types, loops) => {
      const fake = { id, name: id, status, types, enrichment: { placements: [] } };
      const M = window.PartnerModel;
      const steps = { commons: "build", funder: "match", alpha: "pilot", compute: "pledge" };
      if (M) fake.enrichment.placements = loops.map((l) => ({ step: steps[l], status: "active" }));
      return svg(fake, { size: 56, label: false });
    };
    return [
      ["Builder", mk("k1", "Inbound", ["Builder"], []), "Sky ground"],
      ["Connector", mk("k2", "Inbound", ["Connector"], []), "Coral ground"],
      ["Funder", mk("k3", "Inbound", ["Funder"], []), "Pink ground"],
      ["Radar", mk("k4", "Radar", ["Builder"], []), "A few dots"],
      ["Developing", mk("k5", "Developing", ["Connector"], ["commons"]), "The dot sheet"],
      ["Live", mk("k6", "Live", ["Builder"], ["commons", "alpha"]), "Tiles and a halo"],
      ["On the plate", mk("k7", "Developing", ["Funder", "Builder"], ["commons", "funder", "compute"]), "One piece per flywheel placement"],
    ];
  }

  window.Portrait = { svg, legend, TYPE_TONE, LOOP_TONE };
})();
