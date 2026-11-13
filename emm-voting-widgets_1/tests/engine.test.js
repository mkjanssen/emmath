// Engine tests: every book table (answers worked by hand) + every real-election number quoted in the guide.
// Run: node tests/engine.test.js
'use strict';
const path = require('path');
const VL = require(path.join(__dirname, '..', 'vote-lab.js'));
const E = VL.Engine, P = VL.PRESETS;
let pass = 0, fail = 0;
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A === B) pass++; else { fail++; console.log('FAIL ' + msg + '\n   got ' + A + '\n  want ' + B); }
}
const nm = (s, arr) => arr.map(i => s.cands[i].short);
const ord = (s, order) => order.map(g => g.map(i => s.cands[i].short));
function idx(s, short) { return s.cands.findIndex(c => c.short === short); }
function M(s, x, y) { return E.prefMatrix(s)[idx(s, x)][idx(s, y)]; }

// ---------- Table 7.2.10 Dunder Mifflin ----------
let s = P['dunder-mifflin'], a = E.analyze(s);
eq(a.total, 13, 'DM total');
eq(a.majority.winners, [], 'DM no majority');
eq(nm(s, a.plurality.winners), ['S'], 'DM plurality S');
eq(ord(s, a.plurality.order), [['S'], ['T', 'A'], ['M']], 'DM plurality order');
eq(a.borda.points, [31, 34, 41, 24], 'DM Borda points S T A M');
eq(nm(s, a.borda.winners), ['A'], 'DM Borda A');
eq(a.pairwise.points, [0, 2, 3, 1], 'DM PWC points');
eq(nm(s, [a.pairwise.condorcetWinner]), ['A'], 'DM Condorcet winner A');
eq(nm(s, [a.pairwise.condorcetLoser]), ['S'], 'DM Condorcet loser S');
eq(nm(s, a.irv.winners), ['T'], 'DM IRV Toby');
eq(ord(s, a.irv.order), [['T'], ['S'], ['A'], ['M']], 'DM IRV order');
eq(a.irv.rounds.map(r => r.counts), [[6, 3, 3, 1], [6, 4, 3, null], [6, 7, null, null]], 'DM IRV rounds');

// ---------- Table 7.2.14 rerun ----------
s = P['dunder-mifflin-rerun']; a = E.analyze(s);
eq(nm(s, a.majority.winners), ['S'], 'DM rerun majority S');
eq(a.borda.points, [29, 28, 35, 18], 'DM rerun Borda');
eq(nm(s, a.borda.winners), ['A'], 'DM rerun Borda winner A (majority criterion fails)');

// ---------- Exercise 7.2.1 ----------
s = P['paul-tom-sally-ann']; a = E.analyze(s);
eq(a.plurality.counts, [6, 5, 5, 1], 'Ex7.2.1 first-place P T S A');
eq(a.majority.winners, [], 'Ex7.2.1 no majority');
eq(nm(s, a.plurality.winners), ['P'], 'Ex7.2.1 plurality Paul');
eq(a.borda.points, [41, 48, 47, 34], 'Ex7.2.1 Borda');
eq(nm(s, a.borda.winners), ['T'], 'Ex7.2.1 Borda Tom');

// ---------- Table 7.3.2 10,000 Lakes ----------
s = P['ten-thousand-lakes']; a = E.analyze(s);
eq(a.majority.winners, [], 'Lakes no majority');
eq(nm(s, a.plurality.winners), ['J'], 'Lakes plurality Jesse');
eq(a.borda.points, [208, 218, 174], 'Lakes Borda S N J');
eq(nm(s, a.borda.winners), ['N'], 'Lakes Borda Norm');
eq([M(s, 'S', 'N'), M(s, 'N', 'S')], [45, 55], 'Lakes S vs N');
eq([M(s, 'S', 'J'), M(s, 'J', 'S')], [63, 37], 'Lakes S vs J');
eq([M(s, 'N', 'J'), M(s, 'J', 'N')], [63, 37], 'Lakes N vs J');
eq(nm(s, [a.pairwise.condorcetWinner, a.pairwise.condorcetLoser]), ['N', 'J'], 'Lakes Condorcet W=N, L=J');
eq(nm(s, a.irv.winners), ['N'], 'Lakes IRV Norm');

// ---------- Table 7.3.5 cycle ----------
s = P['cycle']; a = E.analyze(s);
eq([a.pairwise.condorcetWinner, a.pairwise.condorcetLoser], [null, null], 'cycle no Condorcet');
eq(a.pairwise.winners.length, 3, 'cycle PWC three-way tie');
eq(a.irv.winners.length, 3, 'cycle IRV three-way tie');

// ---------- Table 7.3.10 IIA ----------
s = P['iia']; a = E.analyze(s);
eq(a.pairwise.points, [2.5, 0.5, 3, 2.5, 1.5], 'IIA PWC points A..E');
eq(nm(s, a.pairwise.winners), ['C'], 'IIA PWC winner C');
eq([a.pairwise.condorcetWinner, a.pairwise.condorcetLoser], [null, null], 'IIA no Condorcet W/L');
let r = E.restrict(s, new Set([idx(s, 'D')])), ar = E.analyze(r);
eq(nm(r, ar.pairwise.winners), ['A'], 'IIA after D withdraws: A');

// ---------- Table 7.3.18 IRV ----------
s = P['irv']; a = E.analyze(s);
eq(a.irv.rounds[0].counts, [9, 7, 9], 'IRV round 1');
eq(nm(s, a.irv.rounds[0].eliminated), ['B'], 'IRV eliminate B first');
eq(nm(s, a.irv.winners), ['C'], 'IRV winner C');
eq(ord(s, a.irv.order), [['C'], ['A'], ['B']], 'IRV order C A B');
s = P['irv-switch']; a = E.analyze(s);
eq(nm(s, a.irv.rounds[0].eliminated), ['A'], 'IRV switch: A out first');
eq(nm(s, a.irv.winners), ['B'], 'IRV switch: B wins (monotonicity)');
// The raise tool reproduces the switch exactly
let raised = E.raise(P['irv'], 3, 3, 2, false);
eq(raised.cols.map(c => [c.n, c.r]), P['irv-switch'].cols.map(c => [c.n, c.r]), 'raise() reproduces Activity 7.3.21');

// ---------- Table 7.3.24 ----------
s = P['irv-cwc']; a = E.analyze(s);
eq(nm(s, [a.pairwise.condorcetWinner]), ['A'], '7.3.24 Condorcet winner A');
eq(nm(s, a.irv.winners), ['B'], '7.3.24 IRV B');

// ---------- Exercise 7.3.1 ----------
s = P['exercise-7-3-1']; a = E.analyze(s);
eq(a.pairwise.points, [2, 1.5, 1.5, 1], 'Ex7.3.1 PWC points');
eq(nm(s, a.pairwise.winners), ['A'], 'Ex7.3.1 PWC A');
r = E.restrict(s, new Set([idx(s, 'D')])); ar = E.analyze(r);
eq(nm(r, ar.pairwise.winners), ['C'], 'Ex7.3.1 D drops: C');
let sw = E.clone(s); sw.cols[2].r = [2, 3, 1, 0];
eq(nm(sw, E.analyze(sw).pairwise.winners), ['C'], 'Ex7.3.1 part 4: C');
eq(nm(s, a.irv.winners), ['C'], 'Ex7.3.1 IRV C');

// ---------- Real: Alaska 2022 special ----------
s = P['alaska-2022-special']; a = E.analyze(s);
eq(a.total, 188582, 'AK total');
eq(a.irv.rounds[0].counts, [53810, 58973, 75799], 'AK round 1');
eq([a.irv.rounds[1].counts[1], a.irv.rounds[1].counts[2], a.irv.rounds[1].exhausted], [86026, 91266, 11290], 'AK round 2');
eq(nm(s, a.irv.winners), ['Peltola'], 'AK IRV Peltola');
eq(nm(s, a.plurality.winners), ['Peltola'], 'AK plurality Peltola');
eq([M(s, 'Begich', 'Palin'), M(s, 'Palin', 'Begich')], [101217, 63618], 'AK Begich v Palin');
eq([M(s, 'Begich', 'Peltola'), M(s, 'Peltola', 'Begich')], [87859, 79451], 'AK Begich v Peltola');
eq([M(s, 'Peltola', 'Palin'), M(s, 'Palin', 'Peltola')], [91266, 86026], 'AK Peltola v Palin');
eq(nm(s, [a.pairwise.condorcetWinner, a.pairwise.condorcetLoser]), ['Begich', 'Palin'], 'AK Condorcet');
eq(a.borda.points, [400167.5, 355744.5, 375580], 'AK Borda (split)');
eq(nm(s, a.borda.winners), ['Begich'], 'AK Borda Begich');
eq(nm(s, E.borda(s, 'zero').winners), ['Begich'], 'AK Borda (zero) Begich');
// Monotonicity: 5,164 Palin-only voters put Peltola first (Peltola > Palin) -> Begich wins
let mono = E.raise(s, 3, 5164, idx(s, 'Peltola'), true), am = E.analyze(mono);
eq(am.irv.rounds[0].counts, [53810, 53809, 80963], 'AK mono round 1');
eq([am.irv.rounds[1].counts[0], am.irv.rounds[1].counts[2]], [87859, 84615], 'AK mono round 2');
eq(nm(mono, am.irv.winners), ['Begich'], 'AK mono: Peltola loses by gaining');
// Withdrawing Palin
r = E.restrict(s, new Set([idx(s, 'Palin')]));
eq(nm(r, E.analyze(r).irv.winners), ['Begich'], 'AK without Palin: Begich');

// ---------- Real: Alaska 2022 general ----------
s = P['alaska-2022-general']; a = E.analyze(s);
eq(a.total, 263684, 'AKG total');
eq(nm(s, [a.pairwise.condorcetWinner]), ['Peltola'], 'AKG Condorcet Peltola');
eq(nm(s, a.irv.winners), ['Peltola'], 'AKG IRV Peltola');
eq([a.irv.rounds[1].counts[1], a.irv.rounds[1].counts[2]], [112471, 137263], 'AKG final round matches official');

// ---------- Real: Burlington 2009 ----------
s = P['burlington-2009']; a = E.analyze(s);
eq(a.total, 8833, 'BTV total');
eq(a.plurality.counts, [2982, 2554, 3297], 'BTV first choices');
eq(nm(s, a.plurality.winners), ['Wright'], 'BTV plurality Wright');
eq(a.borda.points, [17496, 18425.5, 17076.5], 'BTV Borda split');
eq(E.borda(s, 'zero').points, [14880, 15640, 15542], 'BTV Borda zero');
eq(nm(s, a.borda.winners), ['Montroll'], 'BTV Borda Montroll');
eq([M(s, 'Montroll', 'Kiss'), M(s, 'Kiss', 'Montroll')], [4067, 3477], 'BTV M v K');
eq([M(s, 'Montroll', 'Wright'), M(s, 'Wright', 'Montroll')], [4597, 3668], 'BTV M v W');
eq([M(s, 'Kiss', 'Wright'), M(s, 'Wright', 'Kiss')], [4314, 4064], 'BTV K v W');
eq(nm(s, [a.pairwise.condorcetWinner, a.pairwise.condorcetLoser]), ['Montroll', 'Wright'], 'BTV Condorcet');
eq(nm(s, a.irv.winners), ['Kiss'], 'BTV IRV Kiss');
eq([a.irv.rounds[1].counts[0], a.irv.rounds[1].counts[2]], [4314, 4064], 'BTV IRV final');
// Wright last or unranked
const wl = s.cols.filter(c => c.r.indexOf(2) < 0 || c.r.indexOf(2) === 2).reduce((t, c) => t + c.n, 0);
eq(wl, 4398, 'BTV ballots with Wright last or unranked');
// Monotonicity: 300 W>K>M -> K>W>M, then 450 W-only -> K>W
let b1 = E.raise(s, 6, 300, 0, false);
eq(nm(b1, E.analyze(b1).irv.winners), ['Kiss'], 'BTV step 1 still Kiss');
const wOnly = b1.cols.findIndex(c => c.r.length === 1 && c.r[0] === 2);
let b2 = E.raise(b1, wOnly, 450, 0, true), ab2 = E.analyze(b2);
eq(nm(b2, ab2.irv.rounds[0].eliminated), ['Wright'], 'BTV step 2 Wright out first');
eq([ab2.irv.rounds[1].counts[0], ab2.irv.rounds[1].counts[1]], [3927, 4067], 'BTV step 2 final');
eq(nm(b2, ab2.irv.winners), ['Montroll'], 'BTV step 2: Kiss loses by gaining');

// ---------- Real: Minneapolis Ward 2 2021 ----------
s = P['minneapolis-ward2-2021']; a = E.analyze(s);
eq(a.total, 8915, 'MPLS total');
eq([M(s, 'Arab', 'Gordon'), M(s, 'Gordon', 'Arab')], [4324, 4099], 'MPLS A v G');
eq([M(s, 'Gordon', 'Worlobah'), M(s, 'Worlobah', 'Gordon')], [3708, 3635], 'MPLS G v W');
eq([M(s, 'Worlobah', 'Arab'), M(s, 'Arab', 'Worlobah')], [4056, 4037], 'MPLS W v A');
eq([a.pairwise.condorcetWinner, a.pairwise.condorcetLoser], [null, null], 'MPLS cycle');
eq(a.pairwise.points, [1, 1, 1], 'MPLS PWC 3-way tie');
eq(nm(s, a.irv.winners), ['Worlobah'], 'MPLS IRV Worlobah');
eq(nm(s, a.borda.winners), ['Arab'], 'MPLS Borda Arab');
['Gordon', 'Worlobah', 'Arab'].forEach((out, k) => {
  const rr = E.restrict(s, new Set([idx(s, out)]));
  eq(nm(rr, E.analyze(rr).pairwise.winners), [['Worlobah'], ['Arab'], ['Gordon']][k], 'MPLS without ' + out);
});
// Downward paradox: 80 Arab>Gordon>Worlobah voters move Gordon up one place
let dn = E.raise(s, 3, 80, idx(s, 'Gordon'), false), adn = E.analyze(dn);
eq(nm(dn, adn.irv.rounds[0].eliminated), ['Worlobah'], 'MPLS down: Worlobah out first');
eq(nm(dn, adn.irv.winners), ['Arab'], 'MPLS down: Arab wins by losing support');

// ---------- Real: Florida 2000 ----------
s = P['florida-2000']; a = E.analyze(s);
eq(a.total, 5963110, 'FL total');
eq(nm(s, a.plurality.winners), ['Bush'], 'FL plurality');
eq(a.majority.winners, [], 'FL no majority');
eq(a.plurality.counts[0] - a.plurality.counts[1], 537, 'FL margin 537');

// ---------- Edge cases ----------
// IRV simultaneous elimination of tied-lowest candidates
let tie = { cands: [{ short: 'A', name: 'A' }, { short: 'B', name: 'B' }, { short: 'C', name: 'C' }, { short: 'D', name: 'D' }],
  cols: [{ n: 5, r: [0, 1, 2, 3] }, { n: 4, r: [1, 0, 2, 3] }, { n: 2, r: [2, 0, 1, 3] }, { n: 2, r: [3, 1, 0, 2] }] };
let ti = E.irv(tie);
eq(ti.rounds[0].eliminated.sort(), [2, 3], 'IRV eliminates both tied-lowest');
eq(ti.winners, [0], 'IRV tie example winner');
eq(ti.order, [[0], [1], [2, 3]], 'IRV tie example order');
// Known consequence of Definition 7.3.16 (all tied-lowest candidates eliminated together):
// IRV can then elect a Condorcet loser.
let clc = { cands: tie.cands, cols: [{ n: 9, r: [2, 3, 1, 0] }, { n: 1, r: [3, 1, 2, 0] }, { n: 5, r: [1, 0, 3, 2] }, { n: 6, r: [0, 1, 3, 2] }] };
eq([E.pairwise(clc).condorcetLoser, E.irv(clc).winners], [2, [2]], 'tie rule lets IRV elect the Condorcet loser');
// Two-way exact tie
let two = { cands: [{ short: 'A', name: 'A' }, { short: 'B', name: 'B' }], cols: [{ n: 3, r: [0, 1] }, { n: 3, r: [1, 0] }] };
eq(E.irv(two).winners.sort(), [0, 1], 'IRV 2-way tie');
eq(E.majority(two).winners, [], 'majority none on tie');
// Zero-count columns are ignored
let z = E.clone(P['irv']); z.cols.push({ n: 0, r: [1, 0, 2] });
eq(E.analyze(z).irv.winners, E.analyze(P['irv']).irv.winners, 'zero column ignored');
// Borda totals always equal voters * C(C+1)/2 for complete ballots
Object.keys(P).forEach(k => {
  const p = P[k], C = p.cands.length;
  if (p.cols.every(c => c.r.length === C)) eq(E.borda(p).points.reduce((x, y) => x + y, 0), E.total(p) * C * (C + 1) / 2, 'Borda sum ' + k);
});
// PWC points always sum to C(C-1)/2
Object.keys(P).forEach(k => { const C = P[k].cands.length; eq(E.pairwise(P[k]).points.reduce((x, y) => x + y, 0), C * (C - 1) / 2, 'PWC sum ' + k); });

// ---------- Random practice elections: properties ----------
const rnd = E.rng(12345);
for (let t = 0; t < 300; t++) {
  const q = E.practiceSchedule(rnd, {});
  const aa = E.analyze(q);
  const W = [aa.plurality.winners, aa.borda.winners, aa.pairwise.winners, aa.irv.winners];
  if (!W.every(w => w.length === 1)) { fail++; console.log('FAIL practice has a tie', JSON.stringify(q)); break; }
  if (new Set(W.map(w => w[0])).size < 2) { fail++; console.log('FAIL practice all agree'); break; }
  // Condorcet winner always wins PWC; majority candidate always wins plurality & IRV; IRV never elects Condorcet loser
  if (aa.pairwise.condorcetWinner !== null && aa.pairwise.winners[0] !== aa.pairwise.condorcetWinner) { fail++; console.log('FAIL CWC/PWC'); break; }
  if (aa.majority.winner !== null && (aa.plurality.winners[0] !== aa.majority.winner || aa.irv.winners[0] !== aa.majority.winner)) { fail++; console.log('FAIL majority'); break; }
  if (aa.pairwise.condorcetLoser !== null && aa.irv.winners.indexOf(aa.pairwise.condorcetLoser) >= 0) { fail++; console.log('FAIL IRV CLC'); break; }
  pass++;
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
