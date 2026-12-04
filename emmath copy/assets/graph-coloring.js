/*
 * graph-coloring.js
 * Interactive vertex-colouring sandbox for "Explorations in Modern Mathematics",
 * Section 5.2 (Planar Graphs and Graph Coloring).
 *
 * Usage in PreTeXt:
 *   <interactive xml:id="gc-sandbox" aspect="4:5" source="js/graph-coloring.js">
 *     <slate surface="div" xml:id="gc-slate"/>
 *   </interactive>
 *
 * The script looks for a container element. It will use, in order:
 *   1. any element with the class "gc-mount"
 *   2. an element with id "gc-slate"
 *   3. the first div inside the enclosing interactive
 *
 * No external dependencies. Everything is plain SVG + DOM.
 *
 * Licence: released by the author under the same licence as the host text.
 */

(function () {
  "use strict";

  /* Rendered size of vertices and labels, in viewBox units. On a narrow
     screen the SVG is scaled down a lot, so these are enlarged to keep
     labels legible at the smaller rendered size. */
  var GEO = { r: 19, fs: 13, dot: 6 };
  function updateGeo() {
    var w = S.root ? S.root.clientWidth : 460;
    var narrow = w > 0 && w < 430;
    GEO.r = narrow ? 24 : 19;
    GEO.fs = narrow ? 17 : 13;
    GEO.dot = narrow ? 8 : 6;
  }
  function baseline(y) { return y + Math.round(GEO.fs * 0.36); }

  /* ---------- palette -------------------------------------------------- */
  /* Chosen to stay distinguishable under the most common forms of colour
     vision deficiency, and to remain legible when printed in greyscale
     (the lightness values are deliberately spread out).                    */
  var PALETTE = [
    { fill: "#3B6DB5", name: "blue" },
    { fill: "#E8A33D", name: "gold" },
    { fill: "#4E9E6A", name: "green" },
    { fill: "#B5487E", name: "magenta" },
    { fill: "#7C6BC4", name: "violet" },
    { fill: "#C2632F", name: "orange" }
  ];

  /* ---------- graph builders ------------------------------------------- */

  function ring(n, cx, cy, r, prefix, labels) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i * (2 * Math.PI / n);
      out.push({
        id: prefix + i,
        x: cx + r * Math.cos(a),
        y: cy + r * Math.sin(a),
        label: labels ? labels[i] : String(i + 1)
      });
    }
    return out;
  }

  function cycleGraph(n) {
    var nodes = ring(n, 230, 200, 145, "v");
    var edges = [];
    for (var i = 0; i < n; i++) edges.push([nodes[i].id, nodes[(i + 1) % n].id]);
    return {
      kind: "graph",
      name: "Cycle C" + n,
      nodes: nodes,
      edges: edges,
      chromatic: n % 2 === 0 ? 2 : 3,
      note: n % 2 === 0
        ? "Even cycle: two colours are enough."
        : "Odd cycle: two colours always fail somewhere, so three are needed."
    };
  }

  function completeGraph(n) {
    var nodes = ring(n, 230, 200, 145, "v");
    var edges = [];
    for (var i = 0; i < n; i++)
      for (var j = i + 1; j < n; j++) edges.push([nodes[i].id, nodes[j].id]);
    return {
      kind: "graph",
      name: "Complete graph K" + n,
      nodes: nodes,
      edges: edges,
      chromatic: n,
      note: "Every pair of vertices is adjacent, so every vertex needs its own colour."
    };
  }

  function wheelGraph(n) {
    var nodes = ring(n, 230, 200, 145, "v");
    nodes.push({ id: "hub", x: 230, y: 200, label: "h" });
    var edges = [];
    for (var i = 0; i < n; i++) {
      edges.push([nodes[i].id, nodes[(i + 1) % n].id]);
      edges.push(["hub", nodes[i].id]);
    }
    return {
      kind: "graph",
      name: "Wheel W" + n,
      nodes: nodes,
      edges: edges,
      chromatic: n % 2 === 0 ? 3 : 4,
      note: "The hub touches every rim vertex, so it always needs a colour the rim does not use."
    };
  }

  function petersenGraph() {
    var outer = ring(5, 230, 200, 150, "o");
    var inner = ring(5, 230, 200, 72, "i");
    for (var k = 0; k < 5; k++) inner[k].label = String(k + 6);
    var nodes = outer.concat(inner);
    var edges = [];
    for (var i = 0; i < 5; i++) {
      edges.push([outer[i].id, outer[(i + 1) % 5].id]);
      edges.push([outer[i].id, inner[i].id]);
      edges.push([inner[i].id, inner[(i + 2) % 5].id]);
    }
    return {
      kind: "graph",
      name: "Petersen graph",
      nodes: nodes,
      edges: edges,
      chromatic: 3,
      note: "Not planar, yet three colours suffice. Planarity and colourability are different questions."
    };
  }

  function k33Graph() {
    var nodes = [
      { id: "h1", x: 110, y: 110, label: "H1" },
      { id: "h2", x: 230, y: 110, label: "H2" },
      { id: "h3", x: 350, y: 110, label: "H3" },
      { id: "u1", x: 110, y: 290, label: "W" },
      { id: "u2", x: 230, y: 290, label: "G" },
      { id: "u3", x: 350, y: 290, label: "E" }
    ];
    var edges = [];
    ["h1", "h2", "h3"].forEach(function (h) {
      ["u1", "u2", "u3"].forEach(function (u) { edges.push([h, u]); });
    });
    return {
      kind: "graph",
      name: "K3,3 (houses and utilities)",
      nodes: nodes,
      edges: edges,
      chromatic: 2,
      note: "Not planar, but only two colours are needed. Houses take one colour, utilities the other."
    };
  }

  function examGraph() {
    var labels = ["Calc", "Stats", "Bio", "Chem", "Hist", "Art"];
    var nodes = ring(6, 230, 200, 145, "c", labels);
    var e = [
      ["c0", "c1"], ["c1", "c2"], ["c0", "c2"],
      ["c3", "c0"], ["c3", "c1"],
      ["c4", "c2"], ["c4", "c3"],
      ["c5", "c4"]
    ];
    return {
      kind: "graph",
      name: "Exam scheduling",
      nodes: nodes,
      edges: e,
      chromatic: 3,
      note: "Vertices are courses, edges mean a shared student. Colours are exam timeslots."
    };
  }

  /* ---------- map builders --------------------------------------------- */

  function westMap() {
    return {
      kind: "map",
      name: "Western states",
      chromatic: 4,
      note: "Nevada is ringed by five states that form an odd cycle, so this region needs four colours.",
      regions: [
        { id: "OR", label: "OR", lx: 110, ly: 78,
          points: "40,40 180,40 180,110 110,112 40,108" },
        { id: "ID", label: "ID", lx: 214, ly: 110,
          points: "180,110 180,40 205,35 212,75 250,80 252,150 185,150" },
        { id: "NV", label: "NV", lx: 148, ly: 163,
          points: "110,112 180,110 185,150 188,205 140,235 120,160" },
        { id: "CA", label: "CA", lx: 80, ly: 205,
          points: "40,108 110,112 120,160 140,235 120,300 60,285 32,190" },
        { id: "UT", label: "UT", lx: 216, ly: 185,
          points: "185,150 252,150 252,235 188,205" },
        { id: "AZ", label: "AZ", lx: 196, ly: 275,
          points: "120,300 140,235 188,205 252,235 252,320 130,320" },
        { id: "CO", label: "CO", lx: 296, ly: 192,
          points: "252,150 340,150 340,235 252,235" },
        { id: "NM", label: "NM", lx: 296, ly: 277,
          points: "252,235 340,235 340,320 252,320" }
      ],
      adjacency: [
        ["OR", "ID"], ["OR", "NV"], ["OR", "CA"],
        ["ID", "NV"], ["ID", "UT"],
        ["NV", "UT"], ["NV", "AZ"], ["NV", "CA"],
        ["CA", "AZ"],
        ["UT", "AZ"], ["UT", "CO"],
        ["AZ", "NM"],
        ["CO", "NM"]
      ]
    };
  }

  function midwestMap() {
    return {
      kind: "map",
      name: "Upper Midwest",
      chromatic: 3,
      note: "Iowa is ringed by six states forming an even cycle, so three colours are enough here.",
      regions: [
        { id: "SD", label: "SD", lx: 120, ly: 105, points: "56,60 180,58 180,144 108,146 54,142" },
        { id: "MN", label: "MN", lx: 232, ly: 95, points: "180,38 286,45 282,142 180,144" },
        { id: "WI", label: "WI", lx: 322, ly: 110, points: "286,45 368,62 364,152 285,175 282,142" },
        { id: "IA", label: "IA", lx: 196, ly: 184, points: "108,146 282,142 285,175 288,212 112,222" },
        { id: "NE", label: "NE", lx: 70, ly: 198, points: "28,142 108,146 112,222 116,258 30,250" },
        { id: "IL", label: "IL", lx: 322, ly: 238, points: "285,175 364,152 358,302 290,308 288,212" },
        { id: "MO", label: "MO", lx: 200, ly: 265, points: "112,222 288,212 290,308 200,314 118,300 116,258" }
      ],
      adjacency: [
        ["IA", "MN"], ["IA", "WI"], ["IA", "IL"], ["IA", "MO"], ["IA", "NE"], ["IA", "SD"],
        ["MN", "SD"], ["MN", "WI"],
        ["WI", "IL"],
        ["IL", "MO"],
        ["MO", "NE"],
        ["NE", "SD"]
      ]
    };
  }

  /* ---------- registry -------------------------------------------------- */

  var PRESETS = [
    { key: "cycle",   label: "Cycle Cn",   param: { min: 3, max: 10, val: 5, label: "n" }, build: cycleGraph },
    { key: "wheel",   label: "Wheel Wn",   param: { min: 3, max: 9,  val: 5, label: "rim" }, build: wheelGraph },
    { key: "complete",label: "Complete Kn",param: { min: 3, max: 6,  val: 5, label: "n" }, build: completeGraph },
    { key: "petersen",label: "Petersen",   build: petersenGraph },
    { key: "k33",     label: "K3,3",       build: k33Graph },
    { key: "exam",    label: "Exams",       build: examGraph },
    { key: "west",    label: "West US",     build: westMap },
    { key: "midwest", label: "Midwest",     build: midwestMap }
  ];

  /* ---------- state ----------------------------------------------------- */

  var S = {
    preset: "cycle",
    param: 5,
    budget: 3,
    colors: {},
    revealed: false,
    overlay: false,
    root: null
  };

  function currentPreset() {
    for (var i = 0; i < PRESETS.length; i++)
      if (PRESETS[i].key === S.preset) return PRESETS[i];
    return PRESETS[0];
  }

  function build() {
    var p = currentPreset();
    return p.param ? p.build(S.param) : p.build();
  }

  /* ---------- helpers --------------------------------------------------- */

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function centroidOf(region) {
    return { x: region.lx, y: region.ly };
  }

  /* ---------- rendering: node-link graphs ------------------------------- */

  function renderGraph(g) {
    var svg = "", conflicts = 0, colored = 0, i;

    for (i = 0; i < g.edges.length; i++) {
      var a = byId(g.nodes, g.edges[i][0]), b = byId(g.nodes, g.edges[i][1]);
      var ca = S.colors[a.id] || 0, cb = S.colors[b.id] || 0;
      var bad = ca > 0 && cb > 0 && ca === cb;
      if (bad) conflicts++;
      svg += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y +
        '" stroke="' + (bad ? "#C0392B" : "var(--gc-edge)") + '" stroke-width="' + (bad ? 4 : 1.6) +
        '"' + (bad ? ' stroke-dasharray="7 4"' : "") + ' />';
    }

    for (i = 0; i < g.nodes.length; i++) {
      var nd = g.nodes[i];
      var ci = S.colors[nd.id] || 0;
      if (ci > 0) colored++;
      var fill = ci > 0 ? PALETTE[ci - 1].fill : "var(--gc-node-bg)";
      var txt = ci > 0 ? "#ffffff" : "var(--gc-fg-soft)";
      var aria = nd.label + ", " + (ci > 0 ? PALETTE[ci - 1].name : "uncoloured");
      svg += '<g class="gc-hit" role="button" tabindex="0" aria-label="' + esc(aria) +
        '" data-node="' + esc(nd.id) + '">' +
        '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="' + GEO.r + '" fill="' + fill +
        '" stroke="' + (ci > 0 ? fill : "var(--gc-edge)") + '" stroke-width="1.6" />' +
        '<text x="' + nd.x + '" y="' + baseline(nd.y) + '" text-anchor="middle" font-size="' + GEO.fs + '" ' +
        'fill="' + txt + '" pointer-events="none">' + esc(nd.label) + '</text></g>';
    }
    return { svg: svg, conflicts: conflicts, colored: colored, total: g.nodes.length };
  }

  /* ---------- rendering: maps ------------------------------------------- */

  function renderMap(g) {
    var svg = "", conflicts = 0, colored = 0, i;

    for (i = 0; i < g.regions.length; i++) {
      var rg = g.regions[i];
      var ci = S.colors[rg.id] || 0;
      if (ci > 0) colored++;
      var fill = ci > 0 ? PALETTE[ci - 1].fill : "var(--gc-node-bg)";
      var txt = ci > 0 ? "#ffffff" : "var(--gc-fg-soft)";
      var aria = rg.label + ", " + (ci > 0 ? PALETTE[ci - 1].name : "uncoloured");
      svg += '<g class="gc-hit" role="button" tabindex="0" aria-label="' + esc(aria) +
        '" data-node="' + esc(rg.id) + '">' +
        '<polygon points="' + rg.points + '" fill="' + fill +
        '" stroke="var(--gc-fg)" stroke-width="1.2" stroke-linejoin="round" />' +
        '<text x="' + rg.lx + '" y="' + baseline(rg.ly) + '" text-anchor="middle" font-size="' + GEO.fs + '" ' +
        'fill="' + txt + '" pointer-events="none">' + esc(rg.label) + '</text></g>';
    }

    /* dual-graph overlay and conflict markers sit above the polygons */
    var over = "";
    for (i = 0; i < g.adjacency.length; i++) {
      var ra = byId(g.regions, g.adjacency[i][0]);
      var rb = byId(g.regions, g.adjacency[i][1]);
      var pa = centroidOf(ra), pb = centroidOf(rb);
      var ca = S.colors[ra.id] || 0, cb = S.colors[rb.id] || 0;
      var bad = ca > 0 && cb > 0 && ca === cb;
      if (bad) conflicts++;
      if (bad) {
        over += '<line x1="' + pa.x + '" y1="' + pa.y + '" x2="' + pb.x + '" y2="' + pb.y +
          '" stroke="#C0392B" stroke-width="4" stroke-dasharray="7 4" pointer-events="none" />';
      } else if (S.overlay) {
        over += '<line x1="' + pa.x + '" y1="' + pa.y + '" x2="' + pb.x + '" y2="' + pb.y +
          '" stroke="var(--gc-fg)" stroke-width="1.6" opacity="0.75" pointer-events="none" />';
      }
    }
    if (S.overlay) {
      for (i = 0; i < g.regions.length; i++) {
        var c = centroidOf(g.regions[i]);
        over += '<circle cx="' + c.x + '" cy="' + c.y + '" r="' + GEO.dot + '" fill="var(--gc-fg)" ' +
          'stroke="var(--gc-bg)" stroke-width="2" pointer-events="none" />';
      }
    }
    return { svg: svg + over, conflicts: conflicts, colored: colored, total: g.regions.length };
  }

  /* ---------- main draw -------------------------------------------------- */

  function draw() {
    updateGeo();
    var g = build();
    var r = g.kind === "map" ? renderMap(g) : renderGraph(g);
    var root = S.root;

    root.querySelector(".gc-canvas").innerHTML =
      '<svg viewBox="0 0 460 400" width="100%" style="max-width:460px;height:auto;display:block;margin:0 auto" ' +
      'role="group" aria-label="' + esc(g.name) + ' colouring canvas">' + r.svg + "</svg>";

    /* swatch legend */
    var sw = "";
    for (var i = 0; i < S.budget; i++) {
      sw += '<span class="gc-swatch" style="background:' + PALETTE[i].fill + '"></span>';
    }
    root.querySelector(".gc-swatches").innerHTML = sw;

    /* status line */
    var msg;
    if (r.conflicts > 0) {
      msg = '<strong class="gc-bad">' + r.conflicts + " conflicting border" +
        (r.conflicts === 1 ? "" : "s") + "</strong> &middot; " + r.colored + "/" + r.total + " filled";
    } else if (r.colored < r.total) {
      msg = "No conflicts yet &middot; " + r.colored + "/" + r.total + " filled";
    } else {
      msg = '<strong class="gc-good">Valid colouring using ' + S.budget + " colour" +
        (S.budget === 1 ? "" : "s") + ".</strong>";
    }
    root.querySelector(".gc-status").innerHTML = msg;

    /* reveal panel */
    var rev = root.querySelector(".gc-reveal");
    if (S.revealed) {
      rev.style.display = "block";
      rev.innerHTML = "<strong>" + esc(g.name) + "</strong> has chromatic number " +
        g.chromatic + ". " + esc(g.note || "");
    } else {
      rev.style.display = "none";
      rev.innerHTML = "";
    }

    /* map-only overlay toggle */
    root.querySelector(".gc-overlay-wrap").style.display = g.kind === "map" ? "inline-flex" : "none";

    /* parameter slider visibility */
    var p = currentPreset();
    var pw = root.querySelector(".gc-param-wrap");
    if (p.param) {
      pw.style.display = "flex";
      var sl = root.querySelector(".gc-param");
      sl.min = p.param.min; sl.max = p.param.max; sl.value = S.param;
      root.querySelector(".gc-param-label").textContent = p.param.label;
      root.querySelector(".gc-param-out").textContent = S.param;
    } else {
      pw.style.display = "none";
    }

    /* preset button states */
    var btns = root.querySelectorAll(".gc-preset");
    for (var k = 0; k < btns.length; k++) {
      var on = btns[k].getAttribute("data-preset") === S.preset;
      btns[k].setAttribute("aria-pressed", on ? "true" : "false");
      btns[k].className = "gc-preset" + (on ? " gc-on" : "");
    }
  }

  /* ---------- interaction ------------------------------------------------ */

  function bump(id) {
    var cur = S.colors[id] || 0;
    S.colors[id] = (cur + 1) % (S.budget + 1);
    draw();
  }

  function resetColors() {
    S.colors = {};
    S.revealed = false;
  }

  function wire(root) {
    root.addEventListener("click", function (ev) {
      var hit = ev.target.closest ? ev.target.closest(".gc-hit") : null;
      if (hit) { bump(hit.getAttribute("data-node")); return; }

      var pb = ev.target.closest ? ev.target.closest(".gc-preset") : null;
      if (pb) {
        S.preset = pb.getAttribute("data-preset");
        var p = currentPreset();
        if (p.param) S.param = p.param.val;
        S.overlay = false;
        var ov = root.querySelector(".gc-overlay");
        if (ov) ov.checked = false;
        resetColors();
        draw();
        return;
      }

      if (ev.target.closest && ev.target.closest(".gc-reset")) { resetColors(); draw(); return; }
      if (ev.target.closest && ev.target.closest(".gc-revealbtn")) {
        S.revealed = !S.revealed; draw(); return;
      }
    });

    root.addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      var hit = ev.target.closest ? ev.target.closest(".gc-hit") : null;
      if (hit) { ev.preventDefault(); bump(hit.getAttribute("data-node")); }
    });

    root.querySelector(".gc-param").addEventListener("input", function () {
      S.param = parseInt(this.value, 10);
      resetColors();
      draw();
    });

    root.querySelector(".gc-budget").addEventListener("input", function () {
      S.budget = parseInt(this.value, 10);
      root.querySelector(".gc-budget-out").textContent = S.budget;
      for (var id in S.colors) {
        if (S.colors[id] > S.budget) S.colors[id] = 0;
      }
      draw();
    });

    root.querySelector(".gc-overlay").addEventListener("change", function () {
      S.overlay = this.checked;
      draw();
    });
  }

  /* ---------- markup + styles -------------------------------------------- */

  var CSS = [
    ".gc-wrap{--gc-bg:#ffffff;--gc-fg:#222222;--gc-fg-soft:#555555;--gc-edge:#8a8a8a;",
    "--gc-node-bg:#f2f2f2;font-size:15px;line-height:1.5;color:var(--gc-fg);max-width:100%;}",
    "@media (prefers-color-scheme: dark){.gc-wrap{--gc-bg:#1e1e1e;--gc-fg:#e8e8e8;",
    "--gc-fg-soft:#bdbdbd;--gc-edge:#9a9a9a;--gc-node-bg:#333333;}}",
    /* min-width:0 lets flex children shrink below their intrinsic width,
       which is what stops range inputs from forcing the row wider than
       the screen. Buttons opt out so they wrap instead of clipping. */
    ".gc-wrap *{box-sizing:border-box;min-width:0;}",
    ".gc-wrap svg{max-width:100%;height:auto;}",
    ".gc-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px;}",
    ".gc-preset{flex:0 0 auto;font:inherit;font-size:13px;padding:5px 10px;",
    "border:1px solid var(--gc-edge);border-radius:6px;background:transparent;",
    "color:var(--gc-fg);cursor:pointer;}",
    ".gc-preset:hover{background:var(--gc-node-bg);}",
    ".gc-preset.gc-on{border-color:#3B6DB5;color:#3B6DB5;border-width:2px;padding:4px 9px;}",
    ".gc-slider-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;}",
    ".gc-slider-row label{flex:0 0 auto;font-size:14px;color:var(--gc-fg-soft);}",
    ".gc-slider-row input[type=range]{flex:1 1 120px;min-width:0;max-width:240px;}",
    ".gc-out{flex:0 0 auto;font-size:14px;}",
    ".gc-swatches{display:inline-flex;gap:4px;flex:0 0 auto;}",
    ".gc-swatch{width:14px;height:14px;border-radius:3px;display:inline-block;flex:0 0 auto;}",
    ".gc-canvas{margin:6px 0 10px;}",
    ".gc-hit{cursor:pointer;}",
    ".gc-hit:focus{outline:2px solid #3B6DB5;outline-offset:2px;}",
    ".gc-status{font-size:14px;flex:1 1 170px;min-height:1.5em;}",
    ".gc-bad{color:#C0392B;font-weight:normal;}",
    ".gc-good{color:#2E7D4F;font-weight:normal;}",
    ".gc-reveal{margin-top:10px;padding:9px 12px;border-left:3px solid #3B6DB5;",
    "background:var(--gc-node-bg);font-size:14px;}",
    ".gc-foot{display:flex;flex-wrap:wrap;gap:10px;align-items:center;",
    "justify-content:space-between;}",
    ".gc-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}",
    ".gc-act{flex:0 0 auto;font:inherit;font-size:13px;padding:5px 10px;",
    "border:1px solid var(--gc-edge);border-radius:6px;background:transparent;",
    "color:var(--gc-fg);cursor:pointer;}",
    ".gc-act:hover{background:var(--gc-node-bg);}",
    ".gc-overlay-wrap{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;",
    "font-size:13px;color:var(--gc-fg-soft);}",
    ".gc-hint{font-size:13px;color:var(--gc-fg-soft);margin:0 0 8px;}",
    "@media (max-width:430px){",
    ".gc-wrap{font-size:14px;}",
    ".gc-preset{font-size:12px;padding:4px 8px;}",
    ".gc-preset.gc-on{padding:3px 7px;}",
    ".gc-hint{font-size:12px;}",
    ".gc-foot{flex-direction:column;align-items:stretch;}",
    ".gc-slider-row label{font-size:13px;}",
    "}"
  ].join("");

  var HTML = [
    '<div class="gc-row" role="group" aria-label="Choose a graph">',
    PRESETS.map(function (p) {
      return '<button type="button" class="gc-preset" data-preset="' + p.key +
        '" aria-pressed="false">' + esc(p.label) + "</button>";
    }).join(""),
    "</div>",
    '<p class="gc-hint">Tap a vertex or region to change its colour. ',
    "Clashing neighbours are joined by a red dashed line.</p>",
    '<div class="gc-slider-row gc-param-wrap">',
    '<label class="gc-param-label">n</label>',
    '<input type="range" class="gc-param" min="3" max="10" step="1" value="5" />',
    '<span class="gc-out gc-param-out">5</span></div>',
    '<div class="gc-slider-row">',
    "<label>Colours allowed</label>",
    '<input type="range" class="gc-budget" min="2" max="6" step="1" value="3" />',
    '<span class="gc-out gc-budget-out">3</span>',
    '<span class="gc-swatches"></span></div>',
    '<div class="gc-canvas"></div>',
    '<div class="gc-foot">',
    '<div class="gc-status"></div>',
    '<div class="gc-actions">',
    '<label class="gc-overlay-wrap"><input type="checkbox" class="gc-overlay" /> Show dual graph</label> ',
    '<button type="button" class="gc-act gc-reset">Reset</button> ',
    '<button type="button" class="gc-act gc-revealbtn">Chromatic number</button>',
    "</div></div>",
    '<div class="gc-reveal" role="status" style="display:none"></div>'
  ].join("");

  /* ---------- boot -------------------------------------------------------- */

  function findMount() {
    var el = document.querySelector(".gc-mount");
    if (el) return el;
    el = document.getElementById("gc-slate");
    if (el) return el;
    el = document.querySelector(".interactive-container div, .ptx-interactive div");
    return el;
  }

  function init() {
    var mount = findMount();
    if (!mount) return;
    if (mount.getAttribute("data-gc-ready") === "1") return;
    mount.setAttribute("data-gc-ready", "1");

    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    mount.classList.add("gc-wrap");
    mount.innerHTML = HTML;
    S.root = mount;
    wire(mount);
    draw();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* Re-render when the frame crosses the narrow/wide boundary, so vertex
     labels stay legible after a rotation or resize. Colours are preserved
     because draw() reads from state rather than from the DOM. */
  var rt;
  window.addEventListener("resize", function () {
    if (!S.root) return;
    clearTimeout(rt);
    rt = setTimeout(function () { draw(); }, 150);
  });
})();
