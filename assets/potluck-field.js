// The masthead's live backdrop: the AI Potluck octagon dot grid, with slow bands of the
// three brand tones drifting through it. Every so often, where a band is brightest, the
// colour gathers and pieces of the pattern sheet drop in and stack into a small heap —
// everyone brings a piece — hold, and clear from the top. Dots near the pointer swell into
// tiles and leave a fading trail; a click sends a ripple out through the grid.
//
// Adapted from aipotluck.org's new-chat backdrop and its closing section
// (web/src/lib/alpha-landing/alpha-potluck-field.ts, looks/bold/BoldBuildField.svelte):
// same octagon, same three tones, same easing, rewritten as plain canvas 2D with no build.
// Decorative and hidden from assistive tech. Kept dim and to the right, away from the
// headline. Pauses off screen and in hidden tabs; one still frame under reduced motion.
(function () {
  "use strict";

  window.PotluckField = { mount };

  const CELL = 18;
  const FRAME_MS = 1000 / 30;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeOutBack = (v) => 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2;
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  function octagon(ctx, x, y, r, cut) {
    if (r <= 0.2) return;
    const c = r * (cut || 0.42);
    ctx.beginPath();
    ctx.moveTo(x - r + c, y - r); ctx.lineTo(x + r - c, y - r); ctx.lineTo(x + r, y - r + c); ctx.lineTo(x + r, y + r - c);
    ctx.lineTo(x + r - c, y + r); ctx.lineTo(x - r + c, y + r); ctx.lineTo(x - r, y + r - c); ctx.lineTo(x - r, y - r + c);
    ctx.closePath(); ctx.fill();
  }

  function palette(host) {
    const css = getComputedStyle(host);
    const read = (n, f) => css.getPropertyValue(n).trim() || f;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches && document.documentElement.dataset.mode !== "light"
      || document.documentElement.dataset.mode === "dark";
    return {
      tones: [read("--pl-coral", "#e9897b"), read("--pl-pink", "#ffa3ff"), "#84c4ee"],
      ink: dark ? "#ffffff" : "#142e3e",
      dark,
    };
  }

  function mount(host, opts) {
    opts = opts || {};
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointerHost = opts.pointerTarget || host.parentElement;

    let W = 0, H = 0, cols = 0, rows = 0;
    let pal = palette(host);
    let pointer = null;
    const trail = [];
    const ripples = [];
    let heap = null;
    let nextHeapAt = 1200;
    let visible = true;
    let raf = 0, last = 0;

    function resize() {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(W / CELL) + 1; rows = Math.ceil(H / CELL) + 1;
      heap = null;
    }

    // Weight across the width: quiet behind the headline, fuller on the right.
    const reach = (x) => (W < 720 ? 0.35 : 1) * (0.18 + 0.82 * smooth(W * 0.28, W * 0.92, x));

    // Three drifting bands, one per tone.
    function band(k, x, y, t) {
      const s = t / 1000;
      const cx = W * (0.55 + 0.42 * Math.sin(s * (0.05 + k * 0.017) + k * 2.1));
      const cy = H * (0.5 + 0.55 * Math.sin(s * (0.07 + k * 0.011) + k * 1.3));
      const rx = W * 0.22, ry = H * 0.9;
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      return Math.exp(-d * 1.6);
    }

    function startHeap(t, at) {
      const tone = at ? at.tone : Math.floor(hash(t, 3) * 3);
      const ci = at ? at.i : Math.floor(cols * (0.76 + 0.17 * hash(t, 9)));
      const width = 3 + Math.floor(hash(t, 5) * 3);
      const maxH = Math.max(2, Math.min(Math.floor(rows * 0.6), 2 + Math.floor(hash(t, 7) * rows * 0.5)));
      const pieces = [];
      for (let i = ci - width; i <= ci + width; i++) {
        const fall = Math.cos(((i - ci) / (width + 1)) * Math.PI / 2);
        const h = Math.max(1, Math.round(maxH * fall * (0.7 + 0.3 * hash(i, t))));
        for (let k = 0; k < h; k++) {
          pieces.push({ i, j: rows - 1 - k, kind: Math.floor(hash(i, k + t) * 3), tone: hash(i + 2, k) < 0.75 ? tone : (tone + 1) % 3,
            order: k / maxH * 0.7 + Math.abs(i - ci) / (width + 1) * 0.2 + hash(i, k) * 0.1, top: (h - 1 - k) / maxH });
        }
      }
      heap = { pieces, born: t, build: 2400, hold: still ? 1e9 : 3800, tone, ci };
    }

    function piece(p, x, y, s, alpha) {
      const half = (CELL / 2) * s;
      const tone = pal.tones[p.tone];
      ctx.globalAlpha = alpha;
      if (p.kind === 0) {
        ctx.fillStyle = tone; ctx.fillRect(x - half, y - half, half * 2, half * 2);
        ctx.fillStyle = pal.dark ? "#181818" : pal.ink; octagon(ctx, x, y, half * 0.46, 0.55);
      } else {
        ctx.fillStyle = pal.dark ? "#181818" : pal.ink; ctx.fillRect(x - half, y - half, half * 2, half * 2);
        ctx.fillStyle = tone; octagon(ctx, x, y, p.kind === 1 ? half : half * 0.46, 0.55);
      }
      ctx.globalAlpha = 1;
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      if (!heap && t > nextHeapAt && W >= 720) startHeap(t);
      const heapAge = heap ? t - heap.born : 0;
      const heapCells = new Set();
      if (heap) for (const p of heap.pieces) heapCells.add(p.i + "," + p.j);

      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          if (heapCells.has(i + "," + j) && heapAge > 200) continue;
          const x = i * CELL + CELL / 2, y = j * CELL + CELL / 2;
          const w = reach(x);
          let best = 0, tone = 0;
          for (let k = 0; k < 3; k++) { const b = band(k, x, y, t); if (b > best) { best = b; tone = k; } }
          let lift = 0;
          if (pointer) { const d = Math.hypot(x - pointer.x, y - pointer.y); lift = Math.max(lift, 1 - smooth(0, 90, d)); }
          for (const tr of trail) {
            const age = (t - tr.t) / 900; if (age > 1) continue;
            const d = Math.hypot(x - tr.x, y - tr.y);
            if (d < 30) { const v = (1 - age) * (1 - d / 30); if (v > lift * 0.9) { lift = Math.max(lift, v); tone = tr.tone; } }
          }
          for (const rp of ripples) {
            const age = (t - rp.t) / 1400; if (age > 1) continue;
            const d = Math.hypot(x - rp.x, y - rp.y), front = age * Math.max(W, H) * 0.6;
            const v = (1 - age) * Math.exp(-(((d - front) / 22) ** 2));
            if (v > 0.05) { lift = Math.max(lift, v); tone = rp.tone; }
          }
          const colour = best * w;
          const r = 1.25 + colour * 2.4 + lift * 5.5;
          if (colour > 0.18 || lift > 0.08) {
            ctx.fillStyle = pal.tones[tone];
            ctx.globalAlpha = Math.min(1, 0.25 + colour * 0.7 + lift * 0.8);
          } else {
            ctx.fillStyle = pal.ink;
            ctx.globalAlpha = pal.dark ? 0.16 : 0.11;
          }
          octagon(ctx, x, y, Math.min(r, CELL / 2));
        }
      }
      ctx.globalAlpha = 1;

      if (heap) {
        const clearing = heapAge > heap.build + heap.hold;
        for (const p of heap.pieces) {
          const x = p.i * CELL + CELL / 2, yEnd = p.j * CELL + CELL / 2;
          let s = 1, y = yEnd, alpha = 1;
          if (!clearing) {
            const local = clamp01((heapAge / heap.build - p.order * 0.85) / 0.15);
            if (local <= 0) continue;
            y = yEnd - (1 - easeOutBack(local)) * CELL * 2.2; alpha = Math.min(1, local * 2);
          } else {
            const local = clamp01(((heapAge - heap.build - heap.hold) / 1600 - p.top * 0.7) / 0.3);
            s = 1 - local; alpha = 1 - local;
          }
          if (pointer && Math.hypot(x - pointer.x, y - pointer.y) < 50) y -= 4;
          piece(p, x, y, s * 0.94, alpha * (0.55 + 0.45 * reach(x)));
        }
        if (clearing && heapAge > heap.build + heap.hold + 2400) { heap = null; nextHeapAt = t + 2500 + hash(t, 1) * 3000; }
      }
    }

    function loop(now) {
      raf = 0;
      if (!visible) return;
      if (now - last >= FRAME_MS) { last = now; draw(now); }
      raf = requestAnimationFrame(loop);
    }
    function kick() { if (!still && visible && !raf) raf = requestAnimationFrame(loop); }

    resize();
    if (still && W >= 720) { startHeap(0); heap.born = -1e5; draw(0); } else if (still) draw(0); else kick();

    new ResizeObserver(() => { resize(); if (still) { if (W >= 720) { startHeap(0); heap.born = -1e5; } draw(0); } }).observe(host);
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; kick(); }).observe(host);
    document.addEventListener("visibilitychange", () => { visible = !document.hidden; kick(); });
    setInterval(() => { pal = palette(host); if (still) draw(0); }, 1000);

    if (!still && pointerHost) {
      const local = (e) => { const r = host.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      let tone = 0, lastTrail = 0;
      pointerHost.addEventListener("pointermove", (e) => {
        pointer = local(e);
        const now = performance.now();
        if (now - lastTrail > 40) { lastTrail = now; tone = (tone + (Math.random() < 0.08 ? 1 : 0)) % 3; trail.push({ ...pointer, t: now, tone }); if (trail.length > 40) trail.shift(); }
      });
      pointerHost.addEventListener("pointerleave", () => { pointer = null; });
      pointerHost.addEventListener("click", (e) => {
        if (e.target.closest("a, button, input, select, label, textarea")) return;
        const p = local(e), now = performance.now();
        ripples.push({ ...p, t: now, tone: Math.floor(Math.random() * 3) });
        if (ripples.length > 4) ripples.shift();
      });
    }
  }
})();
