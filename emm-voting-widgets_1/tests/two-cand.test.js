// Engine tests for the two-candidate lab. Run: node tests/two-cand.test.js
'use strict';
const T = require('../two-cand-lab.js').Engine;
let pass = 0, fail = 0;
function eq(a, b, msg) { const A = JSON.stringify(a), B = JSON.stringify(b); if (A === B) pass++; else { fail++; console.log('FAIL ' + msg + '\n   got ' + A + '\n  want ' + B); } }
function verdict(sys, N, o) {
  const r = T.check(T.outcomes(sys, N, o), N);
  return { a: r.anonymous.ok, n: r.neutral.ok, m: r.monotone.ok, d: r.decisive.ok, same: r.same.map(s => s.k + (s.o ? JSON.stringify(s.o) : '')) };
}
for (const N of [3, 5, 7, 9]) {
  eq(verdict('majority', N), { a: true, n: true, m: true, d: true, same: ['majority'] }, 'majority N=' + N);
  eq(verdict('minority', N), { a: true, n: true, m: false, d: true, same: ['minority'] }, 'minority N=' + N);
  eq(verdict('dictator', N, { dictator: 1 }), { a: false, n: true, m: true, d: true, same: ['dictator{"dictator":1}'] }, 'dictator N=' + N);
  eq(verdict('imposed', N, { imposed: 0 }), { a: true, n: false, m: true, d: true, same: ['imposed{"imposed":0}'] }, 'imposed N=' + N);
}
eq(verdict('majority', 4).d, false, 'majority with an even number of voters can tie');
eq(verdict('majority', 4).m, true, 'majority N=4 monotone');
eq(verdict('minority', 4).m, false, 'minority N=4 not monotone');
eq(verdict('weighted', 5, { weights: [5, 1, 1, 1, 1] }), { a: false, n: true, m: true, d: true, same: ['dictator{"dictator":0}'] }, 'weighted with a controlling voter = dictatorship');
eq(verdict('weighted', 5, { weights: [3, 2, 2, 1, 1] }), { a: false, n: true, m: true, d: true, same: [] }, 'weighted 3,2,2,1,1');
eq(verdict('weighted', 3, { weights: [2, 1, 1] }).d, false, 'weighted 2,1,1 can tie');
eq(verdict('districts', 9), { a: false, n: true, m: true, d: true, same: [] }, 'districts');
eq(verdict('supermajority', 9, { threshold: 0.6 }), { a: true, n: false, m: true, d: true, same: [] }, 'supermajority 60% of 9');
eq(verdict('supermajority', 5, { threshold: 0.6 }), { a: true, n: true, m: true, d: true, same: ['majority'] }, '60% of 5 is just majority rule');
eq(verdict('supermajority', 9, { threshold: 2 / 3 }).n, false, 'two-thirds of 9 not neutral');

// Districts: A can win with only 4 of 9 votes (the anonymity counterexample)
const fD = T.outcomes('districts', 9);
const prof = s => s.split('').reduce((p, c, i) => p | (c === 'B' ? 1 << i : 0), 0);
eq(fD[prof('AAB' + 'AAB' + 'BBB')], 0, 'districts: A wins with 4 of 9 votes');

// Toby's table (Jim, Pam, Kevin; Andy=0, Michael=1)
const toby = {}; toby[prof('ABB')] = 0; toby[prof('AAB')] = 1; toby[prof('BBA')] = 1;
let f = T.outcomes('custom', 3, { table: toby });
let r = T.check(f, 3);
eq([r.anonymous.ok, r.neutral.ok, r.monotone.ok, r.decisive.ok], [false, false, false, null], 'Toby: given rows already break A, N, M');
eq([r.monotone.cex.p, r.monotone.cex.q, r.monotone.cex.n], [prof('ABB'), prof('AAB'), 1], 'Toby monotone counterexample: Pam switches to Andy');
// A partial table consistent with majority rule is undetermined, not violated
const part = {}; part[prof('AAA')] = 0; part[prof('BBB')] = 1;
r = T.check(T.outcomes('custom', 3, { table: part }), 3);
eq([r.anonymous.ok, r.neutral.ok, r.monotone.ok, r.decisive.ok], [null, null, null, null], 'partial majority table undetermined');
// A completed table equal to majority rule is recognized
const full = {}; for (let p = 0; p < 8; p++) full[p] = T.SYSTEMS.majority.f(p, 3);
r = T.check(T.outcomes('custom', 3, { table: full }), 3);
eq(r.same.map(s => s.k), ['majority'], 'completed custom table recognized as majority rule');

// May's theorem by brute force: for N = 3, the ONLY decisive rule that is anonymous, neutral and monotone is majority rule
let count = 0, onlyMajority = true;
for (let code = 0; code < 256; code++) {
  const g = []; for (let p = 0; p < 8; p++) g.push((code >> p) & 1);
  const c = T.check(g, 3);
  if (c.anonymous.ok && c.neutral.ok && c.monotone.ok && c.decisive.ok) { count++; if (!c.same.some(s => s.k === 'majority')) onlyMajority = false; }
}
eq([count, onlyMajority], [1, true], "May's theorem for 3 voters: exactly one such system, majority rule");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
