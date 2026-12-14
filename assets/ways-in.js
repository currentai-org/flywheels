/*
 * Ways in: the middle layer between the flywheels (strategy) and the product
 * (aipotluck.org, currentai.org, Alpha). Each row joins a flywheel step, a way
 * in for one kind of partner, and the surface where they meet it.
 *
 * Content lives in ways-in-data.js. The demos below are mock-ups with
 * illustrative figures; nothing here is real partner data. When the tracker
 * has been pulled to this machine, each path also lists the partners it
 * would suit (staff only, never on the public site).
 */
(function () {
  "use strict";

  var W = window.WAYS_IN;
  var FLY = window.FLYWHEELS;
  var PROC = window.FLYWHEEL_PROCESSES || { steps: {} };
  var M = window.PartnerModel && window.PartnerModel.available ? window.PartnerModel : null;

  /* ---------- the step catalogue, from data.js ---------- */

  var loops = [{ id: "commons", tab: "Commons", title: FLY.commons.title }].concat(
    FLY.loops.map(function (l) { return { id: l.id, tab: l.tab, title: l.title }; }));
  var loopById = {};
  loops.forEach(function (l) { loopById[l.id] = l; });
  var steps = {};
  FLY.commons.nodes.forEach(function (n) { steps["commons/" + n.id] = { loop: "commons", node: n }; });
  FLY.loops.forEach(function (l) {
    l.nodes.forEach(function (n) { steps[l.id + "/" + n.id] = { loop: l.id, node: n }; });
  });
  function tone(loopId) { return loopId === "commons" ? "coral" : "teal"; }

  var state = { loop: "all", setup: "all", proposed: true, selected: null };

  /* ---------- small DOM helpers ---------- */

  function h(tag, cls, str) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (str !== undefined && str !== null) e.textContent = str;
    return e;
  }
  function $(id) { return document.getElementById(id); }
  function two(n) { return (n < 10 ? "0" : "") + n; }

  function stepChip(key) {
    var s = steps[key];
    if (!s) return h("span", "wi-chip", key);
    var a = h("a", "wi-chip wi-chip--" + tone(s.loop));
    a.href = "flywheels.html#" + (s.loop === "commons" ? "commons" : s.loop) + "/" + s.node.id;
    a.appendChild(h("span", "wi-chip-loop", loopById[s.loop].tab));
    a.appendChild(h("span", null, s.node.title));
    return a;
  }

  /* ---------- which partners a path would suit (local data only) ---------- */

  function suits(path, p) {
    var m = path.match || {};
    var types = p.types || [], offers = p.offers || [];
    var why = [];
    (m.types || []).forEach(function (t) { if (types.indexOf(t) >= 0) why.push("Contributor type is " + t); });
    (m.offers || []).forEach(function (o) { if (offers.indexOf(o) >= 0) why.push("Offers " + o); });
    if (m.words) {
      var prose = m.onlyIfAsk ? (p.ask || "") : [p.offer, p.ask].filter(Boolean).join(" ");
      var hit = prose.match(m.words);
      if (hit) why.push((m.onlyIfAsk ? "Ask mentions \"" : "Offer or ask mentions \"") + hit[0].trim() + "\"");
    }
    return why;
  }

  var fits = {};
  if (M) {
    W.paths.forEach(function (path) {
      fits[path.id] = M.partners
        .map(function (p) { return { p: p, why: suits(path, p) }; })
        .filter(function (x) { return x.why.length; });
    });
  }
  function unsorted() {
    return M.partners.filter(function (p) {
      return !W.paths.some(function (path) { return fits[path.id].some(function (x) { return x.p === p; }); });
    });
  }

  /* ---------- filters ---------- */

  function visible(path) {
    if (!state.proposed && path.proposed) return false;
    if (state.setup !== "all" && path.setup !== state.setup) return false;
    if (state.loop !== "all" && !path.enters.some(function (k) { return k.split("/")[0] === state.loop; })) return false;
    return true;
  }

  function tabs(el, items, key) {
    el.textContent = "";
    items.forEach(function (it) {
      var b = h("button", "tab", it.label);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(state[key] === it.id));
      b.addEventListener("click", function () { state[key] = it.id; render(); });
      el.appendChild(b);
    });
  }

  /* ---------- the rows ---------- */

  function renderRows() {
    var ol = $("rows");
    ol.textContent = "";
    var shown = W.paths.filter(visible);
    $("empty").hidden = shown.length > 0;
    shown.forEach(function (path) {
      var li = h("li", "wi-row" + (state.selected === path.id ? " is-selected" : "") + (path.proposed ? " is-proposed" : ""));
      var fly = h("div", "wi-cell wi-cell--fly");
      path.enters.forEach(function (k) { fly.appendChild(stepChip(k)); });

      var way = h("button", "wi-cell wi-cell--way");
      way.type = "button";
      way.setAttribute("aria-pressed", String(state.selected === path.id));
      var top = h("span", "wi-way-top");
      top.appendChild(h("span", "wi-num", two(path.n)));
      if (path.proposed) top.appendChild(h("span", "wi-tag wi-tag--new", "Proposed"));
      top.appendChild(h("span", "wi-tag wi-tag--" + path.setup, W.setup[path.setup].label));
      if (M && fits[path.id].length) top.appendChild(h("span", "wi-tag wi-tag--count", fits[path.id].length + " in tracker"));
      way.appendChild(top);
      way.appendChild(h("b", "wi-way-name", path.name));
      way.appendChild(h("span", "wi-way-action", path.action));
      way.appendChild(h("span", "wi-way-who", path.who));
      way.addEventListener("click", function () { select(path.id); });

      var surf = h("div", "wi-cell wi-cell--surface");
      surf.appendChild(h("span", "wi-site", path.surface.site));
      surf.appendChild(h("span", null, path.surface.what));
      var demo = h("button", "wi-demo-link", "See the demo →");
      demo.type = "button";
      demo.addEventListener("click", function () { select(path.id, true); });
      surf.appendChild(demo);

      li.appendChild(fly);
      li.appendChild(way);
      li.appendChild(surf);
      ol.appendChild(li);
    });
  }

  /* ---------- the side panel ---------- */

  function dl(pairs) {
    var d = h("dl", "wi-dl");
    pairs.forEach(function (p) {
      if (!p[1]) return;
      d.appendChild(h("dt", null, p[0]));
      d.appendChild(h("dd", null, p[1]));
    });
    return d;
  }

  function renderPanel() {
    var body = $("panel-body");
    body.textContent = "";
    var path = W.paths.filter(function (p) { return p.id === state.selected; })[0];
    if (!path) { overviewPanel(body); return; }

    var back = h("a", "back", "← All ways in");
    back.href = "#";
    body.appendChild(back);
    body.appendChild(h("p", "eyebrow", "Way in " + two(path.n) + (path.proposed ? " · proposed" : "")));
    body.appendChild(h("h2", "wi-serif", path.name));
    body.appendChild(h("p", "tagline", path.action));
    body.appendChild(dl([
      ["For", path.who],
      ["What happens", path.happens],
      ["What they get back", path.back],
      ["Who sets it up", W.setup[path.setup].label + ". " + W.setup[path.setup].about]
    ]));

    body.appendChild(h("h3", null, "Where they meet it · " + path.surface.site));
    body.appendChild(h("p", null, path.surface.what));
    var stage = h("div", "wi-demo");
    stage.id = "demo";
    (DEMOS[path.demo] || DEMOS.none)(stage, path);
    body.appendChild(stage);

    body.appendChild(h("h3", null, "The flywheel steps it turns"));
    path.enters.forEach(function (k) {
      var s = steps[k], pr = s && PROC.steps[s.node.id];
      var box = h("div", "wi-step");
      box.appendChild(stepChip(k));
      if (pr) box.appendChild(dl([["They", pr.partner], ["We", pr.us], ["Done when", pr.done]]));
      body.appendChild(box);
    });

    if (M) staffPanel(body, path);
  }

  function overviewPanel(body) {
    body.appendChild(h("p", "eyebrow", "The middle layer"));
    body.appendChild(h("h2", "wi-serif", "From flywheel to front door"));
    body.appendChild(h("p", null, "The flywheels say what has to turn. The sites are what a partner actually sees. Each way in joins the two: one kind of partner, one process, one place in the product."));
    body.appendChild(h("p", null, "Pick a way in to see its process, the steps it turns and a demo of where a partner meets it."));
    body.appendChild(h("h3", null, "Who sets up what"));
    var ul = h("ul", "cards");
    Object.keys(W.setup).forEach(function (k) {
      var li = h("li");
      li.appendChild(h("b", null, W.setup[k].label));
      li.appendChild(h("span", "cards-sub", W.setup[k].about));
      ul.appendChild(li);
    });
    body.appendChild(ul);
    if (M) {
      body.appendChild(h("h3", null, "Tracker partners with no way in yet"));
      var left = unsorted();
      body.appendChild(h("p", null, left.length
        ? left.length + " of " + M.partners.length + " partners match no path by type, offer or ask."
        : "Every partner in the tracker matches at least one path."));
      body.appendChild(partnerList(left.map(function (p) { return { p: p, why: [] }; }), 12));
    }
  }

  function partnerList(list, max) {
    var ul = h("ul", "links");
    list.slice(0, max).forEach(function (x) {
      var li = h("li");
      var a = h("a", "jump jump--teal", x.p.name);
      a.href = "pipeline.html#partner=" + encodeURIComponent(x.p.id);
      li.appendChild(a);
      var note = [x.p.stage].concat(x.why).filter(Boolean).join(" · ");
      if (note) li.appendChild(h("span", "links-note", note));
      ul.appendChild(li);
    });
    if (list.length > max) ul.appendChild(h("li", "links-note", "and " + (list.length - max) + " more"));
    return ul;
  }

  function staffPanel(body, path) {
    var box = h("div", "staff-block");
    box.appendChild(h("h3", null, "In the tracker · staff only"));
    var list = fits[path.id];
    box.appendChild(h("p", null, list.length
      ? list.length + (list.length === 1 ? " partner" : " partners") + " would suit this way in, by contributor type, offer or ask. A suggestion, not a placement."
      : "No partner in the tracker matches this way in yet."));
    if (list.length) box.appendChild(partnerList(list, 15));
    body.appendChild(box);
  }

  /* ---------- demos: what a partner sees on each surface ---------- */

  function frame(stage, label) {
    var f = h("div", "mock");
    var bar = h("div", "mock-bar");
    bar.appendChild(h("span", "mock-dots"));
    bar.appendChild(h("span", "mock-url", label));
    f.appendChild(bar);
    var inner = h("div", "mock-body");
    f.appendChild(inner);
    stage.appendChild(f);
    return inner;
  }
  function btn(label, cls, onClick) {
    var b = h("button", "mock-btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    if (onClick) b.addEventListener("click", onClick);
    return b;
  }
  function meter(value, max) {
    var m = h("div", "mock-meter");
    var f = h("span");
    f.style.width = Math.min(100, Math.round(100 * value / max)) + "%";
    m.appendChild(f);
    return m;
  }
  function note(stage, str) { stage.appendChild(h("p", "wi-demo-note", str)); }

  var DEMOS = {
    none: function (stage) { note(stage, "Demo to come."); },

    badge: function (stage) {
      var b = frame(stage, "github.com/[you]/[your-project]");
      b.appendChild(h("b", "mock-h", "[your-project]"));
      var badges = h("div", "mock-badges");
      var badge = h("span", "mock-badge");
      badge.appendChild(h("span", null, "AI Potluck"));
      badge.appendChild(h("span", "mock-badge-on", "on the table"));
      badges.appendChild(badge);
      var lic = h("span", "mock-badge");
      lic.appendChild(h("span", null, "license"));
      lic.appendChild(h("span", "mock-badge-on mock-badge-on--grey", "Apache-2.0"));
      badges.appendChild(lic);
      b.appendChild(badges);
      b.appendChild(h("p", "mock-p", "[One line on what the project does.]"));

      var card = h("div", "mock-card");
      card.appendChild(h("span", "mock-kicker", "AI Potluck"));
      card.appendChild(h("b", "mock-serif", "I brought [my project] to the AI Potluck."));
      card.appendChild(h("span", "mock-small", "Member #[n] · [n] people from [your country] so far"));
      stage.appendChild(card);

      var snippet = "[![AI Potluck: on the table](https://img.shields.io/badge/AI%20Potluck-on%20the%20table-993c1d)](https://aipotluck.org)";
      var row = h("div", "mock-actions");
      var copy = btn("Copy badge code", "mock-btn--primary", function () {
        var done = function () { copy.textContent = "Copied"; };
        if (navigator.clipboard) navigator.clipboard.writeText(snippet).then(done, done); else done();
      });
      row.appendChild(copy);
      row.appendChild(btn("Share your card"));
      stage.appendChild(row);
      note(stage, "Offered the moment someone lands, with no staff involved. The local count on the card makes sharing recruit people from the same place.");
    },

    ladder: function (stage, path) {
      var b = frame(stage, "aipotluck.org/[build]/seats");
      b.appendChild(h("span", "mock-kicker", "Open seats on this build"));
      [["Write the setup guide", "Docs · about 4 hours", 1], ["Triage open issues for a week", "Maintenance · ongoing", 0], ["Add a language to the eval", "Evals · about a day", 2]].forEach(function (t) {
        var r = h("div", "mock-task");
        var txt = h("span");
        txt.appendChild(h("b", null, t[0]));
        txt.appendChild(h("span", "mock-small", t[1]));
        r.appendChild(txt);
        var take = btn(t[2] ? "Take a seat" : "Taken", t[2] ? "mock-btn--primary" : "", function () { take.textContent = "Yours · template sent"; take.disabled = true; });
        if (!t[2]) take.disabled = true;
        r.appendChild(take);
        b.appendChild(r);
      });
      var ladder = h("a", "wi-demo-link", "Where this leads: the trust ladder ↓");
      ladder.href = "#ladder";
      stage.appendChild(ladder);
      note(stage, path.id === "test"
        ? "Evals land in a build's test suite the same way. Testing is the route to Reviewer."
        : "Each accepted task is a step up the trust ladder, and puts their name on the build.");
    },

    playground: function (stage) {
      var b = frame(stage, "aipotluck.org/themes/[your-theme]");
      b.appendChild(h("span", "mock-tag", "Playground · not yet reviewed"));
      b.appendChild(h("span", "mock-small", "Hosted by [a community group]"));
      b.appendChild(h("b", "mock-h mock-serif", "The [theme] potluck"));
      var target = 500, count = 312;
      var line = h("span", "mock-small");
      var m = meter(count, target);
      function upd() {
        line.textContent = count + " supporters · " + target + " sends it to Current AI for review";
        m.firstChild.style.width = Math.min(100, Math.round(100 * count / target)) + "%";
      }
      upd();
      b.appendChild(m);
      b.appendChild(line);
      var row = h("div", "mock-actions");
      row.appendChild(btn("Support this theme", "mock-btn--primary", function () { count = Math.min(target, count + 47); upd(); if (count >= target) line.textContent = "Threshold reached · sent for review, and a steward is found"; }));
      row.appendChild(btn("Bring a project"));
      row.appendChild(btn("Post a need"));
      b.appendChild(row);
      var cols = h("div", "mock-cols");
      [["Needs · 3", ["[A need in this theme]", "[Another need]", "[A third need]"]], ["On the table · 14", ["[A dataset]", "[A small model]", "[A community-written eval]"]]].forEach(function (c) {
        var col = h("div");
        col.appendChild(h("span", "mock-kicker", c[0]));
        c[1].forEach(function (x) { col.appendChild(h("span", "mock-li", x)); });
        cols.appendChild(col);
      });
      b.appendChild(cols);
      note(stage, "Published right away and marked as not yet reviewed. Themes that gather support tell us which theme to back next.");
    },

    feature: function (stage) {
      var stages = ["Agent draft", "Reviewer checks", "Published"], at = 0;
      var track = h("div", "mock-track");
      var b = frame(stage, "aipotluck.org/features/[project]");
      stage.insertBefore(track, stage.firstChild);
      b.appendChild(h("span", "mock-kicker", "Project spotlight · [theme]"));
      b.appendChild(h("b", "mock-h mock-serif", "[What the project is, in one line]"));
      b.appendChild(h("p", "mock-p", "[A short piece drafted by an agent from what the Map already knows: what it is, which gap it fills, who already reuses it.]"));
      var meta = h("div", "mock-badges");
      ["Dataset", "Openness [n] of 5", "Fills: [a gap]"].forEach(function (x) { meta.appendChild(h("span", "mock-pill", x)); });
      b.appendChild(meta);
      var notes = h("div", "mock-notes");
      notes.appendChild(h("b", null, "Reviewer notes before it publishes"));
      notes.appendChild(h("span", null, "Confirm the numbers with the maintainers. Ask for a quote. Add what already reuses it."));
      b.appendChild(notes);
      var next = btn("", "mock-btn--primary", function () { at = Math.min(2, at + 1); draw(); });
      stage.appendChild(next);
      function draw() {
        track.textContent = "";
        stages.forEach(function (s, i) { track.appendChild(h("span", "mock-step" + (i <= at ? " is-on" : ""), (i + 1) + " · " + s)); });
        notes.hidden = at === 2;
        next.textContent = at === 0 ? "Send to a reviewer" : at === 1 ? "Approve and publish" : "Published";
        next.disabled = at === 2;
      }
      draw();
      note(stage, "Any project above the scoring bar, plus scouts' picks, gets a draft. A reviewer from the trust ladder publishes it. Grantee stories stay human-written.");
    },

    plugin: function (stage) {
      var b = frame(stage, "Alpha · Settings · Plugins");
      [["X-ray", "Shows which model, sources and router made each answer", true], ["Energy meter", "Estimates the energy of each answer", true], ["Language router", "Sends each question to a model for its language", false], ["[Your plugin]", "[What it adds]", false]].forEach(function (p, i) {
        var r = h("label", "mock-plugin" + (i === 3 ? " is-yours" : ""));
        var cb = h("input");
        cb.type = "checkbox";
        cb.checked = p[2];
        r.appendChild(cb);
        var t = h("span");
        t.appendChild(h("b", null, p[0]));
        t.appendChild(h("span", "mock-small", p[1]));
        r.appendChild(t);
        b.appendChild(r);
      });
      var credit = h("div", "mock-card");
      credit.appendChild(h("span", "mock-kicker", "Credit inside Alpha"));
      credit.appendChild(h("b", null, "[Your plugin] by [your team]"));
      credit.appendChild(h("span", "mock-small", "Running in [n] deployments"));
      stage.appendChild(credit);
      note(stage, "A plugin is one kind of contribution: software that snaps into Alpha, the way an extension snaps into a browser.");
    },

    deployers: function (stage) {
      var b = frame(stage, "aipotluck.org/[build] · Run this");
      b.appendChild(h("b", "mock-h", "Run this for your users"));
      b.appendChild(h("span", "mock-small", "Verified deployers who can set it up for you. Ranked by what they give back, not by size."));
      [["[A public-service deployer]", "Live in [n] countries", "Verified"], ["[Your organization]", "One live deployment as your case study", "Pending"]].forEach(function (d) {
        var c = h("div", "mock-deployer");
        var t = h("span");
        t.appendChild(h("b", null, d[0]));
        t.appendChild(h("span", "mock-small", d[1]));
        t.appendChild(h("span", "mock-small", "Gives back: [n] plugins · [n] misses fixed · [n] themes hosted"));
        c.appendChild(t);
        c.appendChild(h("span", "mock-tag" + (d[2] === "Pending" ? " mock-tag--quiet" : ""), d[2]));
        b.appendChild(c);
      });
      var get = btn("Get matched", "mock-btn--primary", function () { get.textContent = "Sent to Current AI"; get.disabled = true; });
      b.appendChild(get);
      note(stage, "Verified means one live deployment and contributions back. \"Get matched\" comes to Current AI, so every match goes through us and gets counted. Prior art is below.");
    },

    improve: function (stage) {
      var b = frame(stage, "Alpha");
      b.appendChild(h("div", "mock-q", "[A question, asked in Yoruba]"));
      b.appendChild(h("div", "mock-a", "[A general answer, in English instead of Yoruba]"));
      var xray = h("div", "mock-notes");
      xray.appendChild(h("b", null, "X-ray"));
      xray.appendChild(h("span", null, "Language router: asked in Yoruba, no Yoruba model found, answered in English. Sources: none cited."));
      b.appendChild(xray);
      b.appendChild(h("b", null, "Not good enough? Make Alpha better."));
      var out = h("p", "mock-p");
      var row = h("div", "mock-actions");
      [["Flag the miss", "It becomes a need on the Map, in your words, for the language you asked in."], ["Write a test", "It lands as an eval, so the next model is checked against your question."], ["Add a source", "It joins a curated local knowledge base that Alpha can cite."]].forEach(function (a) {
        row.appendChild(btn(a[0], "", function () { out.textContent = a[1]; }));
      });
      b.appendChild(row);
      b.appendChild(out);
      note(stage, "Reader to editor, the way Wikipedia works. Every miss shows a real gap, in the words of the person who hit it.");
    },

    pitch: function (stage) {
      var b = frame(stage, "aipotluck.org/pitches/[project]");
      b.appendChild(h("span", "mock-tag", "Approved pitch"));
      b.appendChild(h("b", "mock-h mock-serif", "[Project]: [what it builds, in one line]"));
      b.appendChild(h("span", "mock-kicker", "The gaps it fills on the Map"));
      [["[Gap area]", "Stage 3 of 5: open options proven, none leads"], ["[Another area]", "Stage 2 of 5"]].forEach(function (g) {
        var r = h("div", "mock-gap");
        r.appendChild(h("b", null, g[0]));
        r.appendChild(h("span", "mock-small", g[1]));
        b.appendChild(r);
      });
      b.appendChild(h("span", "mock-small", "Builds that could reuse it: [a], [b], [c]"));
      var goal = 500, raised = 120, backers = 2;
      var m = meter(raised, goal);
      var line = h("span", "mock-small");
      function upd() {
        line.textContent = "[" + raised + "k] committed of [" + goal + "k] · " + backers + " backers · match added by Current AI";
        m.firstChild.style.width = Math.min(100, Math.round(100 * raised / goal)) + "%";
      }
      upd();
      b.appendChild(m);
      b.appendChild(line);
      var row = h("div", "mock-actions");
      row.appendChild(btn("Fund this", "mock-btn--primary", function () { raised = Math.min(goal, raised + 60); backers++; upd(); }));
      row.appendChild(btn("See it on the Map"));
      b.appendChild(row);
      note(stage, "A cover sheet, not a proposal: the Map makes the case. \"Fund this\" always comes to Current AI. Approval means we stand behind it, not that we have funded it.");
    },

    matched: function (stage) {
      var b = frame(stage, "currentai.org/themes/[theme]");
      b.appendChild(h("span", "mock-kicker", "Stewarded theme"));
      b.appendChild(h("b", "mock-h mock-serif", "The [theme] potluck"));
      b.appendChild(h("span", "mock-small", "Steward: [funder] · Match pool: [amount]"));
      var label = h("span", "mock-small");
      var slider = h("input", "mock-range");
      slider.type = "range"; slider.min = "0"; slider.max = "100"; slider.value = "50";
      function upd() { var v = +slider.value; label.textContent = "A backer gives [" + v + "k] · the match adds [" + v + "k] · the pitch gets [" + 2 * v + "k]"; }
      slider.addEventListener("input", upd);
      upd();
      b.appendChild(slider);
      b.appendChild(label);
      ["[Pitch one]", "[Pitch two]"].forEach(function (p) {
        var r = h("div", "mock-gap");
        r.appendChild(h("b", null, p));
        r.appendChild(h("span", "mock-tag", "Matched by [funder]"));
        b.appendChild(r);
      });
      note(stage, "Consultative: the funder brings a theme, we set it up with them. Their name travels on every pitch they back.");
    },

    pledge: function (stage) {
      var b = frame(stage, "currentai.org/compute/[donor]");
      b.appendChild(h("span", "mock-kicker", "Capacity report"));
      b.appendChild(h("b", "mock-h", "[n] GPU-hours pledged · [n] used"));
      [["[A big build]", 62], ["[Builders' fine-tunes]", 24], ["[A live deployment]", 14]].forEach(function (r) {
        var row = h("div", "mock-gap");
        row.appendChild(h("b", null, r[0]));
        row.appendChild(meter(r[1], 100));
        b.appendChild(row);
      });
      b.appendChild(h("span", "mock-small", "Verified use cases from the deployments it served: [n]"));
      note(stage, "Not on the original board: added so the Compute loop has a way in too.");
    }
  };

  /* ---------- coverage, ladder, prior art ---------- */

  function renderCoverage() {
    var wrap = $("coverage");
    wrap.textContent = "";
    loops.forEach(function (l) {
      var col = h("div", "wi-cov-loop");
      col.appendChild(h("b", "wi-cov-title wi-cov-title--" + tone(l.id), l.tab));
      Object.keys(steps).filter(function (k) { return steps[k].loop === l.id; }).forEach(function (k) {
        var row = h("div", "wi-cov-step");
        row.appendChild(stepChip(k));
        var ins = W.paths.filter(function (p) { return p.enters.indexOf(k) >= 0; });
        var list = h("span", "wi-cov-paths");
        if (!ins.length) list.appendChild(h("span", "wi-cov-none", "No way in yet"));
        ins.forEach(function (p) {
          var a = h("a", "wi-cov-path" + (p.proposed ? " is-proposed" : ""), two(p.n) + " " + p.name);
          a.href = "#" + p.id;
          list.appendChild(a);
        });
        row.appendChild(list);
        col.appendChild(row);
      });
      wrap.appendChild(col);
    });
  }

  function renderLadder() {
    $("ladder-h").textContent = W.ladder.title;
    $("ladder-about").textContent = W.ladder.about;
    var ol = $("ladder-rungs");
    ol.textContent = "";
    W.ladder.rungs.forEach(function (r, i) {
      var li = h("li", "wi-rung wi-rung--" + (i + 1));
      li.style.setProperty("--rise", i);
      li.appendChild(h("span", "wi-kicker", "Step " + (i + 1)));
      li.appendChild(h("b", "wi-serif", r.name));
      li.appendChild(dl([["How you get here", r.earn], ["What it unlocks", r.unlock]]));
      ol.appendChild(li);
    });
  }

  function renderPrior() {
    var wrap = $("prior");
    wrap.textContent = "";
    W.priorArt.rows.forEach(function (r) {
      var c = h("div", "wi-prior-card");
      var a = h("a", "external", r.name + " ↗");
      a.href = r.url; a.target = "_blank"; a.rel = "noopener";
      c.appendChild(a);
      c.appendChild(h("p", null, r.what));
      c.appendChild(dl([["What we take", r.take]]));
      wrap.appendChild(c);
    });
    wrap.appendChild(h("p", "wi-demo-note", "Programs checked " + W.priorArt.checked + "."));
    var open = $("open");
    open.textContent = "";
    W.open.forEach(function (q) { open.appendChild(h("li", null, q)); });
  }

  /* ---------- routing: #<path id> ---------- */

  function select(id, toDemo) {
    if (location.hash.slice(1) !== id) location.hash = id;
    else route();
    var narrow = window.matchMedia && window.matchMedia("(max-width: 1100px)").matches;
    if (toDemo || narrow) setTimeout(function () { var d = $(toDemo ? "demo" : "panel"); if (d) d.scrollIntoView({ behavior: "smooth", block: toDemo ? "nearest" : "start" }); }, 0);
  }

  function route() {
    var id = decodeURIComponent(location.hash.slice(1));
    state.selected = W.paths.some(function (p) { return p.id === id; }) ? id : null;
    renderRows();
    renderPanel();
  }

  function render() {
    tabs($("loops"), [{ id: "all", label: "All flywheels" }].concat(loops.map(function (l) { return { id: l.id, label: l.tab }; })), "loop");
    tabs($("setups"), [{ id: "all", label: "Everyone" }, { id: "self", label: W.setup.self.label }, { id: "us", label: W.setup.us.label }], "setup");
    renderRows();
  }

  $("lede").textContent = W.lede;
  $("proposed").addEventListener("change", function (e) { state.proposed = e.target.checked; render(); });
  if (M) {
    var n = $("local-note");
    n.hidden = false;
    n.textContent = "Staff view: partner counts come from your local tracker pull" + (M.pulledAt ? " (" + String(M.pulledAt).slice(0, 10) + ")" : "") + ". They are suggestions by type, offer and ask, and never leave this machine.";
  }
  window.addEventListener("hashchange", route);
  render();
  renderCoverage();
  renderLadder();
  renderPrior();
  route();
})();
