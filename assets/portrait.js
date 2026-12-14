// Portraits: a small generated figure for each partner, drawn from what the tracker says
// about them. Never a photo, never a logo, and never a likeness: figures are white and ink,
// so one makes no claim about what a real person or organization looks like.
//
// One rule runs through the whole drawing: colour means role, strength means stage, shape
// means who. Nothing is coloured at random. In order of what the eye should find first:
//
//   colour    who they are: the ground is the contributor type's tone (Builder sky,
//             Connector coral, Funder pink; two types split the ground). No type: paper.
//             Every stage keeps its colour.
//   strength  how far along: the picture gets more solid as the partner does. Inbound is a
//             dashed outline on a pale ground, Radar a drawn figure, Developing gets the full
//             ground, Confirmed a solid ink body, and Live adds a hard frame and a lime halo.
//             Deferred is faded.
//   table     what they bring: four fixed places on the table in front of them, one per
//             flywheel (commons a ring, funders a diamond, Alpha a triangle, compute a
//             square). A mark means they are placed on that flywheel. A bare table: not yet.
//   letters   the partner's initials, on the body, wherever the portrait is big enough.
//   the rest  (head shape, hair, build) is seeded from the name and drawn in ink only, so a
//             partner keeps the same silhouette everywhere it appears.
//
// Portrait.svg(partner, { size, colourBy, label, letters }) returns an <svg> string;
// Portrait.legend() returns the key.
(function () {
  "use strict";

  const TYPE_TONE = { Builder: "sky", Connector: "coral", Funder: "pink" };
  const LOOP_TONE = { commons: "coral", funder: "pink", alpha: "sky", compute: "lime" };
  const STAGE_TONE = { Inbound: "paper", Radar: "sky", Developing: "pink", Confirmed: "coral", Live: "coral", Deferred: "paper" };
  const STAGE_LEVEL = { Inbound: 0, Radar: 1, Developing: 2, Confirmed: 3, Live: 4, Deferred: 1 };
  const LOOPS = ["commons", "funder", "alpha", "compute"];
  const SLOT_X = [15.5, 38.5, 61.5, 84.5];
  const SKIP = new Set(["the", "of", "for", "and", "de", "la", "le", "du", "des", "a", "an", "in", "on", "at", "to"]);

  function seed(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(s) { let x = seed(s) || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; }
  const f = (n) => Math.round(n * 10) / 10;
  const oct = (cx, cy, r, cut = 0.42) => {
    const c = r * cut;
    return [[cx - r + c, cy - r], [cx + r - c, cy - r], [cx + r, cy - r + c], [cx + r, cy + r - c], [cx + r - c, cy + r], [cx - r + c, cy + r], [cx - r, cy + r - c], [cx - r, cy - r + c]]
      .map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
  };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  // "Mozilla Foundation" is MF, "Wikimedia" is Wi, "GIZ (Deutsche…)" is GI.
  function initials(name) {
    const words = String(name || "").replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !SKIP.has(w.toLowerCase()));
    if (!words.length) return "";
    if (words.length === 1) { const w = words[0]; return w[0].toUpperCase() + (w[1] || ""); }
    return (words[0][0] + words[1][0]).toUpperCase();
  }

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

  // The mark each flywheel leaves on the table.
  function mark(loop, x, y) {
    if (loop === "commons") return `<circle class="pt-ring" cx="${x}" cy="${y}" r="4.6"/>`;
    if (loop === "funder") return `<path class="pt-ink" d="M${x} ${y - 6.6} L${x + 6.6} ${y} L${x} ${y + 6.6} L${x - 6.6} ${y} Z"/>`;
    if (loop === "alpha") return `<path class="pt-ink" d="M${x} ${y - 6} L${x + 6.6} ${y + 5.4} L${x - 6.6} ${y + 5.4} Z"/>`;
    return `<rect class="pt-ink" x="${x - 5.4}" y="${y - 5.4}" width="10.8" height="10.8"/>`;
  }

  function svg(p, opts) {
    opts = opts || {};
    const size = opts.size || 96;
    const r = rng(p.id || p.name);
    const tones = grounds(p, opts.colourBy || "type");
    const level = STAGE_LEVEL[p.status] ?? 0;
    const faded = p.status === "Deferred";
    const placed = new Set(loopsOf(p));
    const hairStyle = Math.floor(r() * 5);
    const headR = 10.5 + r() * 2;
    const cut = 0.26 + r() * 0.22;
    const shoulder = 29 + r() * 6;
    const headY = 22;
    const parts = [`<rect width="100" height="100" class="pt-base"/>`];

    // Ground: the role. One tone, or two split on the diagonal.
    if (tones[1] && tones[1] !== tones[0]) {
      parts.push(`<path d="M0 0 L100 0 L0 100 Z" class="pt-g pt-${tones[0]}"/><path d="M100 0 L100 100 L0 100 Z" class="pt-g pt-${tones[1]}"/>`);
    } else parts.push(`<rect width="100" height="100" class="pt-g pt-${tones[0]}"/>`);

    // Live wears a halo.
    if (level === 4) parts.push(`<polygon class="pt-halo" points="${oct(50, headY, headR + 7, 0.4)}"/>`);

    // Body, then head. Solid ink once the partner is confirmed.
    const bTop = headY + headR + 3;
    const body = level >= 3 ? "pt-solid" : "pt-line";
    parts.push(`<path class="pt-fig ${body}" d="M${f(50 - shoulder)} 82 L${f(50 - shoulder)} ${f(bTop + 13)} Q${f(50 - shoulder)} ${f(bTop)} ${f(50 - shoulder + 13)} ${f(bTop)} L${f(50 + shoulder - 13)} ${f(bTop)} Q${f(50 + shoulder)} ${f(bTop)} ${f(50 + shoulder)} ${f(bTop + 13)} L${f(50 + shoulder)} 82 Z"/>`);
    parts.push(`<polygon class="pt-fig pt-line" points="${oct(50, headY, headR, cut)}"/>`);

    // Hair and hats, in ink: part of the silhouette, never a colour.
    const hy = headY, hr = headR;
    if (hairStyle === 0) parts.push(`<path class="pt-hair" d="M${f(50 - hr)} ${hy - 3} L${f(50 - hr)} ${f(hy - hr + hr * cut)} L${f(50 - hr + hr * cut)} ${f(hy - hr)} L${f(50 + hr - hr * cut)} ${f(hy - hr)} L${f(50 + hr)} ${f(hy - hr + hr * cut)} L${f(50 + hr)} ${hy - 3} L${f(50 + hr - 4)} ${hy - 7} L${f(50 - hr + 4)} ${hy - 7} Z"/>`);
    else if (hairStyle === 1) parts.push(`<polygon class="pt-hair" points="${oct(50, hy - hr - 2.5, 5, 0.4)}"/>`);
    else if (hairStyle === 2) parts.push(`<rect class="pt-hair" x="${f(50 - hr - 1)}" y="${f(hy - hr - 2)}" width="${f(hr * 2 + 2)}" height="${f(hr * 0.62)}"/><rect class="pt-hair" x="${f(50 - hr - 1)}" y="${f(hy - hr * 0.5)}" width="${f(hr + 9)}" height="2.6"/>`);
    else if (hairStyle === 3) parts.push(`<path class="pt-hair" d="M${f(50 - hr)} ${hy} L${f(50 - hr)} ${f(hy - hr + hr * cut)} L${f(50 - hr + hr * cut)} ${f(hy - hr)} L${f(50 + hr - hr * cut)} ${f(hy - hr)} L${f(50 + hr)} ${f(hy - hr + hr * cut)} L${f(50 + 2)} ${f(hy - hr + 5)} Z"/>`);
    // hairStyle 4: none.

    // Face: two eyes, sometimes a quiet mouth.
    const eyeY = hy + 1.5, eyeDx = 4 + r() * 1.2;
    parts.push(`<rect class="pt-eye" x="${f(50 - eyeDx - 1.3)}" y="${eyeY - 1.3}" width="2.6" height="2.6"/><rect class="pt-eye" x="${f(50 + eyeDx - 1.3)}" y="${eyeY - 1.3}" width="2.6" height="2.6"/>`);
    if (r() < 0.6) parts.push(`<rect class="pt-eye" x="47.4" y="${eyeY + 4.8}" width="5.2" height="1.5"/>`);

    // Initials on the body.
    const letters = opts.letters ?? size >= 44;
    const mono = letters ? initials(p.name) : "";
    if (mono) parts.push(`<text class="pt-mono${level >= 3 ? " pt-mono--solid" : ""}" x="50" y="${f(bTop + 27)}" text-anchor="middle">${esc(mono)}</text>`);

    // The table: one fixed place per flywheel.
    parts.push(`<rect class="pt-table" x="0" y="78" width="100" height="22"/><rect class="pt-ink" x="0" y="77" width="100" height="2"/>`);
    LOOPS.forEach((l, i) => {
      if (placed.has(l)) parts.push(mark(l, SLOT_X[i], 89.5));
    });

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
      return svg(fake, { size: 56, label: false, letters: false });
    };
    return [
      ["Builder", mk("k1", "Developing", ["Builder"], []), "Colour is the role: sky"],
      ["Connector", mk("k2", "Developing", ["Connector"], []), "Coral"],
      ["Funder", mk("k3", "Developing", ["Funder"], []), "Pink"],
      ["Two roles", mk("k4", "Developing", ["Funder", "Builder"], []), "The ground splits"],
      ["Inbound", mk("k5", "Inbound", ["Builder"], []), "Strength is the stage: a dashed outline"],
      ["Radar", mk("k5", "Radar", ["Builder"], []), "Drawn in"],
      ["Developing", mk("k5", "Developing", ["Builder"], []), "Full colour"],
      ["Confirmed", mk("k5", "Confirmed", ["Builder"], []), "A solid body"],
      ["Live", mk("k5", "Live", ["Builder"], ["commons"]), "A frame and a halo"],
      ["On the table", mk("k6", "Developing", ["Connector"], ["commons", "funder", "alpha", "compute"]), "One place per flywheel: commons, funders, Alpha, compute"],
      ["Bare table", mk("k6", "Developing", ["Connector"], []), "Not placed on a flywheel yet"],
    ];
  }

  window.Portrait = { svg, legend, initials, TYPE_TONE, LOOP_TONE };
})();
