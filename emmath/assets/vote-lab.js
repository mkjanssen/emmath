/*!
 * EMM Voting Lab v1.0
 * Preference-schedule calculator and check-your-work widget for Chapter 7 (Voting)
 * of Explorations in Modern Mathematics (emmath.org).
 *
 * Methods: majority rule, plurality, Borda count, pairwise comparisons (PWC),
 * instant runoff voting (IRV), plus Condorcet winner/loser and a summary.
 * Tools: edit the schedule, withdraw candidates (IIA), raise a candidate on some
 * ballots (monotonicity), random practice elections.
 *
 * No dependencies. Safe to load more than once on a page (IIFE + guard).
 * All CSS is scoped under .vl, so it never restyles the surrounding page.
 *
 * Ways to place an instance (any of these):
 *   1. PreTeXt slate:  <slate xml:id="votelab-dunder-mifflin" surface="div"/>
 *      The text after "votelab-" names a built-in configuration (see CONFIGS) or a
 *      preset (see PRESETS). Add "_anything" to make ids unique: votelab-irv_2
 *   2. HTML: <div data-vote-lab="irv"></div>  or  data-vote-lab='{"preset":"irv"}'
 *   3. JS:   (window.VOTE_LAB_QUEUE = window.VOTE_LAB_QUEUE || []).push({target:'myDiv', preset:'irv'})
 *
 * Partial ballots (real elections) follow these conventions:
 *   - head to head, a ranked candidate beats an unranked one; two unranked = no preference
 *   - IRV: a ballot with no remaining choices is exhausted; a majority is of active ballots
 *   - Borda: unranked candidates split the leftover points equally (option: borda:"zero")
 */
(function (root) {
  'use strict';
  if (root && root.EMMVoteLab && root.EMMVoteLab.boot) { if (typeof document !== 'undefined') root.EMMVoteLab.boot(); return; }

  var METHODS = ['majority', 'plurality', 'borda', 'pairwise', 'irv', 'summary'];
  var METHOD_LABEL = { majority: 'Majority', plurality: 'Plurality', borda: 'Borda count', pairwise: 'Pairwise', irv: 'Instant runoff', summary: 'Summary' };
  var EPS = 1e-9;

  /* =====================================================================
   * ENGINE  (pure functions; a schedule is {cands:[{short,name}], cols:[{n, r:[candidate indices]}]})
   * ===================================================================== */
  function total(s) { var t = 0; for (var i = 0; i < s.cols.length; i++) t += s.cols[i].n; return t; }

  function rangeArr(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function fill(n, v) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; }

  // Sort candidate indices by value (descending) and group exact ties.
  function groups(vals, idxs) {
    var arr = (idxs || rangeArr(vals.length)).slice().sort(function (a, b) { return (vals[b] - vals[a]) || (a - b); });
    var out = [];
    arr.forEach(function (i) {
      var g = out[out.length - 1];
      if (g && Math.abs(vals[g[0]] - vals[i]) < EPS) g.push(i); else out.push([i]);
    });
    return out;
  }

  function firstChoices(s) {
    var C = s.cands.length, counts = fill(C, 0), ex = 0;
    s.cols.forEach(function (c) { if (!c.n) return; if (c.r.length) counts[c.r[0]] += c.n; else ex += c.n; });
    var t = total(s);
    return { counts: counts, exhausted: ex, active: t - ex, total: t };
  }

  function majority(s) {
    var f = firstChoices(s), w = null;
    f.counts.forEach(function (v, i) { if (v > f.active / 2) w = i; });
    f.needed = Math.floor(f.active / 2) + 1;
    f.winner = w; f.winners = w === null ? [] : [w];
    return f;
  }

  function plurality(s) {
    var f = firstChoices(s);
    f.order = groups(f.counts);
    f.winners = f.order[0] || [];
    return f;
  }

  function bordaBallot(r, C, mode) {
    var p = fill(C, 0);
    r.forEach(function (c, i) { p[c] = C - i; });
    var m = C - r.length;
    if (m > 0) {
      var share = mode === 'zero' ? 0 : (m + 1) / 2;
      for (var c = 0; c < C; c++) if (r.indexOf(c) < 0) p[c] = share;
    }
    return p;
  }

  function borda(s, mode) {
    var C = s.cands.length, pts = fill(C, 0);
    var perCol = s.cols.map(function (col) {
      var p = bordaBallot(col.r, C, mode);
      for (var c = 0; c < C; c++) pts[c] += p[c] * col.n;
      return p;
    });
    var order = groups(pts);
    return {
      points: pts, perCol: perCol, order: order, winners: order[0] || [], mode: mode || 'split',
      partial: s.cols.some(function (c) { return c.n > 0 && c.r.length < C; })
    };
  }

  // M[x][y] = number of voters who prefer x to y
  function prefMatrix(s) {
    var C = s.cands.length, M = rangeArr(C).map(function () { return fill(C, 0); });
    s.cols.forEach(function (col) {
      if (!col.n) return;
      var pos = fill(C, -1);
      col.r.forEach(function (c, i) { pos[c] = i; });
      for (var x = 0; x < C; x++) for (var y = 0; y < C; y++) {
        if (x === y) continue;
        if (pos[x] >= 0 && (pos[y] < 0 || pos[x] < pos[y])) M[x][y] += col.n;
      }
    });
    return M;
  }

  function pairwise(s) {
    var C = s.cands.length, M = prefMatrix(s), pts = fill(C, 0), wins = fill(C, 0), pairs = [];
    for (var x = 0; x < C; x++) for (var y = x + 1; y < C; y++) {
      var a = M[x][y], b = M[y][x], w = a > b ? x : (b > a ? y : null);
      if (w === null) { pts[x] += 0.5; pts[y] += 0.5; } else { pts[w] += 1; wins[w] += 1; }
      pairs.push({ x: x, y: y, a: a, b: b, winner: w });
    }
    var cw = null, cl = null;
    if (C >= 2) for (var i = 0; i < C; i++) {
      var allW = true, allL = true;
      for (var j = 0; j < C; j++) { if (i === j) continue; if (!(M[i][j] > M[j][i])) allW = false; if (!(M[i][j] < M[j][i])) allL = false; }
      if (allW) cw = i; if (allL) cl = i;
    }
    var order = groups(pts);
    return { M: M, pairs: pairs, points: pts, wins: wins, order: order, winners: order[0] || [], condorcetWinner: cw, condorcetLoser: cl };
  }

  // Instant runoff (Definition 7.3.16): eliminate everyone tied for fewest first-place votes.
  // Elimination continues after a winner is declared only to complete the societal order.
  function irv(s) {
    var C = s.cands.length, t = total(s), rem = rangeArr(C), rounds = [], winners = null, declared = -1, elim = [];
    for (var guard = 0; guard <= C + 1; guard++) {
      var counts = fill(C, null), ex = 0;
      rem.forEach(function (c) { counts[c] = 0; });
      s.cols.forEach(function (col) {
        if (!col.n) return;
        var f = -1;
        for (var k = 0; k < col.r.length; k++) if (rem.indexOf(col.r[k]) >= 0) { f = col.r[k]; break; }
        if (f < 0) ex += col.n; else counts[f] += col.n;
      });
      var active = t - ex;
      var rd = { counts: counts, active: active, exhausted: ex, remaining: rem.slice(), eliminated: [], majority: null, after: winners !== null, tie: false };
      rounds.push(rd);
      if (winners === null) {
        var m = null;
        rem.forEach(function (c) { if (counts[c] > active / 2) m = c; });
        if (m !== null) { winners = [m]; declared = rounds.length - 1; rd.majority = m; }
        else if (rem.length === 1) { winners = rem.slice(); declared = rounds.length - 1; }
      }
      if (rem.length <= 1) break;
      var min = Math.min.apply(null, rem.map(function (c) { return counts[c]; }));
      var g = rem.filter(function (c) { return counts[c] === min; });
      if (g.length === rem.length) {
        if (winners === null) { winners = g.slice(); declared = rounds.length - 1; rd.tie = true; }
        elim.push(g); rem = []; break;
      }
      rd.eliminated = g; elim.push(g);
      rem = rem.filter(function (c) { return g.indexOf(c) < 0; });
      if (winners !== null && rem.length === 1) break;   // order is complete; no need for a one-candidate round
    }
    var order = (rem.length ? [rem.slice()] : []).concat(elim.slice().reverse());
    return { rounds: rounds, winners: winners || [], declared: declared, order: order };
  }

  function analyze(s, opts) {
    opts = opts || {};
    return {
      total: total(s), majority: majority(s), plurality: plurality(s),
      borda: borda(s, opts.borda), pairwise: pairwise(s), irv: irv(s)
    };
  }

  function winnersAll(a) {
    return { majority: a.majority.winners, plurality: a.plurality.winners, borda: a.borda.winners, pairwise: a.pairwise.winners, irv: a.irv.winners };
  }

  // Remove some candidates from every ballot. Returns a new schedule plus orig[] (new index -> old index).
  function restrict(s, out) {
    var keep = [];
    s.cands.forEach(function (c, i) { if (!out || !out.has(i)) keep.push(i); });
    var map = {};
    keep.forEach(function (o, i) { map[o] = i; });
    return {
      cands: keep.map(function (i) { return s.cands[i]; }),
      cols: s.cols.map(function (col) { return { n: col.n, r: col.r.filter(function (c) { return c in map; }).map(function (c) { return map[c]; }) }; }),
      orig: keep
    };
  }

  // Move candidate `cand` up one place (or to the top) on k ballots of column j. Splits the column if k < n.
  function raise(s, j, k, cand, top) {
    var col = s.cols[j];
    if (!col) return null;
    k = Math.max(0, Math.min(Math.floor(k), col.n));
    if (!k) return null;
    var r = col.r.slice(), pos = r.indexOf(cand);
    if (pos === 0) return null;
    if (pos < 0) { if (top) r.unshift(cand); else r.push(cand); }
    else { r.splice(pos, 1); r.splice(top ? 0 : pos - 1, 0, cand); }
    var cols = s.cols.map(function (c) { return { n: c.n, r: c.r.slice() }; });
    if (k === col.n) cols[j].r = r;
    else { cols[j].n -= k; cols.splice(j + 1, 0, { n: k, r: r }); }
    return { cands: s.cands.map(function (c) { return { short: c.short, name: c.name }; }), cols: cols };
  }

  function clone(s) {
    return { cands: s.cands.map(function (c) { return { short: c.short, name: c.name }; }), cols: s.cols.map(function (c) { return { n: c.n, r: c.r.slice() }; }) };
  }

  function rng32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function randomSchedule(rnd, o) {
    o = o || {};
    var C = o.cands || (rnd() < 0.5 ? 3 : 4);
    var K = o.cols || (3 + Math.floor(rnd() * 3));
    var maxN = o.maxN || 12, L = 'ABCDEF', cands = [], seen = {}, cols = [];
    for (var i = 0; i < C; i++) cands.push({ short: L[i], name: L[i] });
    var tries = 0;
    while (cols.length < K && tries++ < 500) {
      var r = shuffle(rangeArr(C), rnd), key = r.join('');
      if (seen[key]) continue;
      seen[key] = 1;
      cols.push({ n: 1 + Math.floor(rnd() * maxN), r: r });
    }
    return { cands: cands, cols: cols };
  }

  // A random election where plurality, Borda, PWC and IRV do not all agree, none of them ties,
  // and IRV never has to eliminate two tied candidates at once (keeps practice problems clean).
  function practiceSchedule(rnd, o) {
    for (var i = 0; i < 600; i++) {
      var s = randomSchedule(rnd, o), a = analyze(s);
      var W = [a.plurality.winners, a.borda.winners, a.pairwise.winners, a.irv.winners];
      if (W.some(function (w) { return w.length !== 1; })) continue;
      if (a.irv.rounds.some(function (rd) { return rd.eliminated.length > 1; })) continue;
      var distinct = {};
      W.forEach(function (w) { distinct[w[0]] = 1; });
      if (Object.keys(distinct).length >= 2) return s;
    }
    return randomSchedule(rnd, o);
  }

  var Engine = {
    total: total, groups: groups, firstChoices: firstChoices, majority: majority, plurality: plurality,
    borda: borda, bordaBallot: bordaBallot, prefMatrix: prefMatrix, pairwise: pairwise, irv: irv,
    analyze: analyze, winnersAll: winnersAll, restrict: restrict, raise: raise, clone: clone,
    rng: rng32, randomSchedule: randomSchedule, practiceSchedule: practiceSchedule
  };

  /* =====================================================================
   * PRESETS  (book tables + real elections)
   * ===================================================================== */
  // cols: [count, 'SATM'] uses single-letter shorts; [count, ['Begich','Palin']] uses names.
  function P(o) {
    var cands = o.cands.map(function (c) { return { short: c[0], name: c[1] || c[0] }; });
    var idx = {};
    cands.forEach(function (c, i) { idx[c.short] = i; });
    o.cands = cands;
    o.cols = o.cols.map(function (c) {
      var list = typeof c[1] === 'string' ? c[1].split('') : c[1];
      return { n: c[0], r: list.map(function (x) { if (!(x in idx)) throw new Error('Unknown candidate ' + x + ' in ' + o.title); return idx[x]; }) };
    });
    return o;
  }

  var PRESETS = {
    'dunder-mifflin': P({ group: 'book', title: 'Dunder Mifflin presidency (Table 7.2.10)',
      cands: [['S', 'Stanley'], ['T', 'Toby'], ['A', 'Angela'], ['M', 'Michael']],
      cols: [[6, 'SATM'], [3, 'TAMS'], [2, 'AMTS'], [1, 'MTAS'], [1, 'ATMS']] }),
    'dunder-mifflin-rerun': P({ group: 'book', title: 'Dunder Mifflin rerun (Table 7.2.14)',
      cands: [['S', 'Stanley'], ['T', 'Toby'], ['A', 'Angela'], ['M', 'Michael']],
      cols: [[6, 'SATM'], [3, 'TAMS'], [2, 'AMTS']] }),
    'paul-tom-sally-ann': P({ group: 'book', title: 'Paul, Tom, Sally, Ann (Exercise 7.2.1)',
      cands: [['P', 'Paul'], ['T', 'Tom'], ['S', 'Sally'], ['A', 'Ann']],
      cols: [[5, 'STPA'], [5, 'TASP'], [4, 'PSAT'], [2, 'PTSA'], [1, 'ATPS']] }),
    'ten-thousand-lakes': P({ group: 'book', title: '10,000 Lakes Club (Table 7.3.2)',
      cands: [['S', 'Skip'], ['N', 'Norm'], ['J', 'Jesse']],
      cols: [[35, 'NSJ'], [28, 'SNJ'], [20, 'JNS'], [17, 'JSN']],
      note: 'Modeled on the 1998 Minnesota governor\u2019s race (Skip Humphrey, Norm Coleman, Jesse Ventura). The first choices match the real result; the lower rankings are hypothetical.',
      link: 'https://en.wikipedia.org/wiki/1998_Minnesota_gubernatorial_election' }),
    'cycle': P({ group: 'book', title: 'A three-voter cycle (Table 7.3.5)',
      cands: [['A'], ['B'], ['C']], cols: [[1, 'ABC'], [1, 'BCA'], [1, 'CAB']] }),
    'iia': P({ group: 'book', title: 'Five candidates (Table 7.3.10)',
      cands: [['A'], ['B'], ['C'], ['D'], ['E']],
      cols: [[10, 'CEDAB'], [3, 'EADCB'], [7, 'DACBE'], [6, 'BACDE']] }),
    'irv': P({ group: 'book', title: 'Instant runoff (Table 7.3.18)',
      cands: [['A'], ['B'], ['C']], cols: [[6, 'ABC'], [7, 'BCA'], [9, 'CBA'], [3, 'ACB']] }),
    'irv-switch': P({ group: 'book', title: 'After three voters switch (Activity 7.3.21)',
      cands: [['A'], ['B'], ['C']], cols: [[6, 'ABC'], [7, 'BCA'], [9, 'CBA'], [3, 'CAB']] }),
    'irv-cwc': P({ group: 'book', title: 'IRV and the Condorcet winner (Table 7.3.24)',
      cands: [['A'], ['B'], ['C']], cols: [[1, 'ABC'], [2, 'BAC'], [2, 'CAB']] }),
    'exercise-7-3-1': P({ group: 'book', title: 'Four candidates (Exercise 7.3.1)',
      cands: [['A'], ['B'], ['C'], ['D']], cols: [[8, 'ABDC'], [6, 'CABD'], [4, 'DCBA'], [2, 'BCAD']] }),

    'alaska-2022-special': P({ group: 'real', title: 'Alaska, Aug. 2022 special election, US House',
      cands: [['Begich', 'Nick Begich'], ['Palin', 'Sarah Palin'], ['Peltola', 'Mary Peltola']],
      cols: [[11290, ['Begich']], [27053, ['Begich', 'Palin', 'Peltola']], [15467, ['Begich', 'Peltola', 'Palin']],
             [21272, ['Palin']], [34049, ['Palin', 'Begich', 'Peltola']], [3652, ['Palin', 'Peltola', 'Begich']],
             [23747, ['Peltola']], [47407, ['Peltola', 'Begich', 'Palin']], [4645, ['Peltola', 'Palin', 'Begich']]],
      note: '188,582 ballots from the cast vote record. A dash means the voter ranked only one candidate.',
      source: 'Clelland (2024), Table 4', link: 'https://arxiv.org/abs/2303.00108' }),
    'alaska-2022-general': P({ group: 'real', title: 'Alaska, Nov. 2022 general election, US House',
      cands: [['Begich', 'Nick Begich'], ['Palin', 'Sarah Palin'], ['Peltola', 'Mary Peltola']],
      cols: [[13950, ['Begich']], [43072, ['Begich', 'Palin', 'Peltola']], [7477, ['Begich', 'Peltola', 'Palin']],
             [22751, ['Palin']], [42941, ['Palin', 'Begich', 'Peltola']], [3707, ['Palin', 'Peltola', 'Begich']],
             [66349, ['Peltola']], [55013, ['Peltola', 'Begich', 'Palin']], [8424, ['Peltola', 'Palin', 'Begich']]],
      note: 'The same three candidates three months later (votes for a fourth candidate, Chris Bye, are set aside).',
      source: 'Clelland (2024), Table 8', link: 'https://arxiv.org/abs/2303.00108' }),
    'burlington-2009': P({ group: 'real', title: 'Burlington, VT, 2009 mayor',
      cands: [['Kiss', 'Bob Kiss'], ['Montroll', 'Andy Montroll'], ['Wright', 'Kurt Wright']],
      cols: [[2043, ['Kiss', 'Montroll', 'Wright']], [371, ['Kiss', 'Wright', 'Montroll']], [568, ['Kiss']],
             [1332, ['Montroll', 'Kiss', 'Wright']], [767, ['Montroll', 'Wright', 'Kiss']], [455, ['Montroll']],
             [495, ['Wright', 'Kiss', 'Montroll']], [1513, ['Wright', 'Montroll', 'Kiss']], [1289, ['Wright']]],
      note: 'The three leading candidates, after two minor candidates\u2019 ballots were transferred. A dash means no further choice.',
      source: 'McCune & McCune (2021), Table 1', link: 'https://arxiv.org/abs/2111.09846' }),
    'minneapolis-ward2-2021': P({ group: 'real', title: 'Minneapolis Ward 2, 2021 city council',
      cands: [['Gordon', 'Cam Gordon'], ['Arab', 'Yusra Arab'], ['Worlobah', 'Robin Wonsley Worlobah']],
      cols: [[801, ['Gordon', 'Arab', 'Worlobah']], [1177, ['Gordon', 'Worlobah', 'Arab']], [822, ['Gordon']],
             [908, ['Arab', 'Gordon', 'Worlobah']], [756, ['Arab', 'Worlobah', 'Gordon']], [1572, ['Arab']],
             [1299, ['Worlobah', 'Gordon', 'Arab']], [1088, ['Worlobah', 'Arab', 'Gordon']], [492, ['Worlobah']]],
      note: 'The three leading candidates, after two minor candidates\u2019 ballots were transferred. (In the full five-candidate count Worlobah, not Arab, had the most first-place votes.)',
      source: 'McCune & McCune (2021), Table 2', link: 'https://arxiv.org/abs/2111.09846' }),
    'florida-2000': P({ group: 'real', title: 'Florida, 2000 presidential vote (first choices only)',
      cands: [['Bush', 'George W. Bush'], ['Gore', 'Al Gore'], ['Nader', 'Ralph Nader'], ['Others', 'All others']],
      cols: [[2912790, ['Bush']], [2912253, ['Gore']], [97488, ['Nader']], [40579, ['Others']]],
      methods: ['majority', 'plurality'],
      note: 'Certified totals. Voters marked one candidate, so only majority rule and plurality apply.',
      source: 'Wikipedia', link: 'https://en.wikipedia.org/wiki/2000_United_States_presidential_election_in_Florida' }),
    'blank': P({ group: 'other', title: 'Start from scratch', cands: [['A'], ['B'], ['C']], cols: [[1, 'ABC'], [1, 'BCA']] })
  };

  // Built-in instance configurations, chosen by slate id "votelab-<name>".
  var BOOK = ['dunder-mifflin', 'dunder-mifflin-rerun', 'paul-tom-sally-ann', 'ten-thousand-lakes', 'cycle', 'iia', 'irv', 'irv-switch', 'irv-cwc', 'exercise-7-3-1'];
  var REAL = ['alaska-2022-special', 'alaska-2022-general', 'burlington-2009', 'minneapolis-ward2-2021', 'florida-2000'];
  var CONFIGS = {
    'plurality-borda': { title: 'Plurality and the Borda count', preset: 'dunder-mifflin', methods: ['majority', 'plurality', 'borda', 'summary'],
      presets: ['dunder-mifflin', 'dunder-mifflin-rerun', 'paul-tom-sally-ann', 'burlington-2009', 'florida-2000', 'blank'], tools: ['edit', 'random'] },
    'dunder-mifflin': { title: 'Dunder Mifflin presidency', preset: 'dunder-mifflin', methods: ['majority', 'plurality', 'borda', 'pairwise', 'irv', 'summary'],
      presets: ['dunder-mifflin', 'dunder-mifflin-rerun'], tools: [] },
    'lakes': { title: 'Head-to-head comparisons', preset: 'ten-thousand-lakes', methods: METHODS,
      presets: ['ten-thousand-lakes', 'cycle', 'burlington-2009', 'minneapolis-ward2-2021', 'alaska-2022-special', 'blank'], tools: ['edit'] },
    'pairwise': { title: 'Pairwise comparisons', preset: 'dunder-mifflin', methods: ['pairwise', 'summary'],
      presets: ['dunder-mifflin', 'ten-thousand-lakes', 'cycle', 'alaska-2022-special', 'minneapolis-ward2-2021'], tools: ['withdraw'] },
    'iia': { title: 'Independence of irrelevant alternatives', preset: 'iia', methods: ['pairwise', 'plurality', 'borda', 'irv', 'summary'],
      presets: ['iia', 'exercise-7-3-1', 'minneapolis-ward2-2021', 'alaska-2022-special', 'burlington-2009'], tools: ['withdraw'] },
    'irv': { title: 'Instant runoff voting', preset: 'irv', methods: ['irv', 'pairwise', 'summary'],
      presets: ['irv', 'irv-switch', 'irv-cwc', 'exercise-7-3-1', 'burlington-2009', 'alaska-2022-special', 'minneapolis-ward2-2021'], tools: ['raise'] },
    'alaska': { title: 'Alaska 2022: one electorate, five methods', preset: 'alaska-2022-special', methods: METHODS, mode: 'explore',
      presets: ['alaska-2022-special', 'alaska-2022-general', 'burlington-2009', 'minneapolis-ward2-2021'], tools: ['withdraw', 'raise'] },
    'practice': { title: 'Practice elections', random: true, methods: METHODS, presets: [], tools: ['random'] },
    'sandbox': { title: 'Voting Lab', preset: 'dunder-mifflin', methods: METHODS, presets: 'all', tools: ['edit', 'random', 'withdraw', 'raise'] }
  };

  var api = { Engine: Engine, PRESETS: PRESETS, CONFIGS: CONFIGS, METHODS: METHODS, version: '1.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') { if (root) root.EMMVoteLab = api; return; }

  /* =====================================================================
   * UI
   * ===================================================================== */
  var CSS = [
    '.vl{--vl-bg:#fff;--vl-fg:#1d2330;--vl-muted:#5b6475;--vl-line:#d6dbe4;--vl-soft:#f3f5f9;--vl-acc:#1f5fa8;--vl-acc-soft:#e6eef9;--vl-hi:#e07b00;--vl-hi-soft:#fff1dc;',
    '--vl-ok:#1b7a3a;--vl-ok-soft:#e5f4ea;--vl-bad:#b3261e;--vl-bad-soft:#fdecea;',
    'font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:15px;line-height:1.45;color:var(--vl-fg);background:var(--vl-bg);',
    'border:1px solid var(--vl-line);border-radius:12px;padding:14px;max-width:860px;margin:0 auto;box-sizing:border-box;text-align:left}',
    '.vl.vl-dark{--vl-bg:#1b1e25;--vl-fg:#e7eaf0;--vl-muted:#a3abba;--vl-line:#3a404c;--vl-soft:#252a33;--vl-acc:#7fb0f0;--vl-acc-soft:#22344d;--vl-hi:#ffb45c;--vl-hi-soft:#3d2f1c;--vl-ok:#6fd08f;--vl-ok-soft:#1c3324;--vl-bad:#ff8a80;--vl-bad-soft:#3d2120}',
    '.vl *,.vl *:before,.vl *:after{box-sizing:border-box}',
    '.vl h3.vl-title{font-size:1.1em;margin:0 0 8px;font-weight:650;letter-spacing:.01em;line-height:1.3}',
    '.vl .vl-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}',
    '.vl .vl-head:empty{display:none}',
    '.vl .vl-head .vl-preset{flex:1 1 240px;min-width:0}',
    '.vl select,.vl input{font:inherit;font-size:16px;color:var(--vl-fg);background:var(--vl-bg);border:1px solid var(--vl-line);border-radius:7px;padding:5px 8px;max-width:100%}',
    '.vl select{padding-right:6px}',
    '.vl button{font:inherit;font-size:14px;color:var(--vl-fg);background:var(--vl-soft);border:1px solid var(--vl-line);border-radius:7px;padding:6px 11px;cursor:pointer;min-height:34px;line-height:1.2}',
    '.vl button:hover{border-color:var(--vl-acc)}',
    '.vl button:focus-visible,.vl select:focus-visible,.vl input:focus-visible,.vl td.vl-cell:focus-visible{outline:2px solid var(--vl-acc);outline-offset:1px}',
    '.vl button.vl-primary{background:var(--vl-acc);border-color:var(--vl-acc);color:#fff}',
    '.vl.vl-dark button.vl-primary{color:#10151d}',
    '.vl button[disabled]{opacity:.45;cursor:default}',
    '.vl .vl-note{font-size:13px;color:var(--vl-muted);margin:0 0 8px}',
    '.vl .vl-note a{color:var(--vl-acc)}',
    '.vl .vl-legend{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}',
    '.vl .vl-chip{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;padding:3px 10px;min-height:30px;border-radius:999px;background:var(--vl-soft);border:1px solid var(--vl-line)}',
    '.vl .vl-chip b{font-weight:650}',
    '.vl .vl-chip.vl-out{text-decoration:line-through;opacity:.6}',
    '.vl .vl-chip .vl-tag{font-size:11px;text-decoration:none;color:var(--vl-bad);font-weight:600}',
    '.vl .vl-hint{font-size:12.5px;color:var(--vl-muted)}',
    '.vl .vl-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 0 6px;max-width:100%}',
    '.vl table{border-collapse:collapse;font-variant-numeric:tabular-nums}',
    '.vl table.vl-sched th,.vl table.vl-sched td{border:1px solid var(--vl-line);padding:5px 8px;text-align:center;white-space:nowrap}',
    '.vl table.vl-sched thead th{background:var(--vl-acc-soft);font-weight:650}',
    '.vl table.vl-sched tbody th{background:var(--vl-soft);font-weight:500;color:var(--vl-muted);font-size:13px}',
    '.vl table.vl-sched input.vl-count{text-align:center;padding:3px 2px;min-width:3.5ch}',
    '.vl td.vl-cell{min-width:2.6em;font-weight:600}',
    '.vl td.vl-cell.vl-edit{cursor:pointer;touch-action:manipulation}',
    '.vl td.vl-cell.vl-edit:hover{background:var(--vl-acc-soft)}',
    '.vl td.vl-cell.vl-sel{background:var(--vl-hi-soft);box-shadow:inset 0 0 0 2px var(--vl-hi)}',
    '.vl td.vl-cell.vl-empty{color:var(--vl-muted);font-weight:400}',
    '.vl td.vl-cell.vl-wd{color:var(--vl-muted);text-decoration:line-through;font-weight:400}',
    '.vl table.vl-sched tfoot td{border:none;padding:3px 2px}',
    '.vl table.vl-sched tfoot button{min-height:28px;padding:2px 8px;font-size:13px}',
    '.vl .vl-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:4px 0 10px}',
    '.vl .vl-bar .vl-total{margin-left:auto;font-size:13.5px;color:var(--vl-muted)}',
    '.vl .vl-box{border:1px solid var(--vl-line);border-radius:10px;padding:10px 12px;margin:0 0 10px;background:var(--vl-soft)}',
    '.vl .vl-box h4{margin:0 0 6px;font-size:14px;font-weight:650}',
    '.vl .vl-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px}',
    '.vl .vl-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;padding:0 0 10px;border-bottom:1px solid var(--vl-line)}',
    '.vl .vl-tabs button{border-radius:999px;background:transparent;padding:6px 13px;white-space:nowrap;color:var(--vl-muted);font-weight:600}',
    '.vl .vl-tabs button[aria-selected="true"]{color:#fff;background:var(--vl-acc);border-color:var(--vl-acc)}',
    '.vl.vl-dark .vl-tabs button[aria-selected="true"]{color:#10151d}',
    '.vl .vl-panel{padding:12px 2px 2px}',
    '.vl .vl-q{margin:0 0 10px}',
    '.vl .vl-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px 14px;margin:0 0 10px}',
    '.vl .vl-form label{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--vl-muted)}',
    '.vl .vl-form label span{color:var(--vl-fg);font-weight:550}',
    '.vl .vl-form input,.vl .vl-form select{width:100%}',
    '.vl .vl-form .vl-wide{grid-column:1/-1}',
    '.vl .vl-form .vl-fh{font-size:12.5px;font-weight:650;text-transform:uppercase;letter-spacing:.04em;color:var(--vl-muted);margin:4px 0 -4px}',
    '.vl .vl-ok{border-color:var(--vl-ok)!important;background:var(--vl-ok-soft)!important}',
    '.vl .vl-bad{border-color:var(--vl-bad)!important;background:var(--vl-bad-soft)!important}',
    '.vl .vl-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0 8px}',
    '.vl .vl-msg{font-size:14px;font-weight:600}',
    '.vl .vl-msg.vl-good{color:var(--vl-ok)}',
    '.vl .vl-msg.vl-warn{color:var(--vl-bad)}',
    '.vl .vl-sol{border-top:1px dashed var(--vl-line);margin-top:6px;padding-top:10px}',
    '.vl .vl-sol p{margin:6px 0}',
    '.vl table.vl-t{margin:6px 0 8px}',
    '.vl table.vl-t th,.vl table.vl-t td{border:1px solid var(--vl-line);padding:4px 9px;text-align:right;white-space:nowrap}',
    '.vl table.vl-t th{background:var(--vl-soft);font-weight:600;text-align:center}',
    '.vl table.vl-t td.vl-l,.vl table.vl-t th.vl-l{text-align:left}',
    '.vl table.vl-t tr.vl-win td{background:var(--vl-ok-soft);font-weight:650}',
    '.vl table.vl-t td.vl-winc{background:var(--vl-ok-soft);font-weight:650}',
    '.vl table.vl-t td.vl-elim{color:var(--vl-bad);text-decoration:line-through}',
    '.vl table.vl-t td.vl-gone{color:var(--vl-muted)}',
    '.vl table.vl-t td.vl-dim,.vl table.vl-t th.vl-dim{opacity:.55}',
    '.vl .vl-result{font-weight:650;margin:8px 0 4px}',
    '.vl .vl-order{font-size:14px}',
    '.vl ol.vl-steps{margin:6px 0;padding-left:1.4em}',
    '.vl ol.vl-steps li{margin:3px 0}',
    '.vl .vl-flag{color:var(--vl-bad);font-weight:600}',
    '.vl .vl-good-t{color:var(--vl-ok);font-weight:600}',
    '.vl .vl-small{font-size:12.5px;color:var(--vl-muted)}',
    '@media (max-width:520px){.vl{padding:10px;border-radius:10px}.vl .vl-form{grid-template-columns:1fr 1fr}.vl .vl-tabs button{padding:6px 10px}.vl .vl-bar .vl-total{margin-left:0;width:100%}',
    '.vl table.vl-sched th,.vl table.vl-sched td{padding:5px 5px}.vl table.vl-t th,.vl table.vl-t td{padding:4px 6px}}',
    '@media (max-width:360px){.vl .vl-form{grid-template-columns:1fr}}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('emm-vote-lab-css')) return;
    var st = document.createElement('style');
    st.id = 'emm-vote-lab-css';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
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
  function fmt(x) {
    if (x === null || x === undefined) return '\u2014';
    if (Math.abs(x - Math.round(x)) < EPS) return Math.round(x).toLocaleString('en-US');
    return x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function pct(v, t) { return t ? (100 * v / t).toFixed(1) + '%' : '\u2014'; }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function parseNum(v) {
    if (v === undefined || v === null) return NaN;
    v = String(v).replace(/[,\s]/g, '').replace('\u00bd', '.5');
    if (v === '') return NaN;
    var m = v.match(/^(-?\d+)\/(\d+)$/);
    if (m) return +m[1] / +m[2];
    return Number(v);
  }

  var uid = 0;

  function mount(el, cfg) {
    if (!el || el.__vl) return;
    injectCSS();
    var explicitPreset = cfg && cfg.preset;
    cfg = Object.assign({ preset: 'dunder-mifflin', methods: METHODS, presets: 'all', mode: 'check', tools: ['edit', 'random', 'withdraw', 'raise'], title: 'Voting Lab', borda: 'split' }, cfg || {});
    if (cfg.random && !explicitPreset) cfg.preset = 'random';
    var id = 'vl' + (++uid);
    var tools = {};
    (cfg.tools || []).forEach(function (t) { tools[t] = true; });
    var presetKeys = cfg.presets === 'all' ? Object.keys(PRESETS) : cfg.presets === 'book' ? BOOK.concat(['blank']) : cfg.presets === 'real' ? REAL.slice() : (cfg.presets || []).slice();
    if (cfg.preset && presetKeys.indexOf(cfg.preset) < 0 && PRESETS[cfg.preset]) presetKeys.unshift(cfg.preset);
    var seed = (cfg.seed >>> 0) || ((Date.now() ^ (Math.random() * 4294967296)) >>> 0);
    var rnd = Engine.rng(seed);

    var st = {
      key: null, base: null, s: null, out: new Set(), tab: null, sel: null,
      ans: {}, marks: {}, msg: null, revealed: {}, mono: null, randomCount: 0
    };

    var rootEl = h('div', { class: 'vl', id: id, role: 'region', 'aria-label': cfg.title || 'Voting Lab' });
    el.innerHTML = '';
    el.appendChild(rootEl);
    el.__vl = true;

    function loadPreset(key) {
      var p = PRESETS[key];
      if (!p) return;
      st.key = key; st.base = Engine.clone(p); st.s = Engine.clone(p);
      resetDerived();
    }
    function loadRandom() {
      st.randomCount++;
      var s = Engine.practiceSchedule(rnd, cfg.randomOptions || {});
      st.key = 'random'; st.base = Engine.clone(s); st.s = Engine.clone(s);
      resetDerived();
    }
    function resetDerived() {
      st.out = new Set(); st.sel = null; st.mono = null;
      st.revealed = {};
      clearAnswers();
      var allowed = methodsFor();
      if (!st.tab || allowed.indexOf(st.tab) < 0) st.tab = (cfg.tab && allowed.indexOf(cfg.tab) >= 0) ? cfg.tab : allowed[0];
    }
    function clearAnswers() { st.ans = {}; st.marks = {}; st.msg = null; }
    function changed(keepMono) { st.sel = null; if (!keepMono) st.mono = null; clearAnswers(); render(); }

    function methodsFor() {
      var list = (cfg.methods || METHODS).filter(function (m) { return METHODS.indexOf(m) >= 0; });
      var p = st.key && PRESETS[st.key];
      if (p && p.methods) {
        var f = list.filter(function (m) { return p.methods.indexOf(m) >= 0 || m === 'summary'; });
        if (f.length) list = f;
      }
      return list.length ? list : ['plurality'];
    }

    function R() { return Engine.restrict(st.s, st.out); }
    function nameOf(s, i) { return s.cands[i].name; }
    function shortOf(s, i) { return s.cands[i].short; }
    function namesList(s, arr) {
      if (!arr || !arr.length) return 'none';
      return arr.map(function (i) { return nameOf(s, i); }).join(' & ');
    }
    function winText(s, arr, noneText) {
      if (!arr.length) return noneText || 'No winner';
      if (arr.length === 1) return nameOf(s, arr[0]);
      return 'Tie: ' + namesList(s, arr);
    }
    function orderText(s, order) {
      return order.map(function (g) { return g.map(function (i) { return nameOf(s, i); }).join(' = '); }).join(' \u227b ');
    }

    /* ---------- render ---------- */
    function render() {
      rootEl.innerHTML = '';
      rootEl.appendChild(renderHead());
      var p = PRESETS[st.key];
      var noteBits = [];
      if (st.key === 'random') noteBits.push('A random election. Work out each method by hand, then check.');
      else if (p) {
        if (p.note) noteBits.push(p.note + ' ');
        if (p.link) noteBits.push(h('a', { href: p.link, target: '_blank', rel: 'noopener' }, 'Source' + (p.source ? ': ' + p.source : '')));
      }
      if (noteBits.length) rootEl.appendChild(h('p', { class: 'vl-note' }, noteBits));
      rootEl.appendChild(renderLegend());
      rootEl.appendChild(renderSchedule());
      rootEl.appendChild(renderBar());
      if (tools.raise) rootEl.appendChild(renderRaise());
      if (st.mono) rootEl.appendChild(renderMono());
      rootEl.appendChild(renderTabs());
      var panel = h('div', { class: 'vl-panel', role: 'tabpanel', id: id + '-panel' });
      rootEl.appendChild(panel);
      renderPanel(panel);
      autosize();
    }

    function renderHead() {
      var wrap = h('div', null, h('h3', { class: 'vl-title' }, cfg.title || 'Voting Lab'));
      var head = h('div', { class: 'vl-head' });
      wrap.appendChild(head);
      if (presetKeys.length > 1 || (presetKeys.length && st.key === 'random')) {
        var sel = h('select', { class: 'vl-preset', 'aria-label': 'Choose an election', onchange: function (e) { loadPreset(e.target.value); render(); } });
        var groupsDef = [['book', 'From the text'], ['real', 'Real elections'], ['other', 'Other']];
        if (st.key === 'random') sel.appendChild(h('option', { value: 'random', selected: true }, 'Random practice election'));
        groupsDef.forEach(function (gd) {
          var ks = presetKeys.filter(function (k) { return PRESETS[k] && PRESETS[k].group === gd[0]; });
          if (!ks.length) return;
          var og = h('optgroup', { label: gd[1] });
          ks.forEach(function (k) { og.appendChild(h('option', { value: k, selected: k === st.key }, PRESETS[k].title)); });
          sel.appendChild(og);
        });
        head.appendChild(sel);
      }
      if (tools.random) head.appendChild(h('button', { type: 'button', onclick: function () { loadRandom(); render(); }, title: 'Make a new random election' }, st.key === 'random' ? 'New random election' : 'Random election'));
      head.appendChild(h('button', { type: 'button', onclick: function () { st.s = Engine.clone(st.base); resetDerived(); render(); }, title: 'Undo all changes' }, 'Reset'));
      return wrap;
    }

    function chipLabel(c) {
      if (c.short === c.name) return [h('b', null, c.short)];
      var n = c.name, s = c.short;
      if (n.length > s.length && n.slice(-s.length) === s) return [n.slice(0, -s.length), h('b', null, s)];
      return [h('b', null, s), ' ', n];
    }

    function renderLegend() {
      var s = st.s, wrap = h('div', { class: 'vl-legend' });
      s.cands.forEach(function (c, i) {
        var out = st.out.has(i);
        var label = chipLabel(c);
        if (tools.withdraw) {
          wrap.appendChild(h('button', {
            type: 'button', class: 'vl-chip' + (out ? ' vl-out' : ''), 'aria-pressed': out ? 'true' : 'false',
            title: out ? 'Restore ' + c.name : 'Withdraw ' + c.name + ' and recount',
            onclick: function () {
              if (out) st.out.delete(i);
              else { if (s.cands.length - st.out.size <= 2) return; st.out.add(i); }
              changed();
            }
          }, label, out ? h('span', { class: 'vl-tag' }, 'withdrawn') : null));
        } else wrap.appendChild(h('span', { class: 'vl-chip' }, label));
      });
      if (tools.withdraw) wrap.appendChild(h('span', { class: 'vl-hint', style: 'align-self:center' }, 'Tap a candidate to withdraw them and recount.'));
      return wrap;
    }

    function renderSchedule() {
      var s = st.s, C = s.cands.length, edit = !!tools.edit;
      var thead = h('tr', null, h('th', { scope: 'row' }, 'Voters'));
      s.cols.forEach(function (col, j) {
        if (edit) {
          thead.appendChild(h('th', null, h('input', {
            class: 'vl-count', type: 'text', inputmode: 'numeric', value: String(col.n), 'aria-label': 'Number of voters in column ' + (j + 1),
            style: 'width:' + (Math.max(2, String(col.n).length) + 2) + 'ch',
            onchange: function (e) { var v = Math.max(0, Math.floor(parseNum(e.target.value) || 0)); s.cols[j].n = v; changed(); }
          })));
        } else thead.appendChild(h('th', null, fmt(col.n)));
      });
      var tbody = h('tbody');
      for (var i = 0; i < C; i++) {
        var tr = h('tr', null, h('th', { scope: 'row' }, ordinal(i + 1)));
        s.cols.forEach(function (col, j) {
          var c = col.r[i];
          if (c === undefined) { tr.appendChild(h('td', { class: 'vl-cell vl-empty' }, '\u2014')); return; }
          var cls = 'vl-cell' + (st.out.has(c) ? ' vl-wd' : '') + (edit ? ' vl-edit' : '') + (st.sel && st.sel.j === j && st.sel.i === i ? ' vl-sel' : '');
          var row = i;
          var td = h('td', { class: cls, title: s.cands[c].name }, s.cands[c].short);
          if (edit) {
            td.setAttribute('tabindex', '0');
            td.setAttribute('role', 'button');
            td.setAttribute('aria-label', ordinal(row + 1) + ' choice in column ' + (j + 1) + ': ' + s.cands[c].name + '. Select, then select another cell in this column to swap.');
            var act = function () { cellTap(j, row); };
            td.addEventListener('click', act);
            td.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      }
      var table = h('table', { class: 'vl-sched' }, h('thead', null, thead), tbody);
      if (edit && s.cols.length > 1) {
        var tf = h('tr', null, h('td'));
        s.cols.forEach(function (col, j) {
          tf.appendChild(h('td', null, h('button', { type: 'button', title: 'Delete column ' + (j + 1), 'aria-label': 'Delete column ' + (j + 1), onclick: function () { s.cols.splice(j, 1); changed(); } }, '\u2715')));
        });
        table.appendChild(h('tfoot', null, tf));
      }
      return h('div', { class: 'vl-scroll' }, table);
    }

    function cellTap(j, i) {
      if (st.sel && st.sel.j === j) {
        if (st.sel.i !== i) {
          var r = st.s.cols[j].r, t = r[i]; r[i] = r[st.sel.i]; r[st.sel.i] = t;
          changed();
          return;
        }
        st.sel = null;
      } else st.sel = { j: j, i: i };
      render();
    }

    function renderBar() {
      var s = st.s, bar = h('div', { class: 'vl-bar' });
      if (tools.edit) {
        bar.appendChild(h('button', { type: 'button', onclick: function () {
          s.cols.push({ n: 1, r: rangeArr(s.cands.length) }); changed();
        } }, '+ Column'));
        bar.appendChild(h('button', { type: 'button', disabled: s.cands.length >= 6, onclick: function () {
          var L = 'ABCDEFGHIJ', used = {}, nm = null;
          s.cands.forEach(function (c) { used[c.short] = 1; });
          for (var k = 0; k < L.length; k++) if (!used[L[k]]) { nm = L[k]; break; }
          var C = s.cands.length;
          s.cands.push({ short: nm, name: nm });
          s.cols.forEach(function (col) { if (col.r.length === C) col.r.push(C); });
          changed();
        } }, '+ Candidate'));
        bar.appendChild(h('button', { type: 'button', disabled: s.cands.length <= 2, onclick: function () {
          var last = s.cands.length - 1;
          s.cands.pop();
          s.cols.forEach(function (col) { col.r = col.r.filter(function (c) { return c !== last; }); });
          st.out.delete(last);
          changed();
        } }, '\u2212 Candidate'));
        bar.appendChild(h('span', { class: 'vl-hint' }, 'Tap two cells in a column to swap them.'));
      }
      var t = Engine.total(s);
      bar.appendChild(h('span', { class: 'vl-total' }, fmt(t) + ' voter' + (t === 1 ? '' : 's') + ' \u00b7 ' + s.cols.length + ' ballot type' + (s.cols.length === 1 ? '' : 's')));
      return bar;
    }

    function renderRaise() {
      var s = st.s, box = h('div', { class: 'vl-box' }, h('h4', null, 'Monotonicity experiment'));
      var cSel = h('select', { 'aria-label': 'Candidate to move up' });
      s.cands.forEach(function (c, i) { if (!st.out.has(i)) cSel.appendChild(h('option', { value: i }, c.name)); });
      var how = h('select', { 'aria-label': 'How far' }, h('option', { value: 'one' }, 'up one place'), h('option', { value: 'top' }, 'to the top'));
      var colSel = h('select', { 'aria-label': 'Column' });
      s.cols.forEach(function (col, j) {
        var rs = col.r.map(function (c) { return s.cands[c].short; }).join('\u227b') || '\u2014';
        colSel.appendChild(h('option', { value: j }, 'column ' + (j + 1) + ' (' + fmt(col.n) + ': ' + rs + ')'));
      });
      var kIn = h('input', { type: 'text', inputmode: 'numeric', value: String(s.cols[0] ? s.cols[0].n : 1), style: 'width:6.5em', 'aria-label': 'Number of voters' });
      colSel.addEventListener('change', function () { var c = s.cols[+colSel.value]; if (c) kIn.value = String(c.n); });
      var msg = h('span', { class: 'vl-small' });
      var go = h('button', { type: 'button', class: 'vl-primary', onclick: function () {
        var cand = +cSel.value, j = +colSel.value, k = parseNum(kIn.value), top = how.value === 'top';
        if (!(k > 0)) { msg.textContent = 'Enter how many voters change.'; return; }
        var ns = Engine.raise(st.s, j, k, cand, top);
        if (!ns) { msg.textContent = s.cands[cand].name + ' is already first on those ballots.'; return; }
        var before = Engine.winnersAll(Engine.analyze(R(), { borda: cfg.borda }));
        var origBefore = R().orig;
        var changedCount = Math.min(Math.floor(k), s.cols[j].n);
        // Candidates that `cand` passes on these ballots (they lose ground relative to cand only)
        var rr0 = s.cols[j].r, p0 = rr0.indexOf(cand), lowered;
        if (p0 > 0) lowered = top ? rr0.slice(0, p0) : [rr0[p0 - 1]];
        else lowered = rangeArr(s.cands.length).filter(function (c) { return c !== cand && (top || rr0.indexOf(c) < 0); });
        lowered = lowered.filter(function (c) { return !st.out.has(c); });
        st.s = ns;
        var rr = R();
        var after = Engine.winnersAll(Engine.analyze(rr, { borda: cfg.borda }));
        st.mono = { cand: cand, lowered: lowered, before: before, after: after, origBefore: origBefore, origAfter: rr.orig,
          desc: fmt(changedCount) + ' voter' + (changedCount === 1 ? '' : 's') + ' in column ' + (j + 1) + ' moved ' + s.cands[cand].name + (top ? ' to the top.' : ' up one place.') };
        changed(true);
      } }, 'Apply');
      box.appendChild(h('div', { class: 'vl-row' }, 'Move', cSel, how, 'for', kIn, 'voters in', colSel, go));
      box.appendChild(h('div', { class: 'vl-small', style: 'margin-top:4px' }, 'The change only helps one candidate. Watch whether that candidate can lose because of it.'));
      box.appendChild(msg);
      return box;
    }

    function renderMono() {
      var m = st.mono, s = st.s, box = h('div', { class: 'vl-box' }, h('h4', null, 'Before and after: ' + m.desc));
      var t = h('table', { class: 'vl-t' }, h('tr', null, h('th', { class: 'vl-l' }, 'Method'), h('th', null, 'Before'), h('th', null, 'After'), h('th', { class: 'vl-l' }, '')));
      var anyUp = false, downWho = null;
      var y = m.lowered && m.lowered.length === 1 ? m.lowered[0] : null;
      ['majority', 'plurality', 'borda', 'pairwise', 'irv'].forEach(function (k) {
        if (methodsFor().indexOf(k) < 0) return;
        var b = m.before[k].map(function (i) { return m.origBefore[i]; }), a = m.after[k].map(function (i) { return m.origAfter[i]; });
        var nm = function (arr) { return arr.length ? arr.map(function (i) { return s.cands[i].name; }).join(' & ') + (arr.length > 1 ? ' (tie)' : '') : 'none'; };
        var up = b.indexOf(m.cand) >= 0 && a.indexOf(m.cand) < 0;
        var down = y !== null && b.indexOf(y) < 0 && a.length === 1 && a[0] === y;
        if (up) anyUp = true;
        if (down) downWho = y;
        var note = up ? '\u26a0 ' + s.cands[m.cand].name + ' lost by gaining support' : down ? '\u26a0 ' + s.cands[y].name + ' won by losing support' : '';
        t.appendChild(h('tr', null, h('td', { class: 'vl-l' }, METHOD_LABEL[k]), h('td', { class: 'vl-l' }, nm(b)), h('td', { class: 'vl-l' }, nm(a)),
          h('td', { class: 'vl-l' }, note ? h('span', { class: 'vl-flag' }, note) : '')));
      });
      box.appendChild(h('div', { class: 'vl-scroll' }, t));
      var txt;
      if (anyUp) txt = s.cands[m.cand].name + ' won before this change and loses after it, even though the change only helped ' + s.cands[m.cand].name + '. That violates the monotonicity criterion.';
      else if (downWho !== null) txt = s.cands[downWho].name + ' lost before this change and wins after dropping below ' + s.cands[m.cand].name + ' on these ballots. Read in reverse (undo the change), the change helps only ' + s.cands[downWho].name + ' and ' + s.cands[downWho].name + ' loses: another monotonicity violation.';
      else txt = 'No method dropped ' + s.cands[m.cand].name + ' because of this change.';
      box.appendChild(h('p', { class: 'vl-small', style: 'margin:2px 0 0' }, txt));
      return box;
    }

    function renderTabs() {
      var nav = h('div', { class: 'vl-tabs', role: 'tablist' });
      methodsFor().forEach(function (m) {
        nav.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': st.tab === m ? 'true' : 'false', 'aria-controls': id + '-panel',
          onclick: function () { st.tab = m; st.msg = null; render(); } }, METHOD_LABEL[m]));
      });
      return nav;
    }

    /* ---------- panel: question, answer form, solution ---------- */
    function renderPanel(panel) {
      var rs = R(), A = Engine.analyze(rs, { borda: cfg.borda }), m = st.tab;
      var check = cfg.mode !== 'explore' && m !== 'summary';
      var C = rs.cands.length;
      var Q = {
        majority: 'Does any candidate have a majority (more than half) of the first-place votes? Under majority rule, that candidate wins; otherwise there is no winner.',
        plurality: 'Count the first-place votes. The candidate with the most wins under the plurality method.',
        borda: 'Each ballot gives ' + C + ' point' + (C === 1 ? '' : 's') + ' for 1st place, ' + (C - 1) + ' for 2nd, \u2026, 1 for last. The candidate with the most points wins.',
        pairwise: 'Compare every pair of candidates head to head. A win is worth 1 point and a tie \u00bd. The candidate with the most points wins.',
        irv: 'If no one has a majority of first-place votes, eliminate the candidate with the fewest and move those ballots to their next choice. Repeat until someone has a majority of the ballots still in play.',
        summary: 'Winners under every method at once.'
      };
      var qtext = Q[m];
      if (m === 'borda' && A.borda.partial) qtext += ' Some ballots rank only some candidates; the unranked ones ' + (cfg.borda === 'zero' ? 'get 0 points.' : 'split the leftover points equally.');
      if (st.out.size) qtext += ' (Withdrawn: ' + Array.from(st.out).map(function (i) { return st.s.cands[i].name; }).join(', ') + '.)';
      panel.appendChild(h('p', { class: 'vl-q' }, qtext));

      if (check) {
        var spec = answerSpec(m, rs, A);
        var form = h('div', { class: 'vl-form' });
        spec.fields.forEach(function (f) { form.appendChild(renderField(f)); });
        panel.appendChild(form);
        var msgEl = h('span', { class: 'vl-msg' + (st.msg ? (st.msg.good ? ' vl-good' : ' vl-warn') : ''), 'aria-live': 'polite' }, st.msg ? st.msg.text : '');
        panel.appendChild(h('div', { class: 'vl-actions' },
          h('button', { type: 'button', class: 'vl-primary', onclick: function () { doCheck(spec); } }, 'Check my answers'),
          h('button', { type: 'button', 'aria-expanded': st.revealed[m] ? 'true' : 'false', onclick: function () { st.revealed[m] = !st.revealed[m]; render(); } }, st.revealed[m] ? 'Hide solution' : 'Show solution'),
          msgEl));
      }
      if (!check || st.revealed[m]) {
        var sol = h('div', { class: check ? 'vl-sol' : '' });
        SOL[m](sol, rs, A);
        panel.appendChild(sol);
      }
    }

    function candOpts(rs, extra) {
      var o = [{ v: '', t: 'Choose\u2026' }];
      rs.cands.forEach(function (c, i) { o.push({ v: String(i), t: c.name }); });
      return o.concat(extra || []);
    }
    function wkey(arr) { return arr.length === 1 ? String(arr[0]) : (arr.length ? 'tie' : 'none'); }

    function answerSpec(m, rs, A) {
      var F = [], C = rs.cands.length;
      if (m === 'majority') {
        F.push({ key: 'maj.w', type: 'select', label: 'Majority-rule winner', opts: candOpts(rs, [{ v: 'none', t: 'No one (no majority)' }]), expect: wkey(A.majority.winners), wide: true });
      } else if (m === 'plurality') {
        F.push({ type: 'heading', label: 'First-place votes' });
        rs.cands.forEach(function (c, i) { F.push({ key: 'pl.c' + i, type: 'num', label: c.name, expect: A.plurality.counts[i] }); });
        F.push({ type: 'heading', label: 'Result' });
        F.push({ key: 'pl.w', type: 'select', label: 'Plurality winner', opts: candOpts(rs, [{ v: 'tie', t: 'A tie' }]), expect: wkey(A.plurality.winners) });
      } else if (m === 'borda') {
        F.push({ type: 'heading', label: 'Borda points' });
        rs.cands.forEach(function (c, i) { F.push({ key: 'bo.p' + i, type: 'num', label: c.name, expect: A.borda.points[i] }); });
        F.push({ type: 'heading', label: 'Result' });
        F.push({ key: 'bo.w', type: 'select', label: 'Borda winner', opts: candOpts(rs, [{ v: 'tie', t: 'A tie' }]), expect: wkey(A.borda.winners) });
      } else if (m === 'pairwise') {
        F.push({ type: 'heading', label: 'Who wins each head-to-head matchup?' });
        A.pairwise.pairs.forEach(function (p) {
          F.push({ key: 'pw.' + p.x + '-' + p.y, type: 'select', label: rs.cands[p.x].name + ' vs. ' + rs.cands[p.y].name,
            opts: [{ v: '', t: 'Who wins?' }, { v: String(p.x), t: rs.cands[p.x].name }, { v: String(p.y), t: rs.cands[p.y].name }, { v: 'tie', t: 'Tie' }],
            expect: p.winner === null ? 'tie' : String(p.winner) });
        });
        F.push({ type: 'heading', label: 'Points (1 per win, \u00bd per tie)' });
        rs.cands.forEach(function (c, i) { F.push({ key: 'pw.p' + i, type: 'num', label: c.name, expect: A.pairwise.points[i] }); });
        F.push({ type: 'heading', label: 'Results' });
        F.push({ key: 'pw.w', type: 'select', label: 'Winner', opts: candOpts(rs, [{ v: 'tie', t: 'A tie' }]), expect: wkey(A.pairwise.winners) });
        var cw = A.pairwise.condorcetWinner, cl = A.pairwise.condorcetLoser;
        F.push({ key: 'pw.cw', type: 'select', label: 'Condorcet winner', opts: candOpts(rs, [{ v: 'none', t: 'None' }]), expect: cw === null ? 'none' : String(cw) });
        F.push({ key: 'pw.cl', type: 'select', label: 'Condorcet loser', opts: candOpts(rs, [{ v: 'none', t: 'None' }]), expect: cl === null ? 'none' : String(cl) });
      } else if (m === 'irv') {
        F.push({ type: 'heading', label: 'Societal preference order (the winner first, the first candidate eliminated last)' });
        for (var p = 0; p < C; p++) F.push({ key: 'irv.o' + p, type: 'select', group: 'irv', pos: p, label: p === 0 ? '1st (IRV winner)' : ordinal(p + 1) + (p === C - 1 ? ' (eliminated first)' : ''), opts: candOpts(rs) });
      }
      return { m: m, fields: F, A: A, rs: rs };
    }

    function renderField(f) {
      if (f.type === 'heading') return h('div', { class: 'vl-wide vl-fh' }, f.label);
      var mark = st.marks[f.key], cls = mark === true ? 'vl-ok' : mark === false ? 'vl-bad' : '';
      var input;
      if (f.type === 'num') {
        input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', class: cls, value: st.ans[f.key] || '', 'data-key': f.key,
          oninput: function (e) { st.ans[f.key] = e.target.value; e.target.className = ''; } });
      } else {
        input = h('select', { class: cls, 'data-key': f.key, onchange: function (e) { st.ans[f.key] = e.target.value; e.target.className = ''; } });
        f.opts.forEach(function (o) { input.appendChild(h('option', { value: o.v, selected: (st.ans[f.key] || '') === o.v }, o.t)); });
      }
      return h('label', { class: f.wide ? 'vl-wide' : null }, h('span', null, f.label), input);
    }

    function doCheck(spec) {
      var ok = 0, n = 0, blank = 0;
      st.marks = {};
      spec = { m: spec.m, A: spec.A, fields: spec.fields.filter(function (f) { return f.type !== 'heading'; }) };
      if (spec.m === 'irv') {
        var order = spec.A.irv.order, slots = [];
        order.forEach(function (g) { g.forEach(function () { slots.push(g); }); });
        var used = {};
        spec.fields.forEach(function (f) {
          n++;
          var v = st.ans[f.key];
          if (v === undefined || v === '') { blank++; st.marks[f.key] = false; return; }
          var good = slots[f.pos] && slots[f.pos].indexOf(+v) >= 0 && !used[v];
          used[v] = true;
          st.marks[f.key] = !!good;
          if (good) ok++;
        });
      } else {
        spec.fields.forEach(function (f) {
          n++;
          var v = st.ans[f.key];
          if (v === undefined || v === '') { blank++; st.marks[f.key] = false; return; }
          var good = f.type === 'num' ? Math.abs(parseNum(v) - f.expect) < 1e-6 : v === f.expect;
          st.marks[f.key] = good;
          if (good) ok++;
        });
      }
      if (ok === n) st.msg = { good: true, text: '\u2713 All correct.' };
      else st.msg = { good: false, text: ok + ' of ' + n + ' correct' + (blank ? ' (' + blank + ' blank)' : '') + '. Fix the boxes marked in red.' };
      render();
    }

    /* ---------- solutions ---------- */
    var SOL = {};
    SOL.majority = function (box, rs, A) {
      var M = A.majority, t = M.active;
      box.appendChild(h('p', null, 'There are ' + fmt(t) + ' ballots' + (M.exhausted ? ' with a first choice' : '') + '. A majority means more than ' + fmt(t / 2) + ', so at least ' + fmt(M.needed) + ' first-place votes.'));
      box.appendChild(firstTable(rs, M.counts, t, M.winners));
      box.appendChild(h('p', { class: 'vl-result' }, M.winner !== null
        ? nameOf(rs, M.winner) + ' has a majority (' + fmt(M.counts[M.winner]) + ' of ' + fmt(t) + '), so ' + nameOf(rs, M.winner) + ' wins under majority rule.'
        : 'No candidate has a majority, so majority rule produces no winner (the election is a tie).'));
    };
    SOL.plurality = function (box, rs, A) {
      var P = A.plurality, t = P.active;
      box.appendChild(firstTable(rs, P.counts, t, P.winners, true));
      var w = P.winners;
      box.appendChild(h('p', { class: 'vl-result' }, w.length === 1
        ? 'Plurality winner: ' + nameOf(rs, w[0]) + ' with ' + fmt(P.counts[w[0]]) + ' first-place votes (' + pct(P.counts[w[0]], t) + ')' + (P.counts[w[0]] > t / 2 ? ', a majority.' : ', a plurality but not a majority.')
        : 'Plurality produces a tie: ' + namesList(rs, w) + '.'));
      box.appendChild(h('p', { class: 'vl-order' }, 'Societal preference order: ' + orderText(rs, P.order)));
    };
    function firstTable(rs, counts, t, winners, sorted) {
      var idx = rangeArr(rs.cands.length);
      if (sorted) idx.sort(function (a, b) { return counts[b] - counts[a] || a - b; });
      var tb = h('table', { class: 'vl-t' }, h('tr', null, h('th', { class: 'vl-l' }, 'Candidate'), h('th', null, 'First-place votes'), h('th', null, 'Share')));
      idx.forEach(function (i) {
        tb.appendChild(h('tr', { class: winners.indexOf(i) >= 0 ? 'vl-win' : null }, h('td', { class: 'vl-l' }, nameOf(rs, i)), h('td', null, fmt(counts[i])), h('td', null, pct(counts[i], t))));
      });
      return h('div', { class: 'vl-scroll' }, tb);
    }
    SOL.borda = function (box, rs, A) {
      var B = A.borda, C = rs.cands.length;
      var hdr = h('tr', null, h('th', { class: 'vl-l' }, 'Points per ballot'));
      rs.cols.forEach(function (col) { hdr.appendChild(h('th', { class: col.n ? null : 'vl-dim' }, '\u00d7' + fmt(col.n))); });
      hdr.appendChild(h('th', null, 'Total'));
      var tb = h('table', { class: 'vl-t' }, hdr);
      for (var c = 0; c < C; c++) {
        var tr = h('tr', { class: B.winners.indexOf(c) >= 0 ? 'vl-win' : null }, h('td', { class: 'vl-l' }, nameOf(rs, c)));
        rs.cols.forEach(function (col, j) { tr.appendChild(h('td', { class: col.n ? null : 'vl-dim' }, fmt(B.perCol[j][c]))); });
        tr.appendChild(h('td', null, fmt(B.points[c])));
        tb.appendChild(tr);
      }
      box.appendChild(h('div', { class: 'vl-scroll' }, tb));
      var ex = rs.cols.find(function (col) { return col.n; });
      if (ex) {
        var c0 = B.winners[0], j0 = rs.cols.indexOf(ex);
        box.appendChild(h('p', { class: 'vl-small' }, 'Each total adds (points per ballot) \u00d7 (number of voters) across the columns. For example, ' + nameOf(rs, c0) + ' gets ' +
          rs.cols.map(function (col, j) { return col.n ? fmt(B.perCol[j][c0]) + '\u00d7' + fmt(col.n) : null; }).filter(Boolean).join(' + ') + ' = ' + fmt(B.points[c0]) + '.'));
        void j0;
      }
      box.appendChild(h('p', { class: 'vl-result' }, B.winners.length === 1 ? 'Borda winner: ' + nameOf(rs, B.winners[0]) + ' with ' + fmt(B.points[B.winners[0]]) + ' points.' : 'The Borda count produces a tie: ' + namesList(rs, B.winners) + '.'));
      box.appendChild(h('p', { class: 'vl-order' }, 'Societal preference order: ' + orderText(rs, B.order)));
    };
    SOL.pairwise = function (box, rs, A) {
      var W = A.pairwise, C = rs.cands.length;
      var hdr = h('tr', null, h('th', { class: 'vl-l' }, 'Prefer row to column'));
      for (var y = 0; y < C; y++) hdr.appendChild(h('th', null, shortOf(rs, y)));
      var tb = h('table', { class: 'vl-t' }, hdr);
      for (var x = 0; x < C; x++) {
        var tr = h('tr', null, h('td', { class: 'vl-l' }, h('b', null, shortOf(rs, x)), rs.cands[x].name !== rs.cands[x].short ? ' ' + rs.cands[x].name : ''));
        for (var yy = 0; yy < C; yy++) {
          if (x === yy) tr.appendChild(h('td', { class: 'vl-gone' }, '\u00b7'));
          else tr.appendChild(h('td', { class: W.M[x][yy] > W.M[yy][x] ? 'vl-winc' : null }, fmt(W.M[x][yy])));
        }
        tb.appendChild(tr);
      }
      box.appendChild(h('div', { class: 'vl-scroll' }, tb));
      var ol = h('ol', { class: 'vl-steps' });
      W.pairs.forEach(function (p) {
        ol.appendChild(h('li', null, nameOf(rs, p.x) + ' vs. ' + nameOf(rs, p.y) + ': ' + fmt(p.a) + ' to ' + fmt(p.b) + ' \u2192 ' + (p.winner === null ? 'tie (\u00bd point each)' : nameOf(rs, p.winner) + ' wins (1 point)')));
      });
      box.appendChild(ol);
      var pt = h('table', { class: 'vl-t' }, h('tr', null, h('th', { class: 'vl-l' }, 'Candidate'), h('th', null, 'Points')));
      W.order.forEach(function (g) { g.forEach(function (i) { pt.appendChild(h('tr', { class: W.winners.indexOf(i) >= 0 ? 'vl-win' : null }, h('td', { class: 'vl-l' }, nameOf(rs, i)), h('td', null, fmt(W.points[i])))); }); });
      box.appendChild(h('div', { class: 'vl-scroll' }, pt));
      box.appendChild(h('p', { class: 'vl-result' }, W.winners.length === 1 ? 'Winner by pairwise comparisons: ' + nameOf(rs, W.winners[0]) + '.' : 'Pairwise comparisons produce a tie: ' + namesList(rs, W.winners) + '.'));
      box.appendChild(h('p', { class: 'vl-order' }, 'Societal preference order: ' + orderText(rs, W.order)));
      box.appendChild(h('p', null, 'Condorcet winner: ' + (W.condorcetWinner === null ? 'none' : nameOf(rs, W.condorcetWinner) + ' (beats every other candidate head to head)') +
        '. Condorcet loser: ' + (W.condorcetLoser === null ? 'none' : nameOf(rs, W.condorcetLoser) + ' (loses to every other candidate)') + '.'));
    };
    SOL.irv = function (box, rs, A) {
      var I = A.irv, C = rs.cands.length;
      var hdr = h('tr', null, h('th', { class: 'vl-l' }, 'First-place votes'));
      I.rounds.forEach(function (rd, k) { hdr.appendChild(h('th', { class: rd.after ? 'vl-dim' : null }, 'Round ' + (k + 1))); });
      var tb = h('table', { class: 'vl-t' }, hdr);
      for (var c = 0; c < C; c++) {
        var tr = h('tr', null, h('td', { class: 'vl-l' }, nameOf(rs, c)));
        I.rounds.forEach(function (rd) {
          var v = rd.counts[c], cls = v === null ? 'vl-gone' : rd.eliminated.indexOf(c) >= 0 ? 'vl-elim' : rd.majority === c ? 'vl-winc' : null;
          if (rd.after && cls !== 'vl-gone') cls = (cls ? cls + ' ' : '') + 'vl-dim';
          tr.appendChild(h('td', { class: cls }, v === null ? '\u2014' : fmt(v)));
        });
        tb.appendChild(tr);
      }
      if (I.rounds.some(function (rd) { return rd.exhausted > 0; })) {
        var trx = h('tr', null, h('td', { class: 'vl-l' }, 'Exhausted ballots'));
        I.rounds.forEach(function (rd) { trx.appendChild(h('td', { class: 'vl-gone' + (rd.after ? ' vl-dim' : '') }, fmt(rd.exhausted))); });
        tb.appendChild(trx);
      }
      var tra = h('tr', null, h('td', { class: 'vl-l' }, 'Majority needs more than'));
      I.rounds.forEach(function (rd) { tra.appendChild(h('td', { class: 'vl-gone' + (rd.after ? ' vl-dim' : '') }, fmt(rd.active / 2))); });
      tb.appendChild(tra);
      box.appendChild(h('div', { class: 'vl-scroll' }, tb));
      var ol = h('ol', { class: 'vl-steps' });
      I.rounds.forEach(function (rd, k) {
        if (rd.after) return;
        var bits = [];
        if (rd.majority !== null) bits.push(nameOf(rs, rd.majority) + ' has ' + fmt(rd.counts[rd.majority]) + ' of ' + fmt(rd.active) + ' active ballots, a majority. ' + nameOf(rs, rd.majority) + ' wins.');
        else if (rd.tie) bits.push('Every remaining candidate is tied with ' + fmt(rd.counts[rd.remaining[0]]) + ' votes, so the election is a tie.');
        else if (rd.remaining.length === 1) bits.push(nameOf(rs, rd.remaining[0]) + ' is the only candidate left and wins.');
        else {
          bits.push('No majority (a majority needs more than ' + fmt(rd.active / 2) + '). ');
          bits.push('Eliminate ' + namesList(rs, rd.eliminated) + ' (fewest first-place votes: ' + fmt(rd.counts[rd.eliminated[0]]) + ')' + (rd.eliminated.length > 1 ? ', tied, so both are removed' : '') + ' and move those ballots to their next remaining choice.');
        }
        ol.appendChild(h('li', null, 'Round ' + (k + 1) + ': ' + bits.join('')));
      });
      box.appendChild(ol);
      box.appendChild(h('p', { class: 'vl-result' }, I.winners.length === 1 ? 'IRV winner: ' + nameOf(rs, I.winners[0]) + '.' : 'Instant runoff produces a tie: ' + namesList(rs, I.winners) + '.'));
      box.appendChild(h('p', { class: 'vl-order' }, 'Societal preference order (by when candidates were eliminated): ' + orderText(rs, I.order)));
      if (I.rounds.some(function (rd) { return rd.after; })) box.appendChild(h('p', { class: 'vl-small' }, 'Faded rounds continue the eliminations after the winner is known, only to finish the societal order.'));
    };
    SOL.summary = function (box, rs, A) {
      var full = st.out.size ? Engine.restrict(st.s, null) : null;
      var AF = full ? Engine.analyze(full, { borda: cfg.borda }) : null;
      var maj = A.majority.winner, cw = A.pairwise.condorcetWinner, cl = A.pairwise.condorcetLoser;
      box.appendChild(h('p', null, 'Majority candidate: ' + (maj === null ? 'none' : nameOf(rs, maj)) + '. Condorcet winner: ' + (cw === null ? 'none' : nameOf(rs, cw)) + '. Condorcet loser: ' + (cl === null ? 'none' : nameOf(rs, cl)) + '.'));
      var hdr = h('tr', null, h('th', { class: 'vl-l' }, 'Method'));
      if (full) hdr.appendChild(h('th', { class: 'vl-l' }, 'Everyone running'));
      hdr.appendChild(h('th', { class: 'vl-l' }, full ? 'After withdrawal' : 'Winner'));
      hdr.appendChild(h('th', { class: 'vl-l' }, 'In this election'));
      var tb = h('table', { class: 'vl-t' }, hdr);
      var W = Engine.winnersAll(A), WF = AF ? Engine.winnersAll(AF) : null;
      ['majority', 'plurality', 'borda', 'pairwise', 'irv'].forEach(function (k) {
        if (methodsFor().indexOf(k) < 0) return;
        var w = W[k], notes = [];
        if (k !== 'majority') {
          if (maj !== null && !(w.length === 1 && w[0] === maj)) notes.push('fails the majority criterion');
          if (cw !== null && !(w.length === 1 && w[0] === cw)) notes.push('misses the Condorcet winner');
          if (cl !== null && w.indexOf(cl) >= 0) notes.push('elects the Condorcet loser');
        } else if (cw !== null && maj === null) notes.push('misses the Condorcet winner (no one has a majority)');
        var tr = h('tr', null, h('td', { class: 'vl-l' }, METHOD_LABEL[k]));
        if (full) tr.appendChild(h('td', { class: 'vl-l' }, winText(full, WF[k], 'No winner')));
        tr.appendChild(h('td', { class: 'vl-l' }, winText(rs, w, 'No winner')));
        tr.appendChild(h('td', { class: 'vl-l' }, notes.length ? h('span', { class: 'vl-flag' }, notes.join('; ')) : h('span', { class: 'vl-good-t' }, '\u2014')));
        tb.appendChild(tr);
      });
      box.appendChild(h('div', { class: 'vl-scroll' }, tb));
      box.appendChild(h('p', { class: 'vl-small' }, 'One election can show that a method fails a criterion. No single election can show that a method always satisfies one.'));
    };

    /* ---------- sizing & theme ---------- */
    var sizeQueued = false;
    function autosize() {
      if (sizeQueued) return;
      sizeQueued = true;
      (window.requestAnimationFrame || setTimeout)(function () { sizeQueued = false; fitFrame(); });
    }
    function fitFrame() {
      var fe = null;
      try { fe = window.frameElement; } catch (e) { fe = null; }
      if (!fe) return;
      var r = rootEl.getBoundingClientRect();
      var need = Math.ceil(r.bottom + (window.scrollY || 0) + 12);
      if (Math.abs((parseFloat(fe.style.height) || fe.clientHeight) - need) > 2) fe.style.height = need + 'px';
    }
    if (window.ResizeObserver) new ResizeObserver(function () { autosize(); }).observe(rootEl);
    function themeSync() {
      var dark = false;
      try { dark = document.documentElement.classList.contains('dark-mode') || (window.parent !== window && window.parent.document.documentElement.classList.contains('dark-mode')); } catch (e) { /* cross-origin */ }
      if (cfg.theme === 'dark') dark = true;
      if (cfg.theme === 'light') dark = false;
      rootEl.classList.toggle('vl-dark', dark);
    }
    themeSync();
    try {
      var mo = new MutationObserver(themeSync);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      if (window.parent !== window) mo.observe(window.parent.document.documentElement, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* ignore */ }

    if (cfg.random || cfg.preset === 'random' || !PRESETS[cfg.preset]) loadRandom(); else loadPreset(cfg.preset);
    render();
    rootEl.__vlState = st;
    return rootEl;
  }

  /* ---------- boot: find every placeholder on the page ---------- */
  function configFor(name) {
    if (CONFIGS[name]) return Object.assign({}, CONFIGS[name]);
    if (PRESETS[name]) return { preset: name, title: PRESETS[name].title };
    return {};
  }
  var queue = root.VOTE_LAB_QUEUE = root.VOTE_LAB_QUEUE || [];
  var waiting = [];
  function resolveTarget(t) { return typeof t === 'string' ? document.getElementById(t.replace(/^#/, '')) : t; }
  function boot() {
    var nodes = document.querySelectorAll('[data-vote-lab]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.__vl) continue;
      var v = (el.getAttribute('data-vote-lab') || '').trim(), cfg = {};
      if (v.charAt(0) === '{') { try { cfg = JSON.parse(v); } catch (e) { cfg = {}; } }
      else if (v) cfg = configFor(v);
      mount(el, cfg);
    }
    var byId = document.querySelectorAll('[id^="votelab-"]');
    for (var k = 0; k < byId.length; k++) {
      if (byId[k].__vl || byId[k].closest('.vl')) continue;
      mount(byId[k], configFor(byId[k].id.slice(8).split(/--|_/)[0]));
    }
    var pending = waiting.splice(0).concat(Array.prototype.splice.call(queue, 0));
    pending.forEach(function (c) {
      var t = resolveTarget(c.target);
      if (t) { var base = c.config ? configFor(c.config) : {}; mount(t, Object.assign(base, c)); } else waiting.push(c);
    });
  }
  queue.push = function (c) { Array.prototype.push.call(queue, c); if (document.readyState !== 'loading') boot(); return queue.length; };

  api.mount = mount;
  api.boot = boot;
  root.EMMVoteLab = api;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
