/*
 * graph-planarity.js
 * Interactive planarity explorer for "Explorations in Modern Mathematics",
 * Section 5.2 (Planar Graphs and Graph Coloring).
 *
 * Drag vertices to try to remove every edge crossing. The widget counts
 * crossings live, marks them, remembers the best result so far, and — once a
 * crossing-free drawing is found — reports V, E, F and checks Euler's formula.
 *
 * Usage in PreTeXt:
 *   <interactive xml:id="int-graph-planarity" platform="javascript"
 *                width="100%" aspect="10:14" source="graph-planarity.js">
 *     <slate xml:id="gp-slate" surface="div" aspect="10:13"/>
 *   </interactive>
 *
 * Mount point resolution, in order:
 *   1. any element with class "gp-mount"
 *   2. an element with id "gp-slate"
 *   3. the first div inside the enclosing interactive
 *
 * No external dependencies.
 */

(function () {
  "use strict";

  var VBW = 460, VBH = 420, PAD = 30;

  /* Vertex and label size in viewBox units; enlarged on narrow screens so
     they stay legible (and tappable) once the SVG is scaled down. */
  var GEO = { r: 17, fs: 13, dot: 5.5 };
  function updateGeo() {
    var w = S.root ? S.root.clientWidth : 460;
    var narrow = w > 0 && w < 430;
    GEO.r = narrow ? 23 : 17;
    GEO.fs = narrow ? 17 : 13;
    GEO.dot = narrow ? 7.5 : 5.5;
  }
  function baseline(y) { return y + Math.round(GEO.fs * 0.36); }
  var SVGNS = "http://www.w3.org/2000/svg";

  /* ---------- geometry helpers ------------------------------------------ */

  function orient(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  /* Proper crossing only: interiors meet, shared endpoints do not count. */
  function properCross(p1, p2, p3, p4) {
    var d1 = orient(p3.x, p3.y, p4.x, p4.y, p1.x, p1.y);
    var d2 = orient(p3.x, p3.y, p4.x, p4.y, p2.x, p2.y);
    var d3 = orient(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
    var d4 = orient(p1.x, p1.y, p2.x, p2.y, p4.x, p4.y);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
      /* d1 and d2 measure p1 and p2 against the line p3-p4, so d1/(d1-d2)
         is the parameter along p1->p2. Using d3/(d3-d4) here would be the
         parameter along p3->p4 and puts the marker in the wrong place. */
      var t = d1 / (d1 - d2);
      return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
    }
    return null;
  }

  function ringPts(n, cx, cy, r, rot) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = (rot === undefined ? -Math.PI / 2 : rot) + i * (2 * Math.PI / n);
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return out;
  }

  function mkNodes(pts, labels, prefix) {
    return pts.map(function (p, i) {
      return { id: (prefix || "v") + i, x: p.x, y: p.y,
               label: labels ? labels[i] : String(i + 1) };
    });
  }

  function allPairs(ids) {
    var e = [];
    for (var i = 0; i < ids.length; i++)
      for (var j = i + 1; j < ids.length; j++) e.push([ids[i], ids[j]]);
    return e;
  }

  /* ---------- presets ---------------------------------------------------- */
  /* Each starts in a deliberately tangled layout so there is work to do.    */

  function pK4() {
    var nodes = mkNodes([{x:130,y:110},{x:330,y:110},{x:330,y:300},{x:130,y:300}]);
    return {
      name: "K4", nodes: nodes, edges: allPairs(["v0","v1","v2","v3"]),
      planar: true, crossingNumber: 0, faces: 4,
      note: "Drag any one vertex inside the triangle formed by the other three."
    };
  }

  function pK5() {
    var nodes = mkNodes(ringPts(5, 230, 205, 145));
    return {
      name: "K5", nodes: nodes, edges: allPairs(["v0","v1","v2","v3","v4"]),
      planar: false, crossingNumber: 1,
      note: "One crossing is the best possible, so its crossing number is 1."
    };
  }

  function pK33() {
    var nodes = mkNodes(
      [{x:110,y:115},{x:230,y:115},{x:350,y:115},
       {x:110,y:305},{x:230,y:305},{x:350,y:305}],
      ["A","B","C","W","G","E"]);
    var e = [];
    ["v0","v1","v2"].forEach(function (h) {
      ["v3","v4","v5"].forEach(function (u) { e.push([h, u]); });
    });
    return {
      name: "K3,3 (utilities)", nodes: nodes, edges: e,
      planar: false, crossingNumber: 1,
      note: "Its crossing number is 1. This is exactly the utilities problem: three houses, three services."
    };
  }

  function pK23() {
    var nodes = mkNodes(
      [{x:110,y:140},{x:110,y:280},{x:330,y:110},{x:330,y:205},{x:330,y:305}],
      ["A","B","1","2","3"]);
    var e = [];
    ["v0","v1"].forEach(function (h) {
      ["v2","v3","v4"].forEach(function (u) { e.push([h, u]); });
    });
    return {
      name: "K2,3", nodes: nodes, edges: e,
      planar: true, crossingNumber: 0, faces: 3,
      note: "Unlike its bigger sibling K3,3, it can be drawn without crossings."
    };
  }

  function pPrism() {
    var nodes = mkNodes(
      [{x:230,y:75},{x:385,y:330},{x:75,y:330},
       {x:230,y:295},{x:150,y:160},{x:310,y:160}]);
    var e = [["v0","v1"],["v1","v2"],["v2","v0"],
             ["v3","v4"],["v4","v5"],["v5","v3"],
             ["v0","v3"],["v1","v4"],["v2","v5"]];
    return {
      name: "Triangular prism", nodes: nodes, edges: e,
      planar: true, crossingNumber: 0, faces: 5,
      note: "It is the skeleton of a solid prism, so it can be drawn as nested triangles."
    };
  }

  function pCube() {
    var outer = ringPts(4, 230, 205, 165, -Math.PI / 4);
    var inner = ringPts(4, 230, 205, 95, 0);
    var nodes = mkNodes(outer.concat(inner));
    var e = [];
    for (var i = 0; i < 4; i++) {
      e.push(["v" + i, "v" + ((i + 1) % 4)]);
      e.push(["v" + (4 + i), "v" + (4 + (i + 1) % 4)]);
      e.push(["v" + i, "v" + (4 + (i + 1) % 4)]);   /* offset rungs = tangled */
    }
    return {
      name: "Cube", nodes: nodes, edges: e,
      planar: true, crossingNumber: 0, faces: 6,
      note: "The skeleton of a cube, drawable as one square nested inside another."
    };
  }

  function pOcta() {
    var nodes = mkNodes(ringPts(6, 230, 205, 150));
    /* octahedron = K(2,2,2): all pairs except the three "antipodal" ones */
    var e = allPairs(["v0","v1","v2","v3","v4","v5"]).filter(function (p) {
      var k = p[0] + "-" + p[1];
      return k !== "v0-v3" && k !== "v1-v4" && k !== "v2-v5";
    });
    return {
      name: "Octahedron", nodes: nodes, edges: e,
      planar: true, crossingNumber: 0, faces: 8,
      note: "Every vertex has degree 4, and it is the skeleton of a solid octahedron."
    };
  }

  function pPetersen() {
    var outer = ringPts(5, 230, 205, 158);
    var inner = ringPts(5, 230, 205, 76);
    var nodes = mkNodes(outer.concat(inner));
    var e = [];
    for (var i = 0; i < 5; i++) {
      e.push(["v" + i, "v" + ((i + 1) % 5)]);
      e.push(["v" + i, "v" + (5 + i)]);
      e.push(["v" + (5 + i), "v" + (5 + (i + 2) % 5)]);
    }
    return {
      name: "Petersen graph", nodes: nodes, edges: e,
      planar: false, crossingNumber: 2,
      note: "Two crossings is the best possible; it hides a subdivided K3,3 inside."
    };
  }

  var PRESETS = [
    { key: "k4",       label: "K4",        build: pK4 },
    { key: "k23",      label: "K2,3",      build: pK23 },
    { key: "prism",    label: "Prism",     build: pPrism },
    { key: "cube",     label: "Cube",      build: pCube },
    { key: "octa",     label: "Octa",      build: pOcta },
    { key: "k33",      label: "K3,3",      build: pK33 },
    { key: "k5",       label: "K5",        build: pK5 },
    { key: "petersen", label: "Petersen",  build: pPetersen }
  ];

  /* ---------- state ------------------------------------------------------ */

  var S = { key: "k4", g: null, best: Infinity, revealed: false, root: null,
            svg: null, edgeEls: [], nodeEls: {}, crossLayer: null, drag: null };

  function loadPreset(key) {
    S.key = key;
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].key === key) { S.g = PRESETS[i].build(); break; }
    }
    S.best = Infinity;
    S.revealed = false;
  }

  function nodeById(id) {
    var ns = S.g.nodes;
    for (var i = 0; i < ns.length; i++) if (ns[i].id === id) return ns[i];
    return null;
  }

  /* ---------- crossing computation --------------------------------------- */

  function crossings() {
    var e = S.g.edges, out = [];
    for (var i = 0; i < e.length; i++) {
      for (var j = i + 1; j < e.length; j++) {
        var a = e[i], b = e[j];
        if (a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1]) continue;
        var pt = properCross(nodeById(a[0]), nodeById(a[1]),
                             nodeById(b[0]), nodeById(b[1]));
        if (pt) out.push({ x: pt.x, y: pt.y, i: i, j: j });
      }
    }
    return out;
  }

  /* ---------- svg construction ------------------------------------------- */

  function el(name, attrs) {
    var n = document.createElementNS(SVGNS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function buildSvg() {
    var svg = el("svg", {
      viewBox: "0 0 " + VBW + " " + VBH,
      width: "100%",
      role: "application",
      "aria-label": "Draggable graph. Move vertices to remove edge crossings."
    });
    svg.style.cssText = "max-width:" + VBW + "px;height:auto;display:block;margin:0 auto;";

    var edgeLayer = el("g", {});
    S.edgeEls = S.g.edges.map(function (pair) {
      var a = nodeById(pair[0]), b = nodeById(pair[1]);
      var ln = el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y,
                            "stroke-width": 2, "stroke-linecap": "round" });
      edgeLayer.appendChild(ln);
      return ln;
    });
    svg.appendChild(edgeLayer);

    S.crossLayer = el("g", { "pointer-events": "none" });
    svg.appendChild(S.crossLayer);

    var nodeLayer = el("g", {});
    S.nodeEls = {};
    S.g.nodes.forEach(function (nd) {
      var grp = el("g", { class: "gp-node", tabindex: "0", role: "button",
                          "data-id": nd.id,
                          "aria-label": "Vertex " + nd.label +
                            ". Drag, or use arrow keys to move." });
      var c = el("circle", { cx: nd.x, cy: nd.y, r: GEO.r });
      var t = el("text", { x: nd.x, y: baseline(nd.y), "text-anchor": "middle",
                           "font-size": GEO.fs, "pointer-events": "none" });
      t.textContent = nd.label;
      grp.appendChild(c); grp.appendChild(t);
      nodeLayer.appendChild(grp);
      S.nodeEls[nd.id] = { g: grp, c: c, t: t };
    });
    svg.appendChild(nodeLayer);

    S.svg = svg;
    return svg;
  }

  function moveNode(nd, x, y) {
    nd.x = Math.max(PAD, Math.min(VBW - PAD, x));
    nd.y = Math.max(PAD, Math.min(VBH - PAD, y));
    var refs = S.nodeEls[nd.id];
    refs.c.setAttribute("cx", nd.x);
    refs.c.setAttribute("cy", nd.y);
    refs.t.setAttribute("x", nd.x);
    refs.t.setAttribute("y", baseline(nd.y));
    S.g.edges.forEach(function (pair, i) {
      if (pair[0] === nd.id) {
        S.edgeEls[i].setAttribute("x1", nd.x); S.edgeEls[i].setAttribute("y1", nd.y);
      } else if (pair[1] === nd.id) {
        S.edgeEls[i].setAttribute("x2", nd.x); S.edgeEls[i].setAttribute("y2", nd.y);
      }
    });
  }

  /* ---------- refresh ----------------------------------------------------- */

  function refresh() {
    updateGeo();
    S.g.nodes.forEach(function (nd) {
      var refs = S.nodeEls[nd.id];
      if (!refs) return;
      refs.c.setAttribute("r", GEO.r);
      refs.t.setAttribute("font-size", GEO.fs);
      refs.t.setAttribute("y", baseline(nd.y));
    });
    var xs = crossings();
    var n = xs.length;
    if (n < S.best) S.best = n;

    var hot = {};
    xs.forEach(function (c) { hot[c.i] = 1; hot[c.j] = 1; });
    S.edgeEls.forEach(function (ln, i) {
      ln.setAttribute("stroke", hot[i] ? "#C0392B" : "var(--gp-edge)");
      ln.setAttribute("stroke-width", hot[i] ? 2.6 : 2);
    });

    while (S.crossLayer.firstChild) S.crossLayer.removeChild(S.crossLayer.firstChild);
    xs.forEach(function (c) {
      S.crossLayer.appendChild(el("circle", {
        cx: c.x, cy: c.y, r: GEO.dot, fill: "#C0392B",
        stroke: "var(--gp-bg)", "stroke-width": 2
      }));
    });

    var root = S.root;
    var msg;
    if (n === 0) {
      var V = S.g.nodes.length, E = S.g.edges.length, F = E - V + 2;
      msg = '<strong class="gp-good">No crossings &mdash; this drawing is planar.</strong>' +
            '<br/><span class="gp-euler">V = ' + V + ", E = " + E + ", F = " + F +
            ", so V &minus; E + F = " + (V - E + F) + ".</span>";
    } else {
      msg = "Crossings: <strong>" + n + "</strong>" +
            (S.best < Infinity && S.best !== n ? " &middot; best so far: " + S.best : "");
    }
    root.querySelector(".gp-status").innerHTML = msg;

    var rev = root.querySelector(".gp-reveal");
    if (S.revealed) {
      rev.style.display = "block";
      var head = S.g.planar
        ? "<strong>" + S.g.name + "</strong> is planar. "
        : "<strong>" + S.g.name + "</strong> is not planar. ";
      rev.innerHTML = head + S.g.note;
    } else {
      rev.style.display = "none";
    }

    var btns = root.querySelectorAll(".gp-preset");
    for (var k = 0; k < btns.length; k++) {
      var on = btns[k].getAttribute("data-preset") === S.key;
      btns[k].className = "gp-preset" + (on ? " gp-on" : "");
      btns[k].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  /* ---------- interaction --------------------------------------------------- */

  function svgPoint(evt) {
    var r = S.svg.getBoundingClientRect();
    return { x: (evt.clientX - r.left) / r.width * VBW,
             y: (evt.clientY - r.top) / r.height * VBH };
  }

  function wireSvg() {
    S.svg.addEventListener("pointerdown", function (ev) {
      var g = ev.target.closest ? ev.target.closest(".gp-node") : null;
      if (!g) return;
      ev.preventDefault();
      S.drag = g.getAttribute("data-id");
      g.classList.add("gp-dragging");
      if (S.svg.setPointerCapture) S.svg.setPointerCapture(ev.pointerId);
    });

    S.svg.addEventListener("pointermove", function (ev) {
      if (!S.drag) return;
      ev.preventDefault();
      var p = svgPoint(ev);
      moveNode(nodeById(S.drag), p.x, p.y);
      refresh();
    });

    function endDrag() {
      if (!S.drag) return;
      var refs = S.nodeEls[S.drag];
      if (refs) refs.g.classList.remove("gp-dragging");
      S.drag = null;
    }
    S.svg.addEventListener("pointerup", endDrag);
    S.svg.addEventListener("pointercancel", endDrag);

    S.svg.addEventListener("keydown", function (ev) {
      var g = ev.target.closest ? ev.target.closest(".gp-node") : null;
      if (!g) return;
      var step = ev.shiftKey ? 2 : 10, dx = 0, dy = 0;
      if (ev.key === "ArrowLeft") dx = -step;
      else if (ev.key === "ArrowRight") dx = step;
      else if (ev.key === "ArrowUp") dy = -step;
      else if (ev.key === "ArrowDown") dy = step;
      else return;
      ev.preventDefault();
      var nd = nodeById(g.getAttribute("data-id"));
      moveNode(nd, nd.x + dx, nd.y + dy);
      refresh();
    });
  }

  function remount() {
    var holder = S.root.querySelector(".gp-canvas");
    while (holder.firstChild) holder.removeChild(holder.firstChild);
    holder.appendChild(buildSvg());
    wireSvg();
    refresh();
  }

  function scramble() {
    S.g.nodes.forEach(function (nd) {
      moveNode(nd,
        PAD + Math.random() * (VBW - 2 * PAD),
        PAD + Math.random() * (VBH - 2 * PAD));
    });
    refresh();
  }

  /* ---------- markup + styles ------------------------------------------------ */

  var CSS = [
    ".gp-wrap{--gp-bg:#ffffff;--gp-fg:#222222;--gp-fg-soft:#555555;--gp-edge:#6f6f6f;",
    "--gp-node:#3B6DB5;--gp-panel:#f2f2f2;font-size:15px;line-height:1.5;",
    "color:var(--gp-fg);max-width:100%;}",
    "@media (prefers-color-scheme: dark){.gp-wrap{--gp-bg:#1e1e1e;--gp-fg:#e8e8e8;",
    "--gp-fg-soft:#bdbdbd;--gp-edge:#a2a2a2;--gp-node:#6f9ede;--gp-panel:#333333;}}",
    /* min-width:0 lets flex children shrink below intrinsic width; buttons
       opt back out so they wrap onto a new line rather than clipping. */
    ".gp-wrap *{box-sizing:border-box;min-width:0;}",
    ".gp-wrap svg{max-width:100%;height:auto;}",
    ".gp-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 10px;}",
    ".gp-preset{flex:0 0 auto;font:inherit;font-size:13px;padding:5px 10px;",
    "border:1px solid var(--gp-edge);border-radius:6px;background:transparent;",
    "color:var(--gp-fg);cursor:pointer;}",
    ".gp-preset:hover{background:var(--gp-panel);}",
    ".gp-preset.gp-on{border-color:#3B6DB5;color:#3B6DB5;border-width:2px;padding:4px 9px;}",
    ".gp-hint{font-size:13px;color:var(--gp-fg-soft);margin:0 0 8px;}",
    ".gp-canvas{margin:4px 0 10px;}",
    /* touch-action on the vertices alone: dragging a vertex never scrolls
       the page, but a finger on blank canvas still can. */
    ".gp-node{cursor:grab;touch-action:none;}",
    ".gp-node circle{fill:var(--gp-node);stroke:var(--gp-node);stroke-width:1.5;}",
    ".gp-node text{fill:#ffffff;}",
    ".gp-node:focus{outline:none;}",
    ".gp-node:focus circle{stroke:var(--gp-fg);stroke-width:3;}",
    ".gp-node.gp-dragging{cursor:grabbing;}",
    ".gp-node.gp-dragging circle{stroke:var(--gp-fg);stroke-width:3;}",
    ".gp-foot{display:flex;flex-wrap:wrap;gap:10px;align-items:center;",
    "justify-content:space-between;}",
    ".gp-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}",
    ".gp-status{font-size:14px;flex:1 1 170px;min-height:2.6em;}",
    ".gp-good{color:#2E7D4F;font-weight:normal;}",
    ".gp-euler{font-size:13px;color:var(--gp-fg-soft);}",
    ".gp-act{flex:0 0 auto;font:inherit;font-size:13px;padding:5px 10px;",
    "border:1px solid var(--gp-edge);border-radius:6px;background:transparent;",
    "color:var(--gp-fg);cursor:pointer;}",
    ".gp-act:hover{background:var(--gp-panel);}",
    ".gp-reveal{margin-top:10px;padding:9px 12px;border-left:3px solid #3B6DB5;",
    "background:var(--gp-panel);font-size:14px;}",
    "@media (max-width:430px){",
    ".gp-wrap{font-size:14px;}",
    ".gp-preset{font-size:12px;padding:4px 8px;}",
    ".gp-preset.gp-on{padding:3px 7px;}",
    ".gp-hint{font-size:12px;}",
    ".gp-foot{flex-direction:column;align-items:stretch;}",
    ".gp-status{min-height:3.4em;}",
    "}"
  ].join("");

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  var HTML = [
    '<div class="gp-row" role="group" aria-label="Choose a graph">',
    PRESETS.map(function (p) {
      return '<button type="button" class="gp-preset" data-preset="' + p.key +
             '" aria-pressed="false">' + esc(p.label) + "</button>";
    }).join(""),
    "</div>",
    '<p class="gp-hint">Drag the vertices to remove every crossing. ',
    "Crossings show as red dots. Keyboard: tab to a vertex, then arrow keys.</p>",
    '<div class="gp-canvas"></div>',
    '<div class="gp-foot"><div class="gp-status"></div>',
    '<div class="gp-actions">',
    '<button type="button" class="gp-act gp-scramble">Scramble</button> ',
    '<button type="button" class="gp-act gp-reset">Reset</button> ',
    '<button type="button" class="gp-act gp-revealbtn">Is it planar?</button>',
    "</div></div>",
    '<div class="gp-reveal" role="status" style="display:none"></div>'
  ].join("");

  /* ---------- boot ------------------------------------------------------------ */

  function findMount() {
    return document.querySelector(".gp-mount") ||
           document.getElementById("gp-slate") ||
           document.querySelector(".interactive-container div, .ptx-interactive div");
  }

  function init() {
    var mount = findMount();
    if (!mount || mount.getAttribute("data-gp-ready") === "1") return;
    mount.setAttribute("data-gp-ready", "1");

    var st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);

    mount.classList.add("gp-wrap");
    mount.innerHTML = HTML;
    S.root = mount;

    mount.addEventListener("click", function (ev) {
      var pb = ev.target.closest ? ev.target.closest(".gp-preset") : null;
      if (pb) { loadPreset(pb.getAttribute("data-preset")); remount(); return; }
      if (ev.target.closest(".gp-reset")) { loadPreset(S.key); remount(); return; }
      if (ev.target.closest(".gp-scramble")) { scramble(); return; }
      if (ev.target.closest(".gp-revealbtn")) { S.revealed = !S.revealed; refresh(); }
    });

    loadPreset("k4");
    remount();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  /* On resize only refresh, never remount: vertex positions are the
     student's work and must survive a rotation. */
  var rt;
  window.addEventListener("resize", function () {
    if (!S.root || !S.g) return;
    clearTimeout(rt);
    rt = setTimeout(function () { refresh(); }, 150);
  });

  /* exposed for automated testing only */
  if (typeof window !== "undefined") {
    window.__gp = { S: S, crossings: crossings, moveNode: moveNode,
                    nodeById: nodeById, loadPreset: loadPreset, PRESETS: PRESETS };
  }
})();
