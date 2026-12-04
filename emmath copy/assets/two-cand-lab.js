/*!
 * EMM Two-Candidate Lab v1.0
 * Fairness-criteria checker for two-candidate voting systems, for Section 7.1 of
 * Explorations in Modern Mathematics (emmath.org).
 *
 * Systems: majority rule, minority rule, dictatorship, imposed rule, weighted votes,
 * districts (an Electoral-College-style rule), supermajority, and a build-your-own table
 * (Toby's system in Investigation 7.1.7). For any system the lab checks, by trying every
 * possible way the votes could fall, whether it is anonymous, neutral, monotone, and
 * never ties, and shows a counterexample when it is not.
 *
 * No dependencies; safe to load more than once; CSS scoped under .tc.
 * Place an instance with a PreTeXt slate  <slate xml:id="twocand-toby" surface="div"/>,
 * an HTML element  <div data-two-cand="systems"></div>,  or
 * (window.TWO_CAND_QUEUE = window.TWO_CAND_QUEUE || []).push({target:'id', ...}).
 */
(function (root) {
  'use strict';
  if (root && root.EMMTwoCand && root.EMMTwoCand.boot) { if (typeof document !== 'undefined') root.EMMTwoCand.boot(); return; }

  var TIE = 2;

  /* =====================================================================
   * ENGINE. A profile is an integer: bit i = 1 means voter i votes for candidate 1.
   * An outcome is 0 (candidate 0 wins), 1 (candidate 1 wins), 2 (tie) or null (unknown).
   * ===================================================================== */
  function bit(p, i) { return (p >> i) & 1; }
  function ones(p) { var c = 0; while (p) { c += p & 1; p >>= 1; } return c; }

  var SYSTEMS = {
    majority: { label: 'Majority rule', f: function (p, N) { var b = ones(p), a = N - b; return a > b ? 0 : b > a ? 1 : TIE; } },
    minority: { label: 'Minority rule', f: function (p, N) { var b = ones(p), a = N - b; return a < b ? 0 : b < a ? 1 : TIE; } },
    dictator: { label: 'Dictatorship', f: function (p, N, o) { return bit(p, o.dictator || 0); } },
    imposed: { label: 'Imposed rule', f: function (p, N, o) { return o.imposed || 0; } },
    weighted: { label: 'Weighted votes', f: function (p, N, o) {
      var a = 0, b = 0;
      for (var i = 0; i < N; i++) { var w = (o.weights && o.weights[i] !== undefined) ? o.weights[i] : 1; if (bit(p, i)) b += w; else a += w; }
      return a > b ? 0 : b > a ? 1 : TIE;
    } },
    districts: { label: 'Districts (3 districts of 3)', fixedN: 9, f: function (p, N) {
      var da = 0, db = 0;
      for (var d = 0; d < 3; d++) { var b = 0; for (var k = 0; k < 3; k++) b += bit(p, 3 * d + k); if (b >= 2) db++; else da++; }
      return da > db ? 0 : 1;
    } },
    supermajority: { label: 'Supermajority', f: function (p, N, o) {
      var a = N - ones(p), thr = o.threshold || 0.6;
      return a >= thr * N - 1e-9 ? 0 : 1;
    } },
    custom: { label: 'Build your own (fill in a table)', maxN: 4, minN: 2, f: function (p, N, o) {
      var v = o.table ? o.table[p] : undefined;
      return v === undefined ? null : v;
    } }
  };

  function outcomes(sys, N, o) {
    var S = SYSTEMS[sys], out = [];
    for (var p = 0; p < (1 << N); p++) out.push(S.f(p, N, o || {}));
    return out;
  }

  function flip(x) { return x === 0 ? 1 : x === 1 ? 0 : x; }

  // Check every criterion by brute force. Returns {anonymous, neutral, monotone, decisive, same:[...]}.
  // Each criterion: {ok: true|false|null, cex: {...}} where null = undetermined (custom table with blanks).
  function check(f, N) {
    var P = 1 << N, full = (1 << N) - 1, unknown = f.some(function (x) { return x === null; });
    var res = {};
    // Anonymous: swapping two voters' ballots never changes the outcome
    var anon = { ok: true }, anonUnk = false;
    outer1:
    for (var p = 0; p < P; p++) for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) {
      if (bit(p, i) === bit(p, j)) continue;
      var q = p ^ (1 << i) ^ (1 << j);
      if (f[p] === null || f[q] === null) { anonUnk = true; continue; }
      if (f[p] !== f[q]) { anon = { ok: false, cex: { p: p, q: q, i: i, j: j } }; break outer1; }
    }
    if (anon.ok && anonUnk) anon.ok = null;
    res.anonymous = anon;
    // Neutral: if every voter switches, the outcome switches
    var neu = { ok: true }, neuUnk = false;
    for (var p2 = 0; p2 < P; p2++) {
      var q2 = p2 ^ full;
      if (f[p2] === null || f[q2] === null) { neuUnk = true; continue; }
      if (f[q2] !== flip(f[p2])) { neu = { ok: false, cex: { p: p2, q: q2 } }; break; }
    }
    if (neu.ok && neuUnk) neu.ok = null;
    res.neutral = neu;
    // Monotone: if X wins and some voters switch to X (no one leaves X), X does not lose
    var best = null, monoUnk = false;
    for (var X = 0; X <= 1; X++) for (var p3 = 0; p3 < P; p3++) {
      var S = 0;
      for (var v = 0; v < N; v++) if (bit(p3, v) !== X) S |= (1 << v);
      for (var T = S; T > 0; T = (T - 1) & S) {
        var q3 = X === 1 ? (p3 | T) : (p3 & ~T);
        if (f[p3] === null || f[q3] === null) {
          if ((f[p3] === null || f[p3] === X) && (f[q3] === null || f[q3] === 1 - X)) monoUnk = true;
          continue;
        }
        if (f[p3] === X && f[q3] === 1 - X) {
          var c = ones(T);
          if (!best || c < best.n) best = { p: p3, q: q3, X: X, T: T, n: c };
        }
      }
    }
    res.monotone = best ? { ok: false, cex: best } : { ok: monoUnk ? null : true };
    // Decisive: never a tie
    var tieAt = -1;
    for (var p4 = 0; p4 < P; p4++) if (f[p4] === TIE) { tieAt = p4; break; }
    res.decisive = tieAt >= 0 ? { ok: false, cex: { p: tieAt } } : { ok: unknown ? null : true };
    // Equivalent familiar systems
    res.same = [];
    if (!unknown) {
      var cands = [{ k: 'majority' }, { k: 'minority' }, { k: 'imposed', o: { imposed: 0 } }, { k: 'imposed', o: { imposed: 1 } }];
      for (var d = 0; d < N; d++) cands.push({ k: 'dictator', o: { dictator: d } });
      cands.forEach(function (c) {
        var g = outcomes(c.k, N, c.o);
        if (g.every(function (x, idx) { return x === f[idx]; })) res.same.push(c);
      });
    }
    return res;
  }

  var Engine = { SYSTEMS: SYSTEMS, outcomes: outcomes, check: check, ones: ones, bit: bit };

  var CONFIGS = {
    systems: { title: 'Two-candidate voting systems', systems: ['majority', 'minority', 'dictator', 'imposed'], system: 'majority',
      cands: [['A', 'Angela'], ['S', 'Stanley']], voters: 5 },
    toby: { title: 'Toby\u2019s voting system', systems: ['custom', 'majority', 'minority', 'dictator', 'imposed'], system: 'custom',
      cands: [['A', 'Andy'], ['M', 'Michael']], voters: ['Jim', 'Pam', 'Kevin'], table: { AMM: 'A', AAM: 'M', MMA: 'M' }, profile: 'AMM' },
    real: { title: 'Real-world rules for two options', systems: ['weighted', 'districts', 'supermajority', 'majority'], system: 'districts',
      cands: [['A', 'A'], ['B', 'B']], voters: 9 },
    all: { title: 'Two-candidate voting systems', systems: Object.keys(SYSTEMS), system: 'majority', cands: [['A', 'A'], ['B', 'B']], voters: 5 }
  };

  var api = { Engine: Engine, CONFIGS: CONFIGS, version: '1.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') { if (root) root.EMMTwoCand = api; return; }

  /* =====================================================================
   * UI
   * ===================================================================== */
  var CSS = [
    '.tc{--tc-bg:#fff;--tc-fg:#1d2330;--tc-muted:#5b6475;--tc-line:#d6dbe4;--tc-soft:#f3f5f9;--tc-acc:#1f5fa8;--tc-acc-soft:#e6eef9;--tc-c0:#1f5fa8;--tc-c0-soft:#e3edfa;--tc-c1:#c0640a;--tc-c1-soft:#fdeedd;',
    '--tc-ok:#1b7a3a;--tc-ok-soft:#e5f4ea;--tc-bad:#b3261e;--tc-bad-soft:#fdecea;--tc-hi:#e07b00;--tc-hi-soft:#fff1dc;',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:15px;line-height:1.45;color:var(--tc-fg);background:var(--tc-bg);',
    'border:1px solid var(--tc-line);border-radius:12px;padding:14px;max-width:860px;margin:0 auto;box-sizing:border-box;text-align:left}',
    '.tc.tc-dark{--tc-bg:#1b1e25;--tc-fg:#e7eaf0;--tc-muted:#a3abba;--tc-line:#3a404c;--tc-soft:#252a33;--tc-acc:#7fb0f0;--tc-acc-soft:#22344d;--tc-c0:#7fb0f0;--tc-c0-soft:#22344d;--tc-c1:#ffb45c;--tc-c1-soft:#3d2f1c;--tc-ok:#6fd08f;--tc-ok-soft:#1c3324;--tc-bad:#ff8a80;--tc-bad-soft:#3d2120;--tc-hi:#ffb45c;--tc-hi-soft:#3d2f1c}',
    '.tc *,.tc *:before,.tc *:after{box-sizing:border-box}',
    '.tc h3.tc-title{font-size:1.1em;margin:0 0 10px;font-weight:650;line-height:1.3}',
    '.tc select,.tc input{font:inherit;font-size:16px;color:var(--tc-fg);background:var(--tc-bg);border:1px solid var(--tc-line);border-radius:7px;padding:5px 8px;max-width:100%}',
    '.tc button{font:inherit;font-size:14px;color:var(--tc-fg);background:var(--tc-soft);border:1px solid var(--tc-line);border-radius:7px;padding:6px 11px;cursor:pointer;min-height:34px;line-height:1.2}',
    '.tc button:hover{border-color:var(--tc-acc)}',
    '.tc button:focus-visible,.tc select:focus-visible,.tc input:focus-visible{outline:2px solid var(--tc-acc);outline-offset:1px}',
    '.tc button.tc-primary{background:var(--tc-acc);border-color:var(--tc-acc);color:#fff}',
    '.tc.tc-dark button.tc-primary{color:#10151d}',
    '.tc button[disabled]{opacity:.45;cursor:default}',
    '.tc .tc-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:0 0 10px}',
    '.tc .tc-row label{display:inline-flex;align-items:center;gap:6px}',
    '.tc .tc-lbl{font-weight:600}',
    '.tc .tc-hint{font-size:13px;color:var(--tc-muted)}',
    '.tc .tc-voters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}',
    '.tc .tc-district{display:flex;flex-wrap:wrap;gap:8px;padding:8px;border:1px dashed var(--tc-line);border-radius:10px;align-items:flex-start}',
    '.tc .tc-district>.tc-dlabel{width:100%;font-size:12.5px;color:var(--tc-muted);font-weight:600}',
    '.tc .tc-voter{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:64px;padding:6px 6px 8px;border:1px solid var(--tc-line);border-radius:10px;background:var(--tc-soft)}',
    '.tc .tc-voter .tc-vname{font-size:13px;color:var(--tc-muted);white-space:nowrap}',
    '.tc .tc-voter .tc-dict{font-size:11px;color:var(--tc-hi);font-weight:700}',
    '.tc .tc-vote{min-width:48px;min-height:40px;font-size:17px;font-weight:700;border-radius:8px;touch-action:manipulation}',
    '.tc .tc-vote.tc-v0{background:var(--tc-c0-soft);border-color:var(--tc-c0);color:var(--tc-c0)}',
    '.tc .tc-vote.tc-v1{background:var(--tc-c1-soft);border-color:var(--tc-c1);color:var(--tc-c1)}',
    '.tc .tc-voter input.tc-w{width:4.2em;text-align:center;padding:2px 4px}',
    '.tc .tc-result{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;padding:10px 12px;border-radius:10px;background:var(--tc-acc-soft);margin:0 0 12px}',
    '.tc .tc-result .tc-big{font-size:1.15em;font-weight:700}',
    '.tc .tc-result .tc-tally{font-size:13.5px;color:var(--tc-muted)}',
    '.tc .tc-c0t{color:var(--tc-c0);font-weight:700}',
    '.tc .tc-c1t{color:var(--tc-c1);font-weight:700}',
    '.tc .tc-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}',
    '.tc table{border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '.tc table.tc-table{margin:0 0 12px}',
    '.tc table.tc-table th,.tc table.tc-table td{border:1px solid var(--tc-line);padding:4px 10px;text-align:center;white-space:nowrap}',
    '.tc table.tc-table th{background:var(--tc-soft);font-weight:600}',
    '.tc table.tc-table tr.tc-cur td{background:var(--tc-hi-soft)}',
    '.tc table.tc-table tr.tc-pick{cursor:pointer}',
    '.tc table.tc-table button.tc-cell{min-width:58px;min-height:30px;padding:2px 8px;font-weight:700}',
    '.tc table.tc-table button.tc-cell.tc-unset{color:var(--tc-muted);font-weight:500}',
    '.tc .tc-box{border:1px solid var(--tc-line);border-radius:10px;padding:10px 12px;margin:0 0 6px}',
    '.tc .tc-box h4{margin:0 0 4px;font-size:14px}',
    '.tc table.tc-crit{width:100%;margin:6px 0 8px}',
    '.tc table.tc-crit td{border-top:1px solid var(--tc-line);padding:8px 6px;vertical-align:top}',
    '.tc table.tc-crit td.tc-name{width:34%}',
    '.tc table.tc-crit td.tc-name small{display:block;color:var(--tc-muted);font-size:12.5px}',
    '.tc .tc-yn{display:inline-flex;gap:4px;white-space:nowrap}',
    '.tc .tc-yn button{min-width:52px}',
    '.tc .tc-yn button[aria-pressed="true"]{background:var(--tc-acc);border-color:var(--tc-acc);color:#fff}',
    '.tc.tc-dark .tc-yn button[aria-pressed="true"]{color:#10151d}',
    '.tc .tc-verdict{font-weight:650}',
    '.tc .tc-good{color:var(--tc-ok)}',
    '.tc .tc-badc{color:var(--tc-bad)}',
    '.tc .tc-unk{color:var(--tc-muted)}',
    '.tc .tc-cex{font-size:13.5px;margin-top:3px}',
    '.tc .tc-prof{display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;background:var(--tc-soft);border:1px solid var(--tc-line);border-radius:5px;padding:0 5px;margin:0 2px;white-space:nowrap}',
    '.tc .tc-cex button{min-height:26px;padding:1px 8px;font-size:12.5px;margin-left:4px}',
    '.tc .tc-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.tc .tc-msg{font-weight:600;font-size:14px}',
    '.tc .tc-same{margin:8px 0 0;font-size:14px}',
    '@media (max-width:520px){.tc{padding:10px}.tc table.tc-crit,.tc table.tc-crit tbody,.tc table.tc-crit tr,.tc table.tc-crit td{display:block;width:100%!important}',
    '.tc table.tc-crit td{border-top:none;padding:4px 2px}.tc table.tc-crit tr{border-top:1px solid var(--tc-line);padding:6px 0}.tc .tc-voter{min-width:58px}}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('emm-two-cand-css')) return;
    var st = document.createElement('style');
    st.id = 'emm-two-cand-css';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (k) { add(el, k); }); return; }
    el.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  }

  var CRITERIA = [
    { k: 'anonymous', name: 'Anonymous', sub: 'treats all voters equally' },
    { k: 'neutral', name: 'Neutral', sub: 'treats both candidates equally' },
    { k: 'monotone', name: 'Monotone', sub: 'gaining votes never turns a winner into a loser' },
    { k: 'decisive', name: 'Never ties', sub: 'always picks a winner' }
  ];

  function mount(el, cfg) {
    if (!el || el.__tc) return;
    injectCSS();
    cfg = Object.assign({}, CONFIGS.systems, cfg || {});
    var cands = (cfg.cands || [['A', 'A'], ['B', 'B']]).map(function (c) { return { short: c[0], name: c[1] || c[0] }; });
    var systems = (cfg.systems || Object.keys(SYSTEMS)).filter(function (s) { return SYSTEMS[s]; });
    var namedVoters = Array.isArray(cfg.voters) ? cfg.voters.slice() : null;
    var startN = namedVoters ? namedVoters.length : Math.max(2, Math.min(9, cfg.voters || 5));

    var st = {
      sys: systems.indexOf(cfg.system) >= 0 ? cfg.system : systems[0],
      N: startN, p: 0, dictator: 0, imposed: 0, threshold: 0.6, weights: null,
      table: {}, pred: {}, shown: false, checked: false, mark: {}, focusRow: null
    };
    // Prefill the custom table from {"AMM":"A",...}
    function loadTable() {
      st.table = {};
      if (!cfg.table || st.N !== startN) return;
      Object.keys(cfg.table).forEach(function (key) {
        if (key.length !== st.N) return;
        var p = 0;
        for (var i = 0; i < key.length; i++) { var c = key[i] === cands[1].short ? 1 : 0; if (c) p |= (1 << i); }
        var v = cfg.table[key];
        st.table[p] = v === cands[0].short ? 0 : v === cands[1].short ? 1 : TIE;
      });
    }
    loadTable();
    if (cfg.profile) { var pp = 0; for (var i0 = 0; i0 < cfg.profile.length; i0++) if (cfg.profile[i0] === cands[1].short) pp |= (1 << i0); st.p = pp; }

    var rootEl = h('div', { class: 'tc', role: 'region', 'aria-label': cfg.title || 'Two-candidate voting systems' });
    el.innerHTML = '';
    el.appendChild(rootEl);
    el.__tc = true;

    function voterName(i) { return namedVoters && namedVoters[i] ? namedVoters[i] : 'Voter ' + (i + 1); }
    function weights() {
      if (!st.weights || st.weights.length !== st.N) { st.weights = []; for (var i = 0; i < st.N; i++) st.weights.push(i === 0 ? st.N : 1); }
      return st.weights;
    }
    function opts() { return { dictator: st.dictator, imposed: st.imposed, threshold: st.threshold, weights: weights(), table: st.table }; }
    function resetChecks() { st.pred = {}; st.shown = false; st.checked = false; st.mark = {}; }
    function setN(n) {
      var S = SYSTEMS[st.sys];
      n = Math.max(S.minN || 2, Math.min(S.maxN || 9, n));
      if (S.fixedN) n = S.fixedN;
      if (namedVoters && n !== namedVoters.length) namedVoters = null;
      if (n !== st.N) { st.N = n; st.p = st.p & ((1 << n) - 1); st.weights = null; loadTable(); }
      if (st.dictator >= st.N) st.dictator = 0;
    }
    function profText(p) {
      var s = [];
      for (var i = 0; i < st.N; i++) s.push(cands[bit(p, i)].short + (st.sys === 'districts' && i % 3 === 2 && i < st.N - 1 ? ' |' : ''));
      return s.join(' ');
    }
    function names(mask) { var a = []; for (var i = 0; i < st.N; i++) if (mask & (1 << i)) a.push(voterName(i)); return a.length <= 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1]; }

    function render() {
      rootEl.innerHTML = '';
      rootEl.appendChild(h('h3', { class: 'tc-title' }, cfg.title || 'Two-candidate voting systems'));
      var S = SYSTEMS[st.sys];
      // system picker
      var sysSel = h('select', { 'aria-label': 'Voting system', onchange: function (e) { st.sys = e.target.value; setN(st.N); resetChecks(); render(); } });
      systems.forEach(function (k) { sysSel.appendChild(h('option', { value: k, selected: k === st.sys }, SYSTEMS[k].label)); });
      var row = h('div', { class: 'tc-row' }, h('label', null, h('span', { class: 'tc-lbl' }, 'System'), sysSel));
      if (st.sys === 'dictator') {
        var ds = h('select', { 'aria-label': 'Dictator', onchange: function (e) { st.dictator = +e.target.value; resetChecks(); render(); } });
        for (var i = 0; i < st.N; i++) ds.appendChild(h('option', { value: i, selected: i === st.dictator }, voterName(i)));
        row.appendChild(h('label', null, 'Dictator:', ds));
      } else if (st.sys === 'imposed') {
        var is = h('select', { 'aria-label': 'Imposed winner', onchange: function (e) { st.imposed = +e.target.value; resetChecks(); render(); } });
        cands.forEach(function (c, k) { is.appendChild(h('option', { value: k, selected: k === st.imposed }, c.name)); });
        row.appendChild(h('label', null, 'Winner decided in advance:', is));
      } else if (st.sys === 'supermajority') {
        var ts = h('select', { 'aria-label': 'Threshold', onchange: function (e) { st.threshold = +e.target.value; resetChecks(); render(); } });
        [[0.6, '60%'], [2 / 3, 'two-thirds']].forEach(function (t) { ts.appendChild(h('option', { value: t[0], selected: Math.abs(t[0] - st.threshold) < 1e-9 }, t[1])); });
        row.appendChild(h('label', null, cands[0].name + ' needs at least', ts));
      }
      rootEl.appendChild(row);
      var desc = {
        majority: 'The candidate with more votes wins; equal votes is a tie.',
        minority: 'The candidate with fewer votes wins; equal votes is a tie.',
        dictator: 'Whoever ' + voterName(st.dictator) + ' votes for wins.',
        imposed: cands[st.imposed].name + ' wins no matter how anyone votes.',
        weighted: 'Each voter\u2019s vote counts as many times as their weight (like shares of stock with different voting power).',
        districts: 'Nine voters in three districts. Each district goes to its majority; the candidate who wins more districts wins (like the Electoral College).',
        supermajority: cands[0].name + ' wins only with at least ' + (Math.abs(st.threshold - 0.6) < 1e-9 ? '60%' : 'two-thirds') + ' of the votes (' + Math.ceil(st.threshold * st.N - 1e-9) + ' of ' + st.N + '); otherwise ' + cands[1].name + ' wins (like a constitutional amendment that needs 60%).',
        custom: 'Decide the winner for each way the votes could fall. Tap a winner cell to cycle ? \u2192 ' + cands[0].short + ' \u2192 ' + cands[1].short + ' \u2192 Tie.'
      };
      rootEl.appendChild(h('p', { class: 'tc-hint', style: 'margin:-4px 0 10px' }, desc[st.sys]));

      // voter count
      var minN = S.minN || 2, maxN = S.fixedN || S.maxN || 9;
      if (!S.fixedN) {
        rootEl.appendChild(h('div', { class: 'tc-row' }, h('span', { class: 'tc-lbl' }, 'Voters'),
          h('button', { type: 'button', 'aria-label': 'Fewer voters', disabled: st.N <= minN, onclick: function () { setN(st.N - 1); resetChecks(); render(); } }, '\u2212'),
          h('span', { 'aria-live': 'polite' }, String(st.N)),
          h('button', { type: 'button', 'aria-label': 'More voters', disabled: st.N >= maxN, onclick: function () { setN(st.N + 1); resetChecks(); render(); } }, '+'),
          h('span', { class: 'tc-hint' }, 'Tap a ballot to switch that vote.')));
      } else rootEl.appendChild(h('p', { class: 'tc-hint', style: 'margin:0 0 8px' }, 'Tap a ballot to switch that vote.'));

      // voters
      var vwrap = h('div', { class: 'tc-voters' });
      var cards = [];
      for (var v = 0; v < st.N; v++) cards.push(voterCard(v));
      if (st.sys === 'districts') {
        for (var d = 0; d < 3; d++) {
          var dv = h('div', { class: 'tc-district' }, h('div', { class: 'tc-dlabel' }, 'District ' + (d + 1)));
          cards.slice(3 * d, 3 * d + 3).forEach(function (c) { dv.appendChild(c); });
          vwrap.appendChild(dv);
        }
      } else cards.forEach(function (c) { vwrap.appendChild(c); });
      rootEl.appendChild(vwrap);

      // result
      var f = S.f(st.p, st.N, opts());
      var b = ones(st.p), a = st.N - b;
      var tally = [h('span', { class: 'tc-c0t' }, cands[0].name), ': ' + a + ' vote' + (a === 1 ? '' : 's') + ' \u00b7 ', h('span', { class: 'tc-c1t' }, cands[1].name), ': ' + b + ' vote' + (b === 1 ? '' : 's')];
      if (st.sys === 'weighted') {
        var w = weights(), wa = 0, wb = 0;
        for (var k = 0; k < st.N; k++) { if (bit(st.p, k)) wb += w[k]; else wa += w[k]; }
        tally.push(' \u00b7 weighted: ' + wa + ' to ' + wb);
      }
      if (st.sys === 'districts') {
        var dw = [];
        for (var dd = 0; dd < 3; dd++) { var bb = 0; for (var kk = 0; kk < 3; kk++) bb += bit(st.p, 3 * dd + kk); dw.push(bb >= 2 ? cands[1].short : cands[0].short); }
        tally.push(' \u00b7 districts: ' + dw.join(', '));
      }
      rootEl.appendChild(h('div', { class: 'tc-result', 'aria-live': 'polite' },
        h('span', { class: 'tc-big' }, f === null ? 'Result: not decided yet' : f === TIE ? 'Result: a tie' : 'Winner: ' + cands[f].name), h('span', { class: 'tc-tally' }, tally)));

      if (st.sys === 'custom') rootEl.appendChild(renderTable());
      rootEl.appendChild(renderCriteria());
      autosize();
    }

    function voterCard(v) {
      var vote = bit(st.p, v);
      var isDict = st.sys === 'dictator' && v === st.dictator;
      var card = h('div', { class: 'tc-voter' }, h('span', { class: 'tc-vname' }, voterName(v)));
      card.appendChild(h('button', { type: 'button', class: 'tc-vote tc-v' + vote, 'aria-label': voterName(v) + ' votes for ' + cands[vote].name + '. Tap to switch.',
        onclick: function () { st.p ^= (1 << v); render(); } }, cands[vote].short));
      if (isDict) card.appendChild(h('span', { class: 'tc-dict' }, 'DICTATOR'));
      if (st.sys === 'weighted') {
        card.appendChild(h('input', { class: 'tc-w', type: 'text', inputmode: 'numeric', value: String(weights()[v]), 'aria-label': 'Weight of ' + voterName(v),
          onchange: function (e) { var x = Math.max(0, Math.floor(Number(e.target.value) || 0)); weights()[v] = x; resetChecks(); render(); } }));
      }
      return card;
    }

    function renderTable() {
      var hdr = h('tr');
      for (var i = 0; i < st.N; i++) hdr.appendChild(h('th', null, voterName(i)));
      hdr.appendChild(h('th', null, 'Winner'));
      var tb = h('table', { class: 'tc-table' }, h('thead', null, hdr));
      var body = h('tbody');
      for (var r = 0; r < (1 << st.N); r++) {
        // rows in "truth table" order with voter 1 as the most significant position
        var p = 0;
        for (var j = 0; j < st.N; j++) if ((r >> (st.N - 1 - j)) & 1) p |= (1 << j);
        (function (p) {
          var tr = h('tr', { class: 'tc-pick' + (p === st.p ? ' tc-cur' : ''), title: 'Show this profile' });
          for (var j2 = 0; j2 < st.N; j2++) tr.appendChild(h('td', { class: bit(p, j2) ? 'tc-c1t' : 'tc-c0t' }, cands[bit(p, j2)].short));
          var v = st.table[p];
          var label = v === undefined ? '?' : v === TIE ? 'Tie' : cands[v].short;
          var btn = h('button', { type: 'button', class: 'tc-cell' + (v === undefined ? ' tc-unset' : ''), 'aria-label': 'Winner for ' + profText(p) + ': ' + label + '. Tap to change.',
            onclick: function (e) {
              e.stopPropagation();
              var cur = st.table[p];
              if (cur === undefined) st.table[p] = 0; else if (cur === 0) st.table[p] = 1; else if (cur === 1) st.table[p] = TIE; else delete st.table[p];
              st.p = p; resetChecks(); render();
            } }, label);
          tr.appendChild(h('td', null, btn));
          tr.addEventListener('click', function () { st.p = p; render(); });
          body.appendChild(tr);
        })(p);
      }
      tb.appendChild(body);
      var wrap = h('div', null, h('div', { class: 'tc-scroll' }, tb));
      var filled = Object.keys(st.table).length, totalRows = 1 << st.N;
      wrap.appendChild(h('div', { class: 'tc-row' },
        h('span', { class: 'tc-hint' }, filled + ' of ' + totalRows + ' rows filled.'),
        h('button', { type: 'button', onclick: function () { st.table = {}; resetChecks(); render(); } }, 'Clear table'),
        cfg.table && st.N === startN ? h('button', { type: 'button', onclick: function () { loadTable(); resetChecks(); render(); } }, 'Restore given rows') : null));
      return wrap;
    }

    function renderCriteria() {
      var f = outcomes(st.sys, st.N, opts());
      var res = check(f, st.N);
      var box = h('div', { class: 'tc-box' }, h('h4', null, 'Which fairness criteria does this system satisfy?'));
      box.appendChild(h('div', { class: 'tc-hint' }, 'Predict first, then check. The lab tries all ' + (1 << st.N) + ' ways the ' + st.N + ' votes could fall.'));
      var tb = h('table', { class: 'tc-crit' });
      CRITERIA.forEach(function (c) {
        var r = res[c.k];
        var tr = h('tr', null, h('td', { class: 'tc-name' }, h('b', null, c.name), h('small', null, c.sub)));
        var yn = h('span', { class: 'tc-yn', role: 'group', 'aria-label': 'Your prediction for ' + c.name });
        [['yes', 'Yes'], ['no', 'No']].forEach(function (o) {
          yn.appendChild(h('button', { type: 'button', 'aria-pressed': st.pred[c.k] === o[0] ? 'true' : 'false', 'data-crit': c.k, 'data-val': o[0],
            onclick: function () { st.pred[c.k] = o[0]; st.mark = {}; st.checked = false; render(); } }, o[1]));
        });
        tr.appendChild(h('td', null, yn));
        var out = h('td', { class: 'tc-out', 'data-out': c.k });
        if (st.checked || st.shown) {
          var verdict = r.ok === true ? h('span', { class: 'tc-verdict tc-good' }, '\u2713 Satisfied') : r.ok === false ? h('span', { class: 'tc-verdict tc-badc' }, '\u2717 Not satisfied') : h('span', { class: 'tc-verdict tc-unk' }, 'Not determined yet');
          var mk = st.mark[c.k];
          var predNote = st.checked && mk !== undefined ? h('span', { class: mk ? 'tc-good' : 'tc-badc', style: 'margin-left:8px;font-size:13px;font-weight:600' }, mk ? 'your prediction was right' : (st.pred[c.k] ? 'your prediction was wrong' : 'no prediction')) : null;
          out.appendChild(h('div', null, verdict, predNote));
          var ex = explain(c.k, r);
          if (ex) out.appendChild(ex);
        }
        tr.appendChild(out);
        tb.appendChild(tr);
      });
      box.appendChild(tb);
      var msg = h('span', { class: 'tc-msg', 'aria-live': 'polite' });
      if (st.checked) {
        var right = 0, made = 0, decidable = 0;
        CRITERIA.forEach(function (c) {
          if (res[c.k].ok === null) return;
          decidable++;
          if (st.pred[c.k]) { made++; if (st.mark[c.k]) right++; }
        });
        var missing = decidable - made;
        msg.textContent = made ? right + ' of ' + made + ' prediction' + (made === 1 ? '' : 's') + ' right' + (missing ? '; ' + missing + ' not made yet.' : '.') : 'Make a prediction (Yes or No) for each criterion first.';
        msg.className = 'tc-msg ' + (made && right === made && !missing ? 'tc-good' : 'tc-badc');
      }
      box.appendChild(h('div', { class: 'tc-actions' },
        h('button', { type: 'button', class: 'tc-primary', onclick: function () {
          st.checked = true; st.mark = {};
          CRITERIA.forEach(function (c) {
            var r = res[c.k];
            if (r.ok === null) return;
            st.mark[c.k] = st.pred[c.k] ? (st.pred[c.k] === 'yes') === r.ok : false;
          });
          render();
        } }, 'Check my predictions'),
        h('button', { type: 'button', onclick: function () { st.shown = !st.shown; render(); } }, st.shown ? 'Hide answers' : 'Show answers'),
        msg));
      if (st.checked || st.shown) {
        var same = res.same.map(function (c) {
          if (c.k === 'dictator') return 'a dictatorship with ' + voterName(c.o.dictator) + ' as dictator';
          if (c.k === 'imposed') return 'imposed rule (' + cands[c.o.imposed].name + ' always wins)';
          return SYSTEMS[c.k].label.toLowerCase();
        }).filter(function (t) { return t.toLowerCase() !== SYSTEMS[st.sys].label.toLowerCase(); });
        var known = Object.keys(st.table).length === (1 << st.N) || st.sys !== 'custom';
        if (known) box.appendChild(h('p', { class: 'tc-same' }, same.length ? 'This system gives exactly the same results as ' + same.join(' and also ') + '.' : 'This system is not the same as majority rule, minority rule, a dictatorship, or imposed rule.'));
      }
      return box;
    }

    function cexLine(text, loads) {
      var line = h('div', { class: 'tc-cex' }, text);
      loads.forEach(function (l) {
        line.appendChild(h('button', { type: 'button', title: 'Load this profile above', onclick: function () { st.p = l[1]; render(); } }, l[0]));
      });
      return line;
    }
    function P(p) { return h('span', { class: 'tc-prof' }, profText(p)); }
    function explain(k, r) {
      var f = function (p) { return SYSTEMS[st.sys].f(p, st.N, opts()); };
      if (r.ok === null) return h('div', { class: 'tc-cex tc-unk' }, 'No counterexample among the rows filled in so far. Fill in more rows to decide.');
      if (r.ok === true) {
        var why = { anonymous: 'Swapping any two voters\u2019 ballots never changes the result.', neutral: 'Whenever every voter switches, the result switches too.', monotone: 'No candidate ever goes from winning to losing by gaining votes.', decisive: 'Every one of the ' + (1 << st.N) + ' profiles has a winner.' };
        return h('div', { class: 'tc-cex' }, why[k]);
      }
      var c = r.cex;
      var say = function (x) { return x === TIE ? 'the result is a tie' : cands[x].name + ' wins'; };
      if (k === 'anonymous') return cexLine(['With ', P(c.p), ', ' + say(f(c.p)) + '. Swap the ballots of ' + voterName(c.i) + ' and ' + voterName(c.j) + ' (', P(c.q), ') and ' + say(f(c.q)) + '.'], [['Before', c.p], ['After', c.q]]);
      if (k === 'neutral') {
        var fp = f(c.p), fq = f(c.q);
        return cexLine(['With ', P(c.p), ', ' + say(fp) + '. If every voter switches (', P(c.q), '), ' + (fp === TIE ? 'it should still be a tie' : 'the winner should switch too') + ', but ' + say(fq) + '.'], [['Before', c.p], ['After', c.q]]);
      }
      if (k === 'monotone') return cexLine(['With ', P(c.p), ', ' + cands[c.X].name + ' wins. If ' + names(c.T) + ' switch' + (c.n === 1 ? 'es' : '') + ' to ' + cands[c.X].name + ' (', P(c.q), '), ' + cands[1 - c.X].name + ' wins instead.'], [['Before', c.p], ['After', c.q]]);
      if (k === 'decisive') return cexLine(['With ', P(c.p), ', the result is a tie.'], [['Show', c.p]]);
      return null;
    }

    /* sizing & theme */
    var queued = false;
    function autosize() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(function () { queued = false; fit(); }); }
    function fit() {
      var fe = null;
      try { fe = window.frameElement; } catch (e) { fe = null; }
      if (!fe) return;
      var need = Math.ceil(rootEl.getBoundingClientRect().bottom + (window.scrollY || 0) + 12);
      if (Math.abs((parseFloat(fe.style.height) || fe.clientHeight) - need) > 2) fe.style.height = need + 'px';
    }
    if (window.ResizeObserver) new ResizeObserver(function () { autosize(); }).observe(rootEl);
    function themeSync() {
      var dark = false;
      try { dark = document.documentElement.classList.contains('dark-mode') || (window.parent !== window && window.parent.document.documentElement.classList.contains('dark-mode')); } catch (e) { /* ignore */ }
      if (cfg.theme === 'dark') dark = true;
      if (cfg.theme === 'light') dark = false;
      rootEl.classList.toggle('tc-dark', dark);
    }
    themeSync();
    try {
      var mo = new MutationObserver(themeSync);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      if (window.parent !== window) mo.observe(window.parent.document.documentElement, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* ignore */ }

    setN(st.N);
    render();
    rootEl.__tcState = st;
    return rootEl;
  }

  function configFor(name) { return CONFIGS[name] ? Object.assign({}, CONFIGS[name]) : {}; }
  var queue = root.TWO_CAND_QUEUE = root.TWO_CAND_QUEUE || [];
  var waiting = [];
  function boot() {
    var nodes = document.querySelectorAll('[data-two-cand]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.__tc) continue;
      var v = (el.getAttribute('data-two-cand') || '').trim(), cfg = {};
      if (v.charAt(0) === '{') { try { cfg = JSON.parse(v); } catch (e) { cfg = {}; } } else if (v) cfg = configFor(v);
      mount(el, cfg);
    }
    var byId = document.querySelectorAll('[id^="twocand-"]');
    for (var k = 0; k < byId.length; k++) {
      if (byId[k].__tc || byId[k].closest('.tc')) continue;
      mount(byId[k], configFor(byId[k].id.slice(8).split(/--|_/)[0]));
    }
    var pending = waiting.splice(0).concat(Array.prototype.splice.call(queue, 0));
    pending.forEach(function (c) {
      var t = typeof c.target === 'string' ? document.getElementById(c.target.replace(/^#/, '')) : c.target;
      if (t) mount(t, Object.assign(c.config ? configFor(c.config) : {}, c)); else waiting.push(c);
    });
  }
  queue.push = function (c) { Array.prototype.push.call(queue, c); if (document.readyState !== 'loading') boot(); return queue.length; };

  api.mount = mount;
  api.boot = boot;
  root.EMMTwoCand = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
