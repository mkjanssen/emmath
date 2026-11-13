// Browser tests for the two-candidate lab. Run: node tests/two-cand.ui.test.js (needs the test server on :8765 for the iframe check)
const { chromium } = require('playwright');
const path = require('path');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', 'two-cand-lab.html'));
  await page.waitForTimeout(200);
  ok((await page.$$('.tc')).length === 3, 'three instances');

  // ---- Toby ----
  const TB = '#twocand-toby';
  ok(/Winner: Andy/.test(await page.textContent(`${TB} .tc-result`)), 'Toby starts at A M M -> Andy');
  await page.click(`${TB} button:has-text("Show answers")`);
  const outs = await page.$$eval(`${TB} [data-out]`, e => e.map(x => x.querySelector('.tc-verdict').textContent));
  ok(JSON.stringify(outs) === JSON.stringify(['✗ Not satisfied', '✗ Not satisfied', '✗ Not satisfied', 'Not determined yet']), 'Toby verdicts ' + outs);
  ok(/If Pam switches to Andy/.test(await page.textContent(`${TB} [data-out="monotone"]`)), 'Toby monotone counterexample names Pam');
  // "After" loads the profile into the ballots
  await page.click(`${TB} [data-out="monotone"] button:has-text("After")`);
  const votes = await page.$$eval(`${TB} .tc-vote`, b => b.map(x => x.textContent).join(''));
  ok(votes === 'AAM', 'After button loads A A M (' + votes + ')');
  ok(/Winner: Michael/.test(await page.textContent(`${TB} .tc-result`)), 'A A M -> Michael');
  // Fill the table as majority rule
  await page.click(`${TB} button:has-text("Clear table")`);
  const rows = await page.$$(`${TB} table.tc-table tbody tr`);
  for (let r = 0; r < rows.length; r++) {
    const cells = await page.$$eval(`${TB} table.tc-table tbody tr:nth-child(${r + 1}) td`, t => t.slice(0, 3).map(x => x.textContent));
    const m = cells.filter(c => c === 'M').length;
    const clicks = m >= 2 ? 2 : 1;          // ? -> A (1 click) or ? -> A -> M (2 clicks)
    for (let k = 0; k < clicks; k++) await page.click(`${TB} table.tc-table tbody tr:nth-child(${r + 1}) button.tc-cell`);
  }
  await page.click(`${TB} button:has-text("Show answers")`);
  ok(/exactly the same results as majority rule/.test(await page.textContent(`${TB} .tc-box`)), 'completed table recognized as majority rule');
  ok(/8 of 8 rows filled/.test(await page.textContent(TB)), 'row count');

  // ---- Systems: minority, predictions ----
  const SY = '#twocand-systems';
  await page.selectOption(`${SY} select`, 'minority');
  for (const [k, v] of [['anonymous', 'yes'], ['neutral', 'yes'], ['monotone', 'no'], ['decisive', 'yes']]) await page.click(`${SY} [data-crit="${k}"][data-val="${v}"]`);
  await page.click(`${SY} button:has-text("Check my predictions")`);
  ok(/4 of 4 predictions right/.test(await page.textContent(`${SY} .tc-msg`)), 'minority predictions all right: ' + await page.textContent(`${SY} .tc-msg`));
  await page.click(`${SY} [data-crit="monotone"][data-val="yes"]`);
  await page.click(`${SY} button:has-text("Check my predictions")`);
  ok(/3 of 4 predictions right/.test(await page.textContent(`${SY} .tc-msg`)), 'one wrong prediction');
  // dictatorship with voter 3
  await page.selectOption(`${SY} select >> nth=0`, 'dictator');
  await page.selectOption(`${SY} select >> nth=1`, '2');
  ok((await page.textContent(`${SY} .tc-voters`)).includes('DICTATOR'), 'dictator badge');
  await page.click(`${SY} .tc-voter:nth-child(3) .tc-vote`);
  ok(/Winner: Stanley/.test(await page.textContent(`${SY} .tc-result`)), 'dictator decides');
  // voters +/-
  await page.click(`${SY} button[aria-label="More voters"]`);
  ok((await page.$$(`${SY} .tc-voter`)).length === 6, 'six voters after +');
  await page.selectOption(`${SY} select >> nth=0`, 'majority');
  await page.click(`${SY} button:has-text("Show answers")`);
  ok(/✗ Not satisfied/.test(await page.textContent(`${SY} [data-out="decisive"]`)), 'majority with 6 voters can tie');

  // ---- Real-world rules ----
  const RL = '#twocand-real';
  ok((await page.$$(`${RL} .tc-district`)).length === 3, 'three districts');
  await page.selectOption(`${RL} select`, 'weighted');
  await page.click(`${RL} button:has-text("Show answers")`);
  ok(/dictatorship with Voter 1 as dictator/.test(await page.textContent(`${RL} .tc-box`)), 'weighted default = dictatorship');
  await page.fill(`${RL} input.tc-w >> nth=0`, '1');
  await page.press(`${RL} input.tc-w >> nth=0`, 'Enter');
  await page.click(`${RL} button:has-text("Show answers")`);
  ok(/exactly the same results as majority rule/.test(await page.textContent(`${RL} .tc-box`)), 'equal weights = majority rule');
  await page.selectOption(`${RL} select`, 'supermajority');
  await page.click(`${RL} button:has-text("Show answers")`);
  ok(/✗ Not satisfied/.test(await page.textContent(`${RL} [data-out="neutral"]`)), 'supermajority not neutral');

  ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));

  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 0, 'no overflow at 360px');
  ok(await page.$$eval('.tc input, .tc select', els => els.every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)), 'inputs >= 16px');

  const fpage = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await fpage.goto('http://127.0.0.1:8765/tests/parent.html');
  await fpage.waitForTimeout(600);
  const gh = await fpage.$eval('#g', f => f.getBoundingClientRect().height);
  ok(gh > 600, 'two-cand iframe grew to fit (' + gh + 'px)');

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
