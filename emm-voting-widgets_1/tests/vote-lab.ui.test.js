// Browser tests for the Voting Lab UI. Run: node tests/vote-lab.ui.test.js
const { chromium } = require('playwright');
const path = require('path');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('FAIL ' + msg); } }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', 'vote-lab.html'));
  await page.waitForTimeout(200);

  const n = await page.$$eval('.vl', els => els.length);
  ok(n === 6, 'six instances mounted (got ' + n + ')');

  // ---- Plurality check on Dunder Mifflin ----
  const PB = '#votelab-plurality-borda';
  const tab = async (root, label) => { await page.click(`${root} .vl-tabs button:has-text("${label}")`); };
  const msg = async root => (await page.textContent(`${root} .vl-msg`)).trim();
  await tab(PB, 'Plurality');
  for (const [i, v] of [[0, '6'], [1, '3'], [2, '3'], [3, '1']]) await page.fill(`${PB} [data-key="pl.c${i}"]`, v);
  await page.selectOption(`${PB} [data-key="pl.w"]`, '0');
  await page.click(`${PB} button:has-text("Check my answers")`);
  ok(/All correct/.test(await msg(PB)), 'plurality all correct: ' + await msg(PB));
  await page.fill(`${PB} [data-key="pl.c1"]`, '4');
  await page.click(`${PB} button:has-text("Check my answers")`);
  ok(/4 of 5 correct/.test(await msg(PB)), 'plurality one wrong: ' + await msg(PB));
  ok(await page.$eval(`${PB} [data-key="pl.c1"]`, e => e.classList.contains('vl-bad')), 'wrong box marked red');
  ok(await page.$eval(`${PB} [data-key="pl.c0"]`, e => e.classList.contains('vl-ok')), 'right box marked green');

  // ---- Borda, with a half-credit format "41" and comma formats ----
  await tab(PB, 'Borda count');
  for (const [i, v] of [[0, '31'], [1, '34'], [2, '41'], [3, '24']]) await page.fill(`${PB} [data-key="bo.p${i}"]`, v);
  await page.selectOption(`${PB} [data-key="bo.w"]`, '2');
  await page.click(`${PB} button:has-text("Check my answers")`);
  ok(/All correct/.test(await msg(PB)), 'Borda all correct');

  // ---- Majority: none ----
  await tab(PB, 'Majority');
  await page.selectOption(`${PB} [data-key="maj.w"]`, 'none');
  await page.click(`${PB} button:has-text("Check my answers")`);
  ok(/All correct/.test(await msg(PB)), 'majority none correct');

  // ---- Swap two cells (column 1: S <-> A), then majority/plurality change ----
  await page.click(`${PB} table.vl-sched tbody tr:nth-child(1) td:nth-child(2)`);
  await page.click(`${PB} table.vl-sched tbody tr:nth-child(2) td:nth-child(2)`);
  const col1 = await page.$$eval(`${PB} table.vl-sched tbody tr`, trs => trs.map(tr => tr.children[1].textContent));
  ok(col1.join('') === 'ASTM', 'swap S and A in column 1 -> ' + col1.join(''));
  await tab(PB, 'Majority');
  await page.click(`${PB} button:has-text("Show solution")`);
  const sol = await page.textContent(`${PB} .vl-sol`);
  ok(/Angela has a majority \(9 of 13\)/.test(sol), 'after swap Angela has majority');
  await page.click(`${PB} button:has-text("Reset")`);
  const col1b = await page.$$eval(`${PB} table.vl-sched tbody tr`, trs => trs.map(tr => tr.children[1].textContent));
  ok(col1b.join('') === 'SATM', 'reset restores schedule');

  // ---- Keyboard swap ----
  await page.focus(`${PB} table.vl-sched tbody tr:nth-child(3) td:nth-child(3)`);
  await page.keyboard.press('Enter');
  await page.focus(`${PB} table.vl-sched tbody tr:nth-child(4) td:nth-child(3)`);
  await page.keyboard.press('Enter');
  const col2 = await page.$$eval(`${PB} table.vl-sched tbody tr`, trs => trs.map(tr => tr.children[2].textContent));
  ok(col2.join('') === 'TASM', 'keyboard swap in column 2 -> ' + col2.join(''));

  // ---- Edit counts ----
  await page.click(`${PB} button:has-text("Reset")`);
  await page.fill(`${PB} input.vl-count >> nth=0`, '2');
  await page.press(`${PB} input.vl-count >> nth=0`, 'Enter');
  await page.waitForTimeout(50);
  const tot = await page.textContent(`${PB} .vl-total`);
  ok(/^9 voters/.test(tot), 'count edit updates total: ' + tot);
  await page.click(`${PB} button:has-text("Reset")`);

  // ---- Preset switch to Florida restricts tabs ----
  await page.selectOption(`${PB} select.vl-preset`, 'florida-2000');
  const tabsFL = await page.$$eval(`${PB} .vl-tabs button`, b => b.map(x => x.textContent));
  ok(JSON.stringify(tabsFL) === JSON.stringify(['Majority', 'Plurality', 'Summary']), 'Florida tabs ' + tabsFL);
  await tab(PB, 'Plurality');
  await page.click(`${PB} button:has-text("Show solution")`);
  ok(/George W\. Bush with 2,912,790/.test(await page.textContent(`${PB} .vl-sol`)), 'Florida plurality solution');

  // ---- Withdraw D in Table 7.3.10 ----
  const IIA = '#votelab-iia';
  await page.click(`${IIA} button:has-text("Show solution")`);
  ok(/Winner by pairwise comparisons: C\./.test(await page.textContent(`${IIA} .vl-sol`)), 'IIA winner C');
  await page.click(`${IIA} .vl-legend button:has-text("D")`);
  ok(/Withdrawn: D/.test(await page.textContent(`${IIA} .vl-q`)), 'withdraw note');
  // reveal state is cleared by the change; reveal again
  const btnTxt = await page.textContent(`${IIA} .vl-actions button:nth-child(2)`);
  if (/Show/.test(btnTxt)) await page.click(`${IIA} .vl-actions button:nth-child(2)`);
  ok(/Winner by pairwise comparisons: A\./.test(await page.textContent(`${IIA} .vl-sol`)), 'IIA after withdrawing D: A');
  await tab(IIA, 'Summary');
  const sumTxt = await page.textContent(`${IIA} .vl-panel`);
  ok(/Everyone running/.test(sumTxt) && /After withdrawal/.test(sumTxt), 'summary compares before/after withdrawal');
  // cannot withdraw below two candidates
  for (const c of ['A', 'B', 'C', 'E']) await page.click(`${IIA} .vl-legend button:has-text("${c}")`);
  const outN = await page.$$eval(`${IIA} .vl-legend .vl-out`, e => e.length);
  ok(outN === 3, 'at most C-2 withdrawn (got ' + outN + ')');

  // ---- Raise C in column 4 (Activity 7.3.21) ----
  const IRV = '#votelab-irv';
  await page.selectOption(`${IRV} .vl-box select >> nth=0`, '2');
  await page.selectOption(`${IRV} .vl-box select >> nth=2`, '3');
  await page.fill(`${IRV} .vl-box input`, '3');
  await page.click(`${IRV} .vl-box button:has-text("Apply")`);
  const monoTxt = await page.textContent(`${IRV} .vl-box >> nth=1`);
  ok(/C lost by gaining support/.test(monoTxt), 'IRV monotonicity flag: ' + monoTxt.slice(0, 160));
  const lastCol = await page.$$eval(`${IRV} table.vl-sched tbody tr`, trs => trs.map(tr => tr.children[4].textContent));
  ok(lastCol.join('') === 'CAB', 'raised ballot is C A B');

  // ---- IRV order answer check (Table 7.3.18): C, A, B ----
  await page.click(`${IRV} button:has-text("Reset")`);
  await page.selectOption(`${IRV} [data-key="irv.o0"]`, '2');
  await page.selectOption(`${IRV} [data-key="irv.o1"]`, '0');
  await page.selectOption(`${IRV} [data-key="irv.o2"]`, '1');
  await page.click(`${IRV} button:has-text("Check my answers")`);
  ok(/All correct/.test(await msg(IRV)), 'IRV order correct');
  await page.selectOption(`${IRV} [data-key="irv.o1"]`, '1');
  await page.selectOption(`${IRV} [data-key="irv.o2"]`, '0');
  await page.click(`${IRV} button:has-text("Check my answers")`);
  ok(/1 of 3 correct/.test(await msg(IRV)), 'IRV wrong order flagged: ' + await msg(IRV));

  // ---- Minneapolis downward paradox via raise ----
  await page.selectOption(`${IRV} select.vl-preset`, 'minneapolis-ward2-2021');
  await page.selectOption(`${IRV} .vl-box select >> nth=0`, '0');   // Gordon
  await page.selectOption(`${IRV} .vl-box select >> nth=2`, '3');   // column 4: Arab > Gordon > Worlobah (908)
  await page.fill(`${IRV} .vl-box input`, '80');
  await page.click(`${IRV} .vl-box button:has-text("Apply")`);
  const dTxt = await page.textContent(`${IRV} .vl-box >> nth=1`);
  ok(/Yusra Arab won by losing support/.test(dTxt), 'downward paradox flagged');

  // ---- Alaska explore mode: summary ----
  const AK = '#votelab-alaska';
  await tab(AK, 'Summary');
  const ak = await page.textContent(`${AK} .vl-panel`);
  ok(/Condorcet winner: Nick Begich/.test(ak), 'AK Condorcet winner shown');
  ok(/Instant runoffMary Peltolamisses the Condorcet winner/.test(ak.replace(/\s+/g, '')) || /Instant runoff\s*Mary Peltola/.test(ak), 'AK IRV row');
  // Alaska raise: 5,164 Palin-only ballots put Peltola on top
  await page.selectOption(`${AK} .vl-box select >> nth=0`, '2');
  await page.selectOption(`${AK} .vl-box select >> nth=1`, 'top');
  await page.selectOption(`${AK} .vl-box select >> nth=2`, '3');
  await page.fill(`${AK} .vl-box input`, '5164');
  await page.click(`${AK} .vl-box button:has-text("Apply")`);
  const akm = await page.textContent(`${AK} .vl-box >> nth=1`);
  ok(/Mary Peltola lost by gaining support/.test(akm), 'Alaska monotonicity paradox reproduced');

  // ---- Practice: random election and new random ----
  const PR = '#votelab-practice';
  const sched1 = await page.textContent(`${PR} table.vl-sched`);
  await page.click(`${PR} button:has-text("New random election")`);
  const sched2 = await page.textContent(`${PR} table.vl-sched`);
  ok(sched1 !== sched2, 'new random election differs');
  const practiceOpts = await page.$$eval(`${PR} select.vl-preset option`, o => o.length).catch(() => 0);
  ok(practiceOpts === 0, 'practice instance has no preset menu');

  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));

  // ---- Phone width: no horizontal page overflow, instances fit ----
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(150);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 0, 'no horizontal overflow at 360px (' + over + ')');
  const tooSmall = await page.$$eval('.vl input, .vl select', els => els.filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length);
  ok(tooSmall === 0, 'inputs >= 16px (iOS zoom)');

  // ---- Iframe self-resize ----
  const fpage = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await fpage.goto('http://127.0.0.1:8765/tests/parent.html');
  await fpage.waitForTimeout(600);
  const fh = await fpage.$eval('#f', f => f.getBoundingClientRect().height);
  ok(fh > 500, 'iframe grew to fit the widget (' + fh + 'px)');

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
