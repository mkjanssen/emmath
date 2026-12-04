/* =========================================================================
   Prim Lab: a step-through visualization of Prim's algorithm for Section 5.3
   ("Trees") of "Explorations in Modern Mathematics" (emmath.org, sec-trees)

   Algorithm 5.3.13 (Prim):
     1. Choose one of the vertices of the graph.
     2. Grow the tree by finding an edge of minimum weight which connects the
        existing tree to a vertex not yet in the tree, and put it in the tree.
     3. Continue until all the vertices of the graph are in the tree.

   Graphs: the conveyor belts of Example 5.3.9 / Figure 5.3.11, a 7-vertex
   practice graph, the upper-Midwest capitals of Exercise 5 (blank or with
   straight-line miles), and random practice graphs.

   PreTeXt (same pattern as cube-lab.js):

     <interactive xml:id="prim-conveyor" platform="javascript"
                  source="interactives/prim-lab.js" aspect="1:1" width="100%">
       <slate xml:id="prim-conveyor-slate" surface="div"/>
     </interactive>

   The xml:id picks the starting setup (see BUILTIN_CONFIGS). Also accepted:
   data-prim-lab="name" or data-prim-lab='{"graph":"practice"}' on the mount,
   window.PRIM_LAB_QUEUE, or ?prim=name on a standalone page. See README.md.
   Sizing follows cube-lab.js (mount inside PreTeXt's nested slate, release its
   fixed box, iframe max-width:100% and self-resizing height).
   ========================================================================= */
(function () {
  'use strict';
  var SCRIPT = document.currentScript;          // capture now; it is null later

  /* ------------------------------------------------------------------ */
  /* 1. Graphs                                                            */
  /* ------------------------------------------------------------------ */
  /* vertices: {id, x, y} in any units (y down); edges: [u, v, w] by id */
  function conveyor() {
    return {
      key: 'conveyor', name: 'Conveyor belts (Figure 5.3.11)', unit: '$', unitAfter: '/day',
      vertices: [{ id: 'c', x: 0, y: 0 }, { id: 'd', x: 50, y: 0 }, { id: 'e', x: 100, y: 0 }, { id: 'f', x: 50, y: 80 }],
      edges: [['c', 'd', 11], ['d', 'e', 8], ['c', 'f', 9], ['d', 'f', 12], ['e', 'f', 11]]
    };
  }
  function practice() {
    return {
      key: 'practice', name: 'Practice graph (7 vertices)',
      vertices: [{ id: 'A', x: 8, y: 30 }, { id: 'B', x: 38, y: 6 }, { id: 'C', x: 76, y: 10 }, { id: 'D', x: 26, y: 56 },
                 { id: 'E', x: 60, y: 44 }, { id: 'F', x: 94, y: 52 }, { id: 'G', x: 52, y: 88 }],
      edges: [['A', 'B', 6], ['A', 'D', 8], ['B', 'D', 3], ['B', 'C', 12], ['B', 'E', 9], ['C', 'E', 5], ['C', 'F', 10],
              ['D', 'E', 7], ['D', 'G', 13], ['E', 'F', 2], ['E', 'G', 11], ['F', 'G', 14]]
    };
  }
  var CAPITALS = [
    { id: 'St. Paul', lat: 44.9537, lon: -93.0900, lab: 'r' },
    { id: 'Bismarck', lat: 46.8083, lon: -100.7837, lab: 'a' },
    { id: 'Pierre', lat: 44.3683, lon: -100.3510, lab: 'b' },
    { id: 'Lincoln', lat: 40.8136, lon: -96.7026, lab: 'b' },
    { id: 'Des Moines', lat: 41.5868, lon: -93.6250, lab: 'b' },
    { id: 'Madison', lat: 43.0731, lon: -89.4012, lab: 'a' },
    { id: 'Springfield', lat: 39.7817, lon: -89.6501, lab: 'b' }
  ];
  function haversineMiles(p, q) {
    var R = 3958.8, rad = Math.PI / 180;
    var dlat = (q.lat - p.lat) * rad, dlon = (q.lon - p.lon) * rad;
    var h = Math.sin(dlat / 2) * Math.sin(dlat / 2) + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(dlon / 2) * Math.sin(dlon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function capitals(filled) {
    var lat0 = 43.3, k = Math.cos(lat0 * Math.PI / 180);
    var vs = CAPITALS.map(function (c) { return { id: c.id, x: (c.lon + 95) * k * 10, y: (lat0 - c.lat) * 10, lab: c.lab, name: true }; });
    var es = [];
    for (var i = 0; i < CAPITALS.length; i++) for (var j = i + 1; j < CAPITALS.length; j++)
      es.push([CAPITALS[i].id, CAPITALS[j].id, filled ? Math.round(haversineMiles(CAPITALS[i], CAPITALS[j])) : null]);
    return {
      key: filled ? 'capitals-miles' : 'capitals', name: filled ? 'Midwest capitals (straight-line miles)' : 'Midwest capitals (enter your distances)',
      unitAfter: ' mi', named: true, vertices: vs, edges: es
    };
  }

  /* seeded random so a "random" graph can be reproduced from its seed */
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function segCross(a, b, c, d) {
    function o(p, q, r) { var v = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); return v > 1e-9 ? 1 : v < -1e-9 ? -1 : 0; }
    if (a === c || a === d || b === c || b === d) return false;
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  }
  function randomGraph(seed) {
    /* the same seed always gives the same graph; retry (continuing the same
       random stream) until the planar edge set is connected */
    var R = rng(seed), g = null;
    for (var attempt = 0; attempt < 50 && !g; attempt++) g = randomGraphTry(R, seed);
    return g || normalizeFallback(seed);
  }
  function normalizeFallback(seed) { var g = practice(); g.key = 'random'; g.name = 'Random practice graph #' + seed; g.seed = seed; return g; }
  function randomGraphTry(R, seed) {
    var n = 6 + Math.floor(R() * 3);                            /* 6\u20138 vertices */
    var cells = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) cells.push([c, r]);
    for (var i = cells.length - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)); var t = cells[i]; cells[i] = cells[j]; cells[j] = t; }
    var ids = 'ABCDEFGH'.split('');
    var vs = cells.slice(0, n).sort(function (p, q) { return p[1] - q[1] || p[0] - q[0]; }).map(function (cl, k) {
      return { id: ids[k], x: cl[0] * 45 + 8 + R() * 22, y: cl[1] * 40 + 6 + R() * 18 };
    });
    /* greedy planar graph on short pairs, then thin it while keeping it connected */
    var pairs = [];
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) pairs.push([a, b, Math.hypot(vs[a].x - vs[b].x, vs[a].y - vs[b].y)]);
    pairs.sort(function (p, q) { return p[2] - q[2]; });
    var chosen = [];
    pairs.forEach(function (p) {
      if (p[2] > 100) return;
      for (var k = 0; k < chosen.length; k++) if (segCross(vs[p[0]], vs[p[1]], vs[chosen[k][0]], vs[chosen[k][1]])) return;
      /* skip edges that pass too close to a third vertex */
      for (var m = 0; m < n; m++) if (m !== p[0] && m !== p[1] && distToSeg(vs[m], vs[p[0]], vs[p[1]]) < 9) return;
      chosen.push(p);
    });
    if (!connected(n, chosen)) return null;
    var target = Math.min(chosen.length, n + 3 + Math.floor(R() * 3));
    var order = chosen.map(function (p, k) { return k; });
    for (var z = order.length - 1; z > 0; z--) { var y = Math.floor(R() * (z + 1)); var tt = order[z]; order[z] = order[y]; order[y] = tt; }
    var keep = chosen.slice();
    for (var q = 0; q < order.length && keep.length > target; q++) {
      var trial = keep.filter(function (e) { return e !== chosen[order[q]]; });
      if (connected(n, trial)) keep = trial;
    }
    var used = {};
    var es = keep.map(function (p) {
      var w; do { w = 1 + Math.floor(R() * 20); } while (used[w] && Object.keys(used).length < 20);
      used[w] = 1;
      return [vs[p[0]].id, vs[p[1]].id, w];
    });
    return { key: 'random', name: 'Random practice graph #' + seed, seed: seed, vertices: vs, edges: es };
  }
  function distToSeg(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    var t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  }
  function connected(n, pairs) {
    var par = []; for (var i = 0; i < n; i++) par.push(i);
    var f = function (x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    pairs.forEach(function (p) { par[f(p[0])] = f(p[1]); });
    for (var k = 1; k < n; k++) if (f(k) !== f(0)) return false;
    return true;
  }

  var GRAPHS = {
    'conveyor': conveyor,
    'practice': practice,
    'capitals': function () { return capitals(false); },
    'capitals-miles': function () { return capitals(true); }
  };
  var GRAPH_ORDER = ['conveyor', 'practice', 'capitals', 'capitals-miles', 'random'];
  var GRAPH_LABELS = {
    'conveyor': 'Conveyor belts (Fig. 5.3.11)', 'practice': 'Practice graph (7 vertices)',
    'capitals': 'Midwest capitals: your distances', 'capitals-miles': 'Midwest capitals: miles',
    'random': 'Random practice graph'
  };

  /* Keyed by xml:id (minus a trailing "-slate" and any "_suffix"). */
  var BUILTIN_CONFIGS = {
    'prim':          { graph: 'conveyor', mode: 'show' },
    'prim-conveyor': { graph: 'conveyor', mode: 'show', start: 'c' },
    'prim-trees':    { graph: 'conveyor', mode: 'show', start: 'c', drawer: 'trees' },
    'prim-practice': { graph: 'practice', mode: 'show', start: 'A' },
    'prim-choose':   { graph: 'practice', mode: 'choose', start: 'A' },
    'prim-starts':   { graph: 'practice', mode: 'show', start: 'A', drawer: 'starts' },
    'prim-capitals': { graph: 'capitals', mode: 'show', start: 'St. Paul', drawer: 'weights' },
    'prim-random':   { graph: 'random', mode: 'choose' }
  };

  /* ------------------------------------------------------------------ */
  /* 2. Algorithms (pure; exposed on window.PrimLab for testing)          */
  /* ------------------------------------------------------------------ */
  function edgeName(g, e) { return g.named ? e.u + ' \u2013 ' + e.v : e.u + e.v; }
  function normalize(raw) {
    var g = { key: raw.key, name: raw.name, unit: raw.unit || '', unitAfter: raw.unitAfter || '', named: !!raw.named, seed: raw.seed,
              vertices: raw.vertices.map(function (v, i) { return { id: v.id, x: v.x, y: v.y, lab: v.lab, i: i }; }), edges: [] };
    var idx = {};
    g.vertices.forEach(function (v) { idx[v.id] = v.i; });
    raw.edges.forEach(function (e, k) {
      var a = idx[e[0]], b = idx[e[1]];
      if (a > b) { var t = a; a = b; b = t; }
      g.edges.push({ k: k, a: a, b: b, u: g.vertices[a].id, v: g.vertices[b].id, w: e[2] });
    });
    g.edges.forEach(function (e) { e.name = edgeName(g, e); });
    g.idx = idx;
    return g;
  }
  function weightsComplete(g) { return g.edges.every(function (e) { return typeof e.w === 'number' && isFinite(e.w); }); }
  /* tie order: by weight, then by the edge's vertex order */
  function byWeight(a, b) { return a.w - b.w || a.a - b.a || a.b - b.b; }

  /* the edges that leave the current tree (exactly one end inside) */
  function frontier(g, inTree) {
    return g.edges.filter(function (e) { return !!inTree[e.a] !== !!inTree[e.b]; }).sort(byWeight);
  }
  /* full Prim run from a start vertex; ties go to the first edge in byWeight order */
  function prim(g, startIdx) {
    var inTree = {}, steps = [], total = 0;
    inTree[startIdx] = true;
    for (var n = 1; n < g.vertices.length; n++) {
      var fr = frontier(g, inTree);
      if (!fr.length) return { steps: steps, total: total, complete: false };
      var e = fr[0], tied = fr.filter(function (x) { return x.w === e.w; });
      inTree[e.a] = inTree[e.b] = true;
      total += e.w;
      steps.push({ edge: e, tied: tied, total: total });
    }
    return { steps: steps, total: total, complete: true };
  }
  function kruskalWeight(g) {
    var par = g.vertices.map(function (v, i) { return i; });
    var f = function (x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    var tot = 0, used = 0;
    g.edges.slice().sort(byWeight).forEach(function (e) { var x = f(e.a), y = f(e.b); if (x !== y) { par[x] = y; tot += e.w; used++; } });
    return used === g.vertices.length - 1 ? tot : null;
  }
  function choose(n, k) { var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
  /* every spanning tree, by checking each set of n\u22121 edges (small graphs only) */
  function spanningTrees(g, maxSubsets) {
    var n = g.vertices.length, m = g.edges.length, k = n - 1;
    if (choose(m, k) > (maxSubsets || 300000)) return null;
    var trees = [], pick = [];
    (function rec(start) {
      if (pick.length === k) {
        var par = []; for (var i = 0; i < n; i++) par.push(i);
        var f = function (x) { while (par[x] !== x) x = par[x]; return x; };
        for (var j = 0; j < k; j++) { var e = g.edges[pick[j]], x = f(e.a), y = f(e.b); if (x === y) return; par[x] = y; }
        var w = 0; pick.forEach(function (q) { w += g.edges[q].w; });
        trees.push({ edges: pick.slice(), w: w });
        return;
      }
      for (var q = start; q <= m - (k - pick.length); q++) { pick.push(q); rec(q + 1); pick.pop(); }
    })(0);
    trees.sort(function (a, b) { return a.w - b.w; });
    return trees;
  }

  /* ------------------------------------------------------------------ */
  /* 3. Formatting, styles, DOM helpers                                   */
  /* ------------------------------------------------------------------ */
  function has(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined && o[k] !== null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmtW(x) { if (x == null || !isFinite(x)) return '?'; var s = String(Math.round(x * 1000) / 1000); return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  var CSS = `
.prim-lab{--ink:#1d232b;--ink-soft:#5b6673;--line:#d5dbe2;--card:#fff;--bg:#f5f7f9;--accent:#1b62c4;--accent-soft:#e6effb;
  --tree:#1f5fbf;--cand:#c46a00;--cand-soft:#fff3e0;--rej:#b9c2cc;--bad:#b42318;--bad-soft:#fdeceb;--good:#18794e;--good-soft:#e7f5ee;
  --mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  container-type:inline-size;container-name:primlab;
  font-family:var(--sans);font-size:14px;line-height:1.4;color:var(--ink);background:var(--card);
  border:1px solid var(--line);border-radius:10px;padding:12px;width:100%;max-width:920px;margin:0 auto;text-align:left;box-sizing:border-box}
.prim-lab *,.prim-lab *::before,.prim-lab *::after{box-sizing:border-box}
.prim-lab .pl-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 14px}
.prim-lab .pl-title{font-size:16px;font-weight:650;line-height:1.25}
.prim-lab .pl-sub{font-size:12.5px;color:var(--ink-soft)}
.prim-lab .pl-body{display:grid;grid-template-columns:minmax(0,1fr) clamp(220px,40%,268px);gap:12px;align-items:start;margin-top:10px}
.prim-lab .pl-main{position:sticky;top:0;min-width:0;background:var(--card);z-index:1}
.prim-lab .pl-side{display:flex;flex-direction:column;gap:8px;min-width:0}
.prim-lab svg.pl-graph{display:block;width:100%;height:auto;max-width:600px;margin:0 auto;border:1px solid var(--line);border-radius:8px;background:#fff;user-select:none;-webkit-user-select:none}
.prim-lab .pl-e{stroke-linecap:round;fill:none;transition:stroke .2s,stroke-width .2s}
.prim-lab .pl-e-plain{stroke:#8f9aa6;stroke-width:2}
.prim-lab .pl-e-rej{stroke:var(--rej);stroke-width:1.6;stroke-dasharray:2 4}
.prim-lab .pl-e-cand{stroke:var(--cand);stroke-width:2.4;stroke-dasharray:7 4}
.prim-lab .pl-e-min{stroke:var(--cand);stroke-width:3.6;stroke-dasharray:none}
.prim-lab .pl-e-tree{stroke:var(--tree);stroke-width:4.4}
.prim-lab .pl-glow{stroke:#9cc3f5;stroke-width:11;stroke-linecap:round;opacity:.75}
.prim-lab .pl-flash{stroke:#f3a39b;stroke-width:12;stroke-linecap:round;opacity:.9}
.prim-lab .pl-hit{stroke:transparent;stroke-width:18;fill:none;cursor:pointer;pointer-events:stroke}
.prim-lab .pl-ew{font:700 12px var(--mono);paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round;fill:#4b5563;pointer-events:none}
.prim-lab .pl-ew.pl-ew-tree{fill:var(--tree)}
.prim-lab .pl-ew.pl-ew-cand{fill:var(--cand)}
.prim-lab .pl-ew.pl-ew-rej{fill:#a3adb8}
.prim-lab .pl-ew.pl-ew-blank{fill:var(--bad)}
.prim-lab .pl-v circle.pl-vc{fill:#fff;stroke:#66717d;stroke-width:1.8}
.prim-lab .pl-v.pl-in circle.pl-vc{fill:var(--tree);stroke:var(--tree)}
.prim-lab .pl-v.pl-next circle.pl-vc{stroke:var(--cand);stroke-width:2.6}
.prim-lab .pl-v text{font:600 13px var(--sans);text-anchor:middle;dominant-baseline:central;fill:var(--ink);pointer-events:none}
.prim-lab .pl-v.pl-in text.pl-vin{fill:#fff}
.prim-lab .pl-v text.pl-vname{font:600 11px var(--sans);paint-order:stroke;stroke:#fff;stroke-width:3.5px;stroke-linejoin:round}
.prim-lab .pl-v.pl-in text.pl-vname{fill:var(--tree)}
.prim-lab .pl-v .pl-start{fill:none;stroke:var(--tree);stroke-width:1.6;stroke-dasharray:3 2}
.prim-lab .pl-v{cursor:pointer}
.prim-lab [tabindex]:focus{outline:none}
.prim-lab [tabindex]:focus-visible .pl-hit{stroke:rgba(27,98,196,.25)}
.prim-lab [tabindex]:focus-visible circle.pl-vc{stroke:var(--accent);stroke-width:3}
.prim-lab .pl-legend{display:flex;flex-wrap:wrap;gap:3px 12px;margin:6px 2px 0;font-size:12px;color:var(--ink-soft)}
.prim-lab .pl-key{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.prim-lab .pl-key svg{width:24px;height:10px;flex:0 0 auto}
.prim-lab .pl-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:8px}
.prim-lab .pl-btn{font-family:var(--mono);font-size:13px;line-height:1.2;padding:7px 6px;min-height:34px;border:1px solid var(--line);border-radius:6px;
  background:var(--card);color:var(--ink);cursor:pointer;text-align:center;white-space:nowrap;-webkit-tap-highlight-color:transparent}
@media (hover:hover){.prim-lab .pl-btn:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}}
.prim-lab .pl-btn:active:not(:disabled){transform:translateY(1px)}
.prim-lab .pl-btn:focus-visible,.prim-lab input:focus-visible,.prim-lab select:focus-visible,.prim-lab summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.prim-lab .pl-btn:disabled{opacity:.4;cursor:default}
.prim-lab .pl-btn.pl-solid{background:var(--ink);border-color:var(--ink);color:#fff}
@media (hover:hover){.prim-lab .pl-btn.pl-solid:hover:not(:disabled){background:var(--accent);border-color:var(--accent);color:#fff}}
.prim-lab .pl-seg{display:flex;border:1px solid var(--line);border-radius:7px;overflow:hidden}
.prim-lab .pl-seg .pl-btn{flex:1 1 0;border:0;border-radius:0;min-height:30px;padding:5px 6px;font-size:12px}
.prim-lab .pl-seg .pl-btn+.pl-btn{border-left:1px solid var(--line)}
.prim-lab .pl-seg .pl-btn[aria-pressed="true"]{background:var(--accent-soft);color:var(--accent)}
.prim-lab .pl-msg{margin-top:8px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);font-size:13px;line-height:1.45;min-height:58px}
.prim-lab .pl-msg .pl-mt{font-family:var(--mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-soft);font-weight:600;margin-bottom:2px}
.prim-lab .pl-msg.pl-ok{border-color:#9fd3b8;background:var(--good-soft)}
.prim-lab .pl-msg.pl-no{border-color:#f1b8b2;background:var(--bad-soft)}
.prim-lab .pl-msg.pl-done{border-color:#9cc3f5;background:var(--accent-soft)}
.prim-lab .pl-m{font-family:var(--mono);font-weight:700;white-space:nowrap}
.prim-lab .pl-m.pl-c{color:var(--cand)}
.prim-lab .pl-m.pl-t{color:var(--tree)}
.prim-lab .pl-panel{border:1px solid var(--line);border-radius:8px;padding:7px 9px;background:var(--bg)}
.prim-lab .pl-panel>*+*{margin-top:6px}
.prim-lab .pl-panel h2{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-soft);margin:0;font-weight:600}
.prim-lab select,.prim-lab input[type=text]{font-family:var(--sans);font-size:13.5px;padding:4px 7px;width:100%;min-width:0;border:1px solid var(--line);border-radius:6px;background:#fff;color:var(--ink);margin:0;height:auto}
.prim-lab input[type=text]{font-family:var(--mono);font-size:14px}
.prim-lab input[aria-invalid="true"]{border-color:var(--bad);background:var(--bad-soft)}
.prim-lab .pl-row{display:flex;gap:6px}
.prim-lab .pl-row>*{flex:1 1 0;min-width:0}
.prim-lab .pl-stat{display:flex;justify-content:space-between;gap:8px;font-size:13px}
.prim-lab .pl-stat b{font-family:var(--mono);font-size:14px}
.prim-lab .pl-cands{display:flex;flex-wrap:wrap;gap:4px}
.prim-lab .pl-chip{font-family:var(--mono);font-size:12px;padding:2px 7px;border-radius:12px;border:1px solid var(--line);background:#fff;white-space:nowrap}
.prim-lab .pl-chip.pl-min{border-color:var(--cand);background:var(--cand-soft);color:var(--cand);font-weight:700}
.prim-lab .pl-small{font-size:11.5px;color:var(--ink-soft);line-height:1.35;margin:0}
.prim-lab details.pl-drawer{margin-top:10px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
.prim-lab details.pl-drawer>summary{cursor:pointer;padding:8px 10px;font-size:13px;font-weight:600}
.prim-lab details.pl-drawer[open]>summary{border-bottom:1px solid var(--line)}
.prim-lab .pl-dbody{padding:8px 10px}
.prim-lab table{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums;margin:0}
.prim-lab th,.prim-lab td{padding:3px 8px;text-align:left;border:0;border-bottom:1px solid #edf0f3;background:none}
.prim-lab th{background:var(--bg);font-weight:600;font-size:12px}
.prim-lab td.pl-num,.prim-lab th.pl-num{text-align:right;font-family:var(--mono)}
.prim-lab tr.pl-hl td{background:var(--accent-soft)}
.prim-lab .pl-wgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px 14px}
.prim-lab .pl-wgrid label{display:flex;align-items:center;gap:6px;font-size:12.5px}
.prim-lab .pl-wgrid label span{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.prim-lab .pl-wgrid input{width:76px;flex:0 0 auto}
.prim-lab .pl-thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
.prim-lab .pl-thumb{border:1px solid var(--line);border-radius:6px;padding:3px;text-align:center;font-family:var(--mono);font-size:12px}
.prim-lab .pl-thumb.pl-best{border-color:var(--tree);background:var(--accent-soft);font-weight:700;color:var(--tree)}
.prim-lab .pl-thumb svg{display:block;width:100%;height:auto}
.prim-lab .pl-conc{font-size:13px;margin:8px 0 0}
@media (pointer:coarse){
  .prim-lab .pl-btn{min-height:42px;font-size:14px}
  .prim-lab .pl-seg .pl-btn{min-height:38px}
  .prim-lab select,.prim-lab input[type=text]{font-size:16px;padding:6px 7px}
}
@container primlab (max-width:500px){
  .prim-lab .pl-body{grid-template-columns:minmax(0,1fr)}
  .prim-lab .pl-main{position:static}
}
@supports not (container-type:inline-size){
  @media (max-width:526px){ .prim-lab .pl-body{grid-template-columns:minmax(0,1fr)} .prim-lab .pl-main{position:static} }
}
@media (max-width:420px){ .prim-lab{padding:9px;border-radius:8px} }
`;
  function injectCSS() {
    if (document.getElementById('prim-lab-style')) return;
    var st = document.createElement('style');
    st.id = 'prim-lab-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(html, cls, title) { var b = el('button', 'pl-btn' + (cls ? ' ' + cls : ''), html); b.type = 'button'; if (title) b.title = title; return b; }
  function panel(title) { var p = el('div', 'pl-panel'); p.appendChild(el('h2', '', title)); return p; }
  function drawer(root, title, open) {
    var d = el('details', 'pl-drawer'), s = el('summary', '', title), b = el('div', 'pl-dbody');
    d.appendChild(s); d.appendChild(b); if (open) d.open = true; root.appendChild(d);
    return { d: d, body: b };
  }

  /* ------------------------------------------------------------------ */
  /* 4. Drawing                                                           */
  /* ------------------------------------------------------------------ */
  var GW = 360, GH = 250;
  function layout(g, W, H, padX, padY) {
    var xs = g.vertices.map(function (v) { return v.x; }), ys = g.vertices.map(function (v) { return v.y; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var sx = (W - 2 * padX) / Math.max(1e-9, x1 - x0), sy = (H - 2 * padY) / Math.max(1e-9, y1 - y0), s = Math.min(sx, sy);
    var ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
    return g.vertices.map(function (v) { return { x: ox + (v.x - x0) * s, y: oy + (v.y - y0) * s }; });
  }
  function r1(x) { return Math.round(x * 10) / 10; }
  /* weight label positions: midpoint if free, else slide along the edge */
  function labelSpots(g, P) {
    var placed = [], out = [];
    g.vertices.forEach(function (v, i) { placed.push({ x: P[i].x, y: P[i].y, r: 15 }); });
    var order = g.edges.slice().sort(function (a, b) {
      var la = Math.hypot(P[a.a].x - P[a.b].x, P[a.a].y - P[a.b].y), lb = Math.hypot(P[b.a].x - P[b.b].x, P[b.a].y - P[b.b].y);
      return la - lb;
    });
    order.forEach(function (e) {
      var A = P[e.a], B = P[e.b], best = null, bestD = -1;
      [0.5, 0.4, 0.6, 0.32, 0.68, 0.25, 0.75].forEach(function (t) {
        var x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t, d = Infinity;
        placed.forEach(function (p) { d = Math.min(d, Math.hypot(p.x - x, p.y - y) - p.r); });
        if (best === null || (d > bestD && bestD < 12)) { if (best === null || d > bestD) { best = { x: x, y: y }; bestD = d; } }
      });
      placed.push({ x: best.x, y: best.y, r: 11 });
      out[e.k] = best;
    });
    return out;
  }
  function nameSpot(v, p) {
    switch (v.lab) {
      case 'a': return { x: p.x, y: p.y - 13, anchor: 'middle' };
      case 'b': return { x: p.x, y: p.y + 16, anchor: 'middle' };
      case 'l': return { x: p.x - 9, y: p.y + 1, anchor: 'end' };
      default: return { x: p.x + 9, y: p.y + 1, anchor: 'start' };
    }
  }

  /* ------------------------------------------------------------------ */
  /* 5. The lab                                                           */
  /* ------------------------------------------------------------------ */
  function buildLab(root, cfg) {
    var st = {
      graphKey: GRAPHS[cfg.graph] || cfg.graph === 'random' ? cfg.graph : 'conveyor',
      seed: has(cfg, 'seed') ? +cfg.seed : 1 + Math.floor(Math.random() * 9999),
      mode: cfg.mode === 'choose' ? 'choose' : 'show',
      g: null, start: 0, inTree: {}, treeEdges: [], log: [], last: null, flash: null, msg: null, tries: 0, right: 0, hint: false
    };

    root.classList.add('prim-lab');
    root.innerHTML = '';
    var head = el('div', 'pl-head');
    head.appendChild(el('div', 'pl-title', esc(cfg.title || 'Prim\u2019s Algorithm Lab')));
    var sub = el('div', 'pl-sub', 'Grow a minimum spanning tree one cheapest edge at a time');
    head.appendChild(sub);
    root.appendChild(head);
    var body = el('div', 'pl-body'), main = el('div', 'pl-main'), side = el('div', 'pl-side');
    body.appendChild(main); body.appendChild(side); root.appendChild(body);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'pl-graph');
    svg.setAttribute('viewBox', '0 0 ' + GW + ' ' + GH);
    svg.setAttribute('role', 'group');
    main.appendChild(svg);
    var legend = el('div', 'pl-legend');
    legend.innerHTML =
      key('<line x1="2" y1="5" x2="22" y2="5" stroke="#1f5fbf" stroke-width="4.4" stroke-linecap="round"/>', 'in the tree') +
      key('<line x1="2" y1="5" x2="22" y2="5" stroke="#c46a00" stroke-width="2.4" stroke-dasharray="7 4"/>', 'leaves the tree') +
      key('<line x1="2" y1="5" x2="22" y2="5" stroke="#b9c2cc" stroke-width="1.6" stroke-dasharray="2 4" stroke-linecap="round"/>', 'would make a cycle');
    main.appendChild(legend);
    function key(svgInner, text) { return '<span class="pl-key"><svg viewBox="0 0 24 10" aria-hidden="true">' + svgInner + '</svg>' + text + '</span>'; }
    var steps = el('div', 'pl-steps');
    var bReset = btn('Reset', '', 'Start over from the same vertex');
    var bBack = btn('Back', '', 'Undo the last edge');
    var bNext = btn('Next', 'pl-solid', 'Add the cheapest edge that leaves the tree');
    var bEnd = btn('Finish', '', 'Run the algorithm to the end');
    [bReset, bBack, bNext, bEnd].forEach(function (b) { steps.appendChild(b); });
    main.appendChild(steps);
    var msg = el('div', 'pl-msg');
    msg.setAttribute('aria-live', 'polite');
    main.appendChild(msg);

    /* side */
    var pSetup = panel('Graph');
    var gSel = document.createElement('select');
    gSel.setAttribute('aria-label', 'Graph');
    GRAPH_ORDER.forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = GRAPH_LABELS[k]; gSel.appendChild(o); });
    pSetup.appendChild(gSel);
    var rowR = el('div', 'pl-row');
    var bNew = btn('New random graph');
    rowR.appendChild(bNew);
    pSetup.appendChild(rowR);
    var sSel = document.createElement('select');
    sSel.setAttribute('aria-label', 'Start vertex');
    pSetup.appendChild(sSel);
    pSetup.appendChild(el('p', 'pl-small', 'Or tap a vertex before the first step to start there.'));
    side.appendChild(pSetup);

    var pMode = panel('Mode');
    var seg = el('div', 'pl-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Mode');
    var mShow = btn('Show me'), mChoose = btn('I\u2019ll choose');
    seg.appendChild(mShow); seg.appendChild(mChoose);
    pMode.appendChild(seg);
    var modeNote = el('p', 'pl-small');
    pMode.appendChild(modeNote);
    side.appendChild(pMode);

    var pStat = panel('Progress');
    var stat = el('div', '');
    pStat.appendChild(stat);
    side.appendChild(pStat);

    var dLog = drawer(root, 'Steps so far', cfg.drawer === 'log');
    var dW = drawer(root, 'Edit weights', cfg.drawer === 'weights');
    var dStarts = drawer(root, 'Try every start vertex', cfg.drawer === 'starts');
    var dTrees = drawer(root, 'Check: all spanning trees', cfg.drawer === 'trees');

    /* ---------- state changes ---------- */
    function loadGraph(key, keepStart) {
      st.graphKey = key;
      var raw = key === 'random' ? randomGraph(st.seed) : (GRAPHS[key] || GRAPHS.conveyor)();
      var prevStart = st.g && keepStart ? st.g.vertices[st.start].id : null;
      st.g = normalize(raw);
      gSel.value = key;
      rowR.style.display = key === 'random' ? '' : 'none';
      sSel.innerHTML = '';
      st.g.vertices.forEach(function (v) { var o = document.createElement('option'); o.value = String(v.i); o.textContent = 'Start at ' + v.id; sSel.appendChild(o); });
      var want = prevStart != null ? prevStart : (has(cfg, 'start') && st.g.idx[cfg.start] != null ? cfg.start : null);
      st.start = want != null && st.g.idx[want] != null ? st.g.idx[want] : 0;
      sub.textContent = st.g.name;
      buildWeightEditor();
      reset();
    }
    function reset() {
      st.inTree = {}; st.inTree[st.start] = true;
      st.treeEdges = []; st.log = []; st.last = null; st.flash = null; st.hint = false; st.tries = 0; st.right = 0;
      sSel.value = String(st.start);
      st.msg = startMsg();
      render();
    }
    function nTree() { return st.treeEdges.length + 1; }
    function done() { return nTree() === st.g.vertices.length; }
    function ready() { return weightsComplete(st.g); }
    function addEdge(e, how) {
      var fr = frontier(st.g, st.inTree), minW = fr.length ? fr[0].w : null;
      var tied = fr.filter(function (x) { return x.w === minW; });
      var newV = st.inTree[e.a] ? e.b : e.a;
      st.inTree[newV] = true;
      st.treeEdges.push(e);
      var total = st.treeEdges.reduce(function (s, x) { return s + x.w; }, 0);
      st.log.push({ edge: e, cands: fr, tied: tied, total: total, newV: newV });
      st.last = e; st.flash = null; st.hint = false;
      st.msg = stepMsg(how);
    }
    function back() {
      if (!st.treeEdges.length) return;
      var L = st.log.pop(); st.treeEdges.pop();
      delete st.inTree[L.newV];
      st.last = st.treeEdges.length ? st.treeEdges[st.treeEdges.length - 1] : null;
      st.flash = null; st.hint = false;
      st.msg = st.log.length ? stepMsg('back') : startMsg();
    }
    function next() {
      if (!ready() || done()) return;
      var fr = frontier(st.g, st.inTree);
      if (!fr.length) { st.msg = { kind: 'no', title: 'Stuck', html: 'No edge leaves the tree, so this graph is not connected.' }; return; }
      addEdge(fr[0], 'auto');
    }
    function tapEdge(e) {
      if (!ready()) { st.msg = { kind: 'no', title: 'Weights needed', html: 'Every edge needs a weight first. Open <b>Edit weights</b> below.' }; render(); return; }
      if (done()) { st.msg = finishMsg(); render(); return; }
      var inA = !!st.inTree[e.a], inB = !!st.inTree[e.b];
      var fr = frontier(st.g, st.inTree);
      if (!fr.length) return;
      var minW = fr[0].w;
      st.tries++;
      if (st.treeEdges.indexOf(e) >= 0) { st.tries--; st.msg = { kind: 'no', title: 'Already chosen', html: m(e, 't') + ' is already in the tree.' }; }
      else if (inA && inB) {
        st.flash = e;
        st.msg = { kind: 'no', title: 'Not that one', html: 'Both ends of ' + m(e) + ' are already in the tree, so adding it would make a <b>cycle</b>. A tree has no cycles.' };
      } else if (!inA && !inB) {
        st.flash = e;
        st.msg = { kind: 'no', title: 'Not that one', html: m(e) + ' doesn\u2019t touch the tree yet. Prim\u2019s algorithm only adds edges that <b>connect the tree to a new vertex</b>.' };
      } else if (e.w > minW) {
        st.flash = e;
        var cheaper = fr.filter(function (x) { return x.w < e.w; }).length;
        st.msg = { kind: 'no', title: 'Close', html: m(e) + ' does connect the tree to a new vertex, but it costs ' + w(e) + '. ' +
          (cheaper === 1 ? 'Another edge leaving the tree is cheaper.' : cheaper + ' edges leaving the tree are cheaper.') };
      } else {
        st.right++;
        addEdge(e, 'tap');
      }
      render();
    }
    function tapVertex(i) {
      if (st.treeEdges.length === 0) { st.start = i; reset(); return; }
      st.msg = { kind: '', title: 'Tip', html: 'To start from <b>' + esc(st.g.vertices[i].id) + '</b>, press <b>Reset</b> first, then tap it.' };
      render();
    }

    /* ---------- messages ---------- */
    function m(e, cls) { return '<span class="pl-m' + (cls ? ' pl-' + cls : '') + '">' + esc(e.name) + '</span>'; }
    function w(e) { return '<span class="pl-m">' + (st.g.unit || '') + fmtW(e.w) + (st.g.unitAfter || '') + '</span>'; }
    function tot(x) { return '<span class="pl-m">' + (st.g.unit || '') + fmtW(x) + (st.g.unitAfter || '') + '</span>'; }
    function startMsg() {
      var v = st.g.vertices[st.start].id;
      if (!ready()) {
        var miss = st.g.edges.filter(function (e) { return !(typeof e.w === 'number' && isFinite(e.w)); }).length;
        return { kind: '', title: 'Weights needed', html: miss + ' edge' + (miss === 1 ? ' needs a weight' : 's need weights') +
          '. Type them under <b>Edit weights</b> below' + (st.graphKey === 'capitals' ? ' (Exercise 5 asks you to find the distances), or switch the graph to <b>straight-line miles</b>.' : '.') };
      }
      return { kind: '', title: 'Step 0', html: 'The tree starts as just vertex <b>' + esc(v) + '</b>. ' +
        (st.mode === 'show' ? 'The orange edges leave the tree. Press <b>Next</b> to add the cheapest one.' : 'Tap the edge Prim\u2019s algorithm adds first.') };
    }
    function stepMsg(how) {
      var L = st.log[st.log.length - 1], k = st.log.length;
      if (done()) return finishMsg();
      var s = 'Step ' + k + ': ';
      var tieNote = '';
      if (L.tied.length > 1) {
        var others = L.tied.filter(function (x) { return x !== L.edge; }).map(function (x) { return m(x); });
        tieNote = ' <b>Tie:</b> ' + others.join(', ') + ' also cost' + (others.length === 1 ? 's ' : ' ') + w(L.edge) + ', so Prim could take either' +
          (how === 'auto' ? '. Press <b>Back</b> and tap the other to try it.' : '.');
      }
      var html = (how === 'tap' ? 'Yes! ' : '') + m(L.edge, 't') + ' was the cheapest edge leaving the tree (' + w(L.edge) + '), so <b>' +
        esc(st.g.vertices[L.newV].id) + '</b> joins the tree.' + tieNote + ' Tree weight: ' + tot(L.total) + '.';
      return { kind: how === 'tap' ? 'ok' : '', title: s.replace(': ', ''), html: html };
    }
    function finishMsg() {
      var total = st.treeEdges.reduce(function (s, x) { return s + x.w; }, 0);
      var all = st.g.edges.reduce(function (s, x) { return s + x.w; }, 0);
      var html = 'All ' + st.g.vertices.length + ' vertices are in the tree after ' + st.treeEdges.length + ' steps. ' +
        'This minimum spanning tree has weight ' + tot(total) + '; using every edge would cost ' + tot(all) + '.';
      if (st.mode === 'choose' && st.tries) html += ' You picked right ' + st.right + ' time' + (st.right === 1 ? '' : 's') + ' in ' + st.tries + ' tr' + (st.tries === 1 ? 'y' : 'ies') + '.';
      return { kind: 'done', title: 'Done', html: html };
    }

    /* ---------- rendering ---------- */
    var P = null, spots = null;
    function render() {
      var g = st.g;
      P = layout(g, GW, GH, g.named ? 46 : 26, g.named ? 26 : 22);
      spots = labelSpots(g, P);
      var fr = ready() && !done() ? frontier(g, st.inTree) : [];
      var minW = fr.length ? fr[0].w : null;
      var showCand = st.mode === 'show' || st.hint;
      var s = [];
      /* glow under the most recent edge, flash under a wrong pick */
      if (st.last) s.push(line(st.last, 'pl-glow'));
      if (st.flash) s.push(line(st.flash, 'pl-flash'));
      var isTree = {}; st.treeEdges.forEach(function (e) { isTree[e.k] = true; });
      var kind = {};
      g.edges.forEach(function (e) {
        var inA = !!st.inTree[e.a], inB = !!st.inTree[e.b];
        /* in "I'll choose" mode, only the tree is shown until Hint is pressed */
        kind[e.k] = isTree[e.k] ? 'tree'
          : !showCand ? 'plain'
          : (inA && inB) ? 'rej'
          : (inA !== inB && ready() && !done()) ? (e.w === minW ? 'min' : 'cand') : 'plain';
      });
      ['plain', 'rej', 'cand', 'min', 'tree'].forEach(function (layer) {
        g.edges.forEach(function (e) {
          if (kind[e.k] !== layer) return;
          s.push(line(e, 'pl-e pl-e-' + (layer === 'min' ? 'cand pl-e-min' : layer)));
        });
      });
      /* weight labels */
      g.edges.forEach(function (e) {
        var sp = spots[e.k], k = kind[e.k], blank = !(typeof e.w === 'number' && isFinite(e.w));
        var cls = 'pl-ew' + (blank ? ' pl-ew-blank' : k === 'tree' ? ' pl-ew-tree' : (k === 'cand' || k === 'min') ? ' pl-ew-cand' : k === 'rej' ? ' pl-ew-rej' : '');
        s.push('<text class="' + cls + '" x="' + r1(sp.x) + '" y="' + r1(sp.y + 4) + '" text-anchor="middle">' + (blank ? '?' : fmtW(e.w)) + '</text>');
      });
      /* hit areas for edges (on top of lines, under vertices) */
      g.edges.forEach(function (e) {
        s.push('<g class="pl-eg" data-k="' + e.k + '" tabindex="0" role="button" aria-label="edge ' + esc(e.name) + ', weight ' + (e.w == null ? 'unknown' : fmtW(e.w)) +
          (kind[e.k] === 'tree' ? ', in the tree' : '') + '">' + line(e, 'pl-hit') + '</g>');
      });
      /* vertices */
      var nextV = {};
      if (showCand) fr.forEach(function (e) { nextV[st.inTree[e.a] ? e.b : e.a] = true; });
      g.vertices.forEach(function (v, i) {
        var p = P[i], cls = 'pl-v' + (st.inTree[i] ? ' pl-in' : nextV[i] ? ' pl-next' : '');
        var t = '<g class="' + cls + '" data-v="' + i + '" tabindex="0" role="button" aria-label="vertex ' + esc(v.id) + (st.inTree[i] ? ', in the tree' : '') + '">';
        t += '<circle cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="18" fill="transparent"/>';
        if (i === st.start) t += '<circle class="pl-start" cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="' + (g.named ? 10 : 16) + '"/>';
        if (g.named) {
          t += '<circle class="pl-vc" cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="6"/>';
          var ns = nameSpot(v, p);
          t += '<text class="pl-vname" x="' + r1(ns.x) + '" y="' + r1(ns.y) + '" style="text-anchor:' + ns.anchor + '">' + esc(v.id) + '</text>';
        } else {
          t += '<circle class="pl-vc" cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="12"/>';
          t += '<text class="pl-vin" x="' + r1(p.x) + '" y="' + r1(p.y) + '">' + esc(v.id) + '</text>';
        }
        s.push(t + '</g>');
      });
      svg.innerHTML = s.join('');
      svg.setAttribute('aria-label', g.name + '. ' + nTree() + ' of ' + g.vertices.length + ' vertices in the tree.');

      /* message */
      var M = st.msg || startMsg();
      msg.className = 'pl-msg' + (M.kind ? ' pl-' + M.kind : '');
      msg.innerHTML = '<div class="pl-mt">' + esc(M.title) + '</div>' + M.html;

      /* buttons */
      bReset.disabled = !st.treeEdges.length && !st.flash;
      bBack.disabled = !st.treeEdges.length;
      bNext.disabled = !ready() || done();
      bEnd.disabled = !ready() || done();
      if (st.mode === 'choose') { bNext.textContent = 'Hint'; bNext.title = 'Highlight the edges that leave the tree'; bEnd.textContent = 'Show me'; bEnd.title = 'Do this step for me'; }
      else { bNext.textContent = 'Next'; bNext.title = 'Add the cheapest edge that leaves the tree'; bEnd.textContent = 'Finish'; bEnd.title = 'Run the algorithm to the end'; }
      mShow.setAttribute('aria-pressed', String(st.mode === 'show'));
      mChoose.setAttribute('aria-pressed', String(st.mode === 'choose'));
      modeNote.innerHTML = st.mode === 'show' ? 'Press <b>Next</b>, or tap the cheapest orange edge yourself.'
        : 'Tap the edge you think comes next. <b>Hint</b> shows the edges that leave the tree.';

      /* progress */
      var total = st.treeEdges.reduce(function (a, e) { return a + e.w; }, 0);
      var ph = '<div class="pl-stat"><span>Vertices in tree</span><b>' + nTree() + ' / ' + g.vertices.length + '</b></div>' +
               '<div class="pl-stat"><span>Tree weight</span><b>' + (st.g.unit || '') + fmtW(total) + '</b></div>';
      if (ready() && !done()) {
        if (showCand) {
          ph += '<div class="pl-small" style="margin-top:6px">Edges leaving the tree, cheapest first:</div><div class="pl-cands">' +
            fr.map(function (e) { return '<span class="pl-chip' + (e.w === minW ? ' pl-min' : '') + '">' + esc(e.name) + ' ' + fmtW(e.w) + '</span>'; }).join('') + '</div>';
        } else {
          ph += '<div class="pl-small" style="margin-top:6px">' + fr.length + ' edge' + (fr.length === 1 ? ' leaves' : 's leave') + ' the tree. Which is cheapest?</div>';
        }
      }
      if (st.mode === 'choose' && st.tries) ph += '<div class="pl-stat" style="margin-top:6px"><span>Right picks</span><b>' + st.right + ' / ' + st.tries + '</b></div>';
      stat.innerHTML = ph;

      renderLog();
      if (dStarts.d.open) renderStarts();
      if (dTrees.d.open) renderTrees();
    }
    function line(e, cls) {
      var A = P[e.a], B = P[e.b];
      return '<line class="' + cls + '" x1="' + r1(A.x) + '" y1="' + r1(A.y) + '" x2="' + r1(B.x) + '" y2="' + r1(B.y) + '"/>';
    }

    function renderLog() {
      if (!dLog.d.open) return;
      if (!st.log.length) { dLog.body.innerHTML = '<p class="pl-small">No edges yet. The tree is just ' + esc(st.g.vertices[st.start].id) + '.</p>'; return; }
      var r = ['<table><thead><tr><th>step</th><th>edges leaving the tree</th><th>added</th><th class="pl-num">total</th></tr></thead><tbody>'];
      st.log.forEach(function (L, k) {
        r.push('<tr><td>' + (k + 1) + '</td><td>' + L.cands.map(function (e) { return esc(e.name) + '&nbsp;' + fmtW(e.w); }).join(', ') +
          '</td><td><b>' + esc(L.edge.name) + '</b></td><td class="pl-num">' + fmtW(L.total) + '</td></tr>');
      });
      r.push('</tbody></table>');
      dLog.body.innerHTML = r.join('');
    }

    function renderStarts() {
      if (!ready()) { dStarts.body.innerHTML = '<p class="pl-small">Fill in every weight first.</p>'; return; }
      var r = ['<table><thead><tr><th>start</th><th>edges in the order Prim adds them</th><th class="pl-num">weight</th></tr></thead><tbody>'];
      var totals = {};
      st.g.vertices.forEach(function (v, i) {
        var run = prim(st.g, i);
        totals[run.total] = true;
        r.push('<tr' + (i === st.start ? ' class="pl-hl"' : '') + '><td>' + esc(v.id) + '</td><td>' + run.steps.map(function (s) { return esc(s.edge.name); }).join(', ') +
          '</td><td class="pl-num">' + fmtW(run.total) + '</td></tr>');
      });
      r.push('</tbody></table>');
      var one = Object.keys(totals).length === 1;
      r.push('<p class="pl-conc">' + (one ? 'Every start gives the <b>same total weight</b>, even when the edges come in a different order.'
        : 'The totals differ, which should not happen for a connected graph. Check the weights.') + '</p>');
      dStarts.body.innerHTML = r.join('');
    }

    function renderTrees() {
      if (!ready()) { dTrees.body.innerHTML = '<p class="pl-small">Fill in every weight first.</p>'; return; }
      var trees = spanningTrees(st.g);
      if (!trees) { dTrees.body.innerHTML = '<p class="pl-small">This graph has too many spanning trees to list here.</p>'; return; }
      var best = trees[0].w, nBest = trees.filter(function (t) { return t.w === best; }).length;
      var total = st.treeEdges.reduce(function (a, e) { return a + e.w; }, 0);
      var r = ['<p class="pl-conc" style="margin-top:0">This graph has <b>' + trees.length.toLocaleString('en-US') + '</b> spanning trees. The smallest weight is <b>' + fmtW(best) +
        '</b>' + (nBest > 1 ? ', reached by <b>' + nBest + '</b> different trees (ties make that possible).' : ', and only one tree reaches it.') +
        (done() ? ' Prim\u2019s tree weighs <b>' + fmtW(total) + '</b>' + (total === best ? ': a minimum, as promised.' : '.') : ' Finish Prim\u2019s algorithm and compare.') + '</p>'];
      if (trees.length <= 16) {
        var T = layout(st.g, 96, 70, 10, 9);
        r.push('<div class="pl-thumbs">');
        trees.forEach(function (t) {
          var sv = '<svg viewBox="0 0 96 70" aria-hidden="true">';
          st.g.edges.forEach(function (e) { sv += '<line x1="' + r1(T[e.a].x) + '" y1="' + r1(T[e.a].y) + '" x2="' + r1(T[e.b].x) + '" y2="' + r1(T[e.b].y) + '" stroke="#dde2e7" stroke-width="1.2"/>'; });
          t.edges.forEach(function (q) { var e = st.g.edges[q]; sv += '<line x1="' + r1(T[e.a].x) + '" y1="' + r1(T[e.a].y) + '" x2="' + r1(T[e.b].x) + '" y2="' + r1(T[e.b].y) + '" stroke="' + (t.w === best ? '#1f5fbf' : '#66717d') + '" stroke-width="2.6" stroke-linecap="round"/>'; });
          T.forEach(function (p) { sv += '<circle cx="' + r1(p.x) + '" cy="' + r1(p.y) + '" r="3" fill="#fff" stroke="#66717d"/>'; });
          r.push('<div class="pl-thumb' + (t.w === best ? ' pl-best' : '') + '">' + sv + '</svg>' + (st.g.unit || '') + fmtW(t.w) + '</div>');
        });
        r.push('</div>');
      }
      dTrees.body.innerHTML = r.join('');
    }

    var wInputs = [];
    function buildWeightEditor() {
      dW.body.innerHTML = '';
      wInputs = [];
      var grid = el('div', 'pl-wgrid');
      st.g.edges.forEach(function (e) {
        var lab = el('label', ''), sp = el('span', '', esc(e.name)), inp = document.createElement('input');
        inp.type = 'text'; inp.setAttribute('inputmode', 'decimal'); inp.autocomplete = 'off';
        inp.value = e.w == null ? '' : String(e.w);
        inp.placeholder = '?';
        sp.title = e.name;
        lab.appendChild(sp); lab.appendChild(inp);
        grid.appendChild(lab);
        var apply = function () {
          var t = inp.value.replace(/,/g, '').trim();
          if (t === '') { inp.setAttribute('aria-invalid', 'false'); if (e.w !== null) { e.w = null; afterEdit(); } return; }
          var x = /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
          var good = isFinite(x) && x >= 0;
          inp.setAttribute('aria-invalid', String(!good));
          if (good && x !== e.w) { e.w = x; afterEdit(); }
        };
        inp.addEventListener('input', apply);
        inp.addEventListener('change', apply);
        wInputs.push(inp);
      });
      dW.body.appendChild(grid);
      dW.body.appendChild(el('p', 'pl-small', 'Changing a weight starts the algorithm over. Try making two edges tie.'));
    }
    function afterEdit() {
      if (st.g.name.indexOf('(edited)') < 0 && st.graphKey !== 'capitals') st.g.name += ' (edited)';
      sub.textContent = st.g.name;
      reset();
    }

    /* ---------- events ---------- */
    svg.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('[data-k],[data-v]') : null;
      if (!t) return;
      if (t.hasAttribute('data-v')) tapVertex(+t.getAttribute('data-v'));
      else tapEdge(st.g.edges[+t.getAttribute('data-k')]);
    });
    svg.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var t = ev.target.closest ? ev.target.closest('[data-k],[data-v]') : null;
      if (!t) return;
      ev.preventDefault();
      var sel = t.hasAttribute('data-v') ? '[data-v="' + t.getAttribute('data-v') + '"]' : '[data-k="' + t.getAttribute('data-k') + '"]';
      if (t.hasAttribute('data-v')) tapVertex(+t.getAttribute('data-v')); else tapEdge(st.g.edges[+t.getAttribute('data-k')]);
      var again = svg.querySelector(sel); if (again) again.focus();
    });
    bReset.addEventListener('click', reset);
    bBack.addEventListener('click', function () { back(); render(); });
    bNext.addEventListener('click', function () {
      if (st.mode === 'choose') { st.hint = true; st.msg = { kind: '', title: 'Hint', html: 'The orange edges each connect the tree to a new vertex. Tap the cheapest one.' }; render(); return; }
      next(); render();
    });
    bEnd.addEventListener('click', function () {
      if (st.mode === 'choose') { next(); render(); return; }
      var guard = 0;
      while (ready() && !done() && guard++ < 1000) next();
      render();
    });
    mShow.addEventListener('click', function () { st.mode = 'show'; st.msg = st.log.length ? st.msg : startMsg(); render(); });
    mChoose.addEventListener('click', function () { st.mode = 'choose'; st.msg = st.log.length ? st.msg : startMsg(); render(); });
    gSel.addEventListener('change', function () { loadGraph(gSel.value, false); });
    sSel.addEventListener('change', function () { st.start = +sSel.value; reset(); });
    bNew.addEventListener('click', function () { st.seed = 1 + Math.floor(Math.random() * 9999); loadGraph('random', false); });
    [dLog, dStarts, dTrees].forEach(function (D) { D.d.addEventListener('toggle', render); });

    loadGraph(st.graphKey, false);
    if (has(cfg, 'steps')) { for (var i = 0; i < +cfg.steps; i++) next(); render(); }
  }

  /* ------------------------------------------------------------------ */
  /* 6. Mount, config, iframe sizing (same approach as cube-lab.js)       */
  /* ------------------------------------------------------------------ */
  function frameEl() { try { return window.frameElement; } catch (_) { return null; } }
  function configKeyFrom(id) {
    if (!id) return null;
    var s = String(id).toLowerCase().replace(/\.html?$/, '').replace(/-if$/, '').replace(/-slate$/, '').replace(/_.*$/, '');
    if (BUILTIN_CONFIGS[s]) return s;
    var best = null;
    Object.keys(BUILTIN_CONFIGS).forEach(function (k) { if (s.indexOf(k + '-') === 0 && (!best || k.length > best.length)) best = k; });
    if (best) return best;
    if (/prim|mst|spanning/.test(s)) return 'prim';
    return null;
  }
  function parseCfgAttr(v) {
    if (!v) return null;
    v = String(v).trim();
    if (v.charAt(0) === '{') { try { return JSON.parse(v); } catch (_) { return null; } }
    var k = configKeyFrom(v);
    return k ? Object.assign({}, BUILTIN_CONFIGS[k]) : null;
  }
  function resolveConfig(mount) {
    var cfg = parseCfgAttr(mount.getAttribute('data-prim-lab'));
    if (!cfg) {
      var fe = frameEl(), ids = [mount.id, fe && fe.id, location.pathname.split('/').pop()];
      for (var i = 0; i < ids.length && !cfg; i++) { var k = configKeyFrom(ids[i]); if (k) cfg = Object.assign({}, BUILTIN_CONFIGS[k]); }
    }
    if (!cfg && Array.isArray(window.PRIM_LAB_QUEUE) && window.PRIM_LAB_QUEUE.length) {
      var q = window.PRIM_LAB_QUEUE.shift();
      cfg = typeof q === 'string' ? parseCfgAttr(q) : q;
    }
    if (!cfg) { var mm = /[?&]prim=([^&#]+)/.exec(location.search); if (mm) cfg = parseCfgAttr(decodeURIComponent(mm[1])); }
    return cfg || Object.assign({}, BUILTIN_CONFIGS.prim);
  }
  function looksLikeSlate(n) {
    return n && n.nodeType === 1 && !/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName) &&
      ((n.id && /slate/i.test(n.id)) || (n.classList && n.classList.contains('slate')) || n.hasAttribute('data-prim-lab'));
  }
  function free(n) { return !n.classList.contains('prim-lab'); }
  function findSlateNear(script) {
    if (!script || !script.parentNode) return null;
    for (var node = script.previousElementSibling; node; node = node.previousElementSibling) {
      if (looksLikeSlate(node) && free(node)) return node;
      var inner = node.querySelectorAll ? node.querySelectorAll('[id*="slate"], .slate, [data-prim-lab]') : [];
      for (var i = inner.length - 1; i >= 0; i--) if (free(inner[i])) return inner[i];
    }
    return null;
  }
  function releaseBox(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    if (!/aspect-ratio|height/i.test(el.getAttribute('style') || '') && !el.hasAttribute('height')) return;
    el.style.setProperty('aspect-ratio', 'auto');
    el.style.setProperty('height', 'auto');
    el.removeAttribute('height');
  }
  function trimIframeChrome(mount) {
    mount.style.setProperty('width', '100%');
    mount.style.setProperty('max-width', '100%');
    mount.removeAttribute('width');
    releaseBox(mount); releaseBox(mount.parentElement);
    var fe = frameEl();
    if (!fe) return;
    fe.style.setProperty('max-width', '100%');
    var top = mount;
    while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
    var visibleBefore = false;
    for (var n = top.previousElementSibling; n; n = n.previousElementSibling) {
      if (/^(SCRIPT|STYLE|LINK|META)$/.test(n.tagName)) continue;
      var hidden = false;
      try { hidden = window.getComputedStyle(n).display === 'none'; } catch (_) {}
      if (!hidden) { visibleBefore = true; break; }
    }
    if (!visibleBefore) {
      [document.documentElement, document.body].forEach(function (e) { e.style.setProperty('margin', '0'); e.style.setProperty('padding', '0'); });
      document.body.style.setProperty('max-width', 'none');
    }
  }
  function keepFrameSized() {
    var fe = frameEl();
    if (!fe || window.__primLabSizer) return;
    window.__primLabSizer = true;
    var px = function (v) { return parseFloat(v) || 0; };
    var contentHeight = function () {
      var sy = window.pageYOffset || 0, bottom = 0;
      for (var i = 0; i < document.body.children.length; i++) {
        var e = document.body.children[i];
        if (/^(SCRIPT|STYLE|LINK|META)$/.test(e.tagName)) continue;
        var cs = window.getComputedStyle(e);
        if (cs.display === 'none' || cs.position === 'fixed') continue;
        bottom = Math.max(bottom, e.getBoundingClientRect().bottom + sy + px(cs.marginBottom));
      }
      var labs = document.querySelectorAll('.prim-lab');
      for (var j = 0; j < labs.length; j++) bottom = Math.max(bottom, labs[j].getBoundingClientRect().top + sy + labs[j].scrollHeight);
      var bs = window.getComputedStyle(document.body);
      return Math.ceil(bottom + px(bs.paddingBottom) + px(bs.marginBottom));
    };
    var last = 0, queued = false;
    var apply = function () {
      queued = false;
      var h = contentHeight() + 4;
      if (h > 20 && Math.abs(h - last) > 1) {
        last = h;
        fe.style.setProperty('height', h + 'px', 'important');
        fe.style.setProperty('aspect-ratio', 'auto', 'important');
        fe.removeAttribute('height');
        var w = fe.parentElement;
        if (w && /aspect-ratio|height/i.test(w.getAttribute('style') || '')) {
          w.style.setProperty('aspect-ratio', 'auto', 'important');
          w.style.setProperty('height', 'auto', 'important');
        }
      }
    };
    var soon = function () { if (!queued) { queued = true; requestAnimationFrame(apply); } };
    apply();
    requestAnimationFrame(apply);
    window.addEventListener('load', apply);
    window.addEventListener('resize', soon);
    document.addEventListener('toggle', soon, true);
    document.addEventListener('click', function () { setTimeout(soon, 0); }, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(apply);
    [250, 1000, 2500].forEach(function (ms) { setTimeout(apply, ms); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(soon);
      ro.observe(document.body);
      var labs = document.querySelectorAll('.prim-lab');
      for (var i = 0; i < labs.length; i++) ro.observe(labs[i]);
    }
  }
  function build(mount, cfgOverride) {
    if (!mount || mount.classList.contains('prim-lab')) return;
    injectCSS();
    var cfg = cfgOverride || resolveConfig(mount);
    try { trimIframeChrome(mount); buildLab(mount, cfg); }
    catch (err) {
      mount.classList.add('prim-lab');
      mount.innerHTML = '<p style="color:#b42318">Prim Lab could not start: ' + esc(err && err.message || err) + '</p>';
      if (window.console) console.error(err);
    }
    keepFrameSized();
  }
  function start() {
    var tagged = document.querySelectorAll('[data-prim-lab]:not(.prim-lab)');
    if (tagged.length) { for (var i = 0; i < tagged.length; i++) build(tagged[i]); return; }
    var slate = findSlateNear(SCRIPT);
    if (slate) { build(slate); return; }
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start, { once: true }); return; }
    if (document.querySelector('[data-prim-lab]')) return;
    var div = document.createElement('div');
    if (SCRIPT && SCRIPT.parentNode && SCRIPT.parentNode !== document.head) SCRIPT.parentNode.insertBefore(div, SCRIPT.nextSibling);
    else document.body.appendChild(div);
    build(div);
  }
  if (!window.PrimLab) {
    window.PrimLab = { normalize: normalize, prim: prim, kruskalWeight: kruskalWeight, spanningTrees: spanningTrees, frontier: frontier,
      graphs: { conveyor: conveyor, practice: practice, capitals: capitals, random: randomGraph }, haversineMiles: haversineMiles,
      configs: BUILTIN_CONFIGS, configKeyFrom: configKeyFrom, mount: function (elm, cfg) { build(elm, cfg ? Object.assign({}, cfg) : null); } };
  }
  start();
})();