// Screenshot helper: node tests/shot.js <html> <out.png> <width> [selector] [script]
const { chromium } = require('playwright');
(async () => {
  const [file, out, width, sel, script] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +width || 900, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + require('path').resolve(file));
  await page.waitForTimeout(300);
  if (script) { await page.evaluate(script); await page.waitForTimeout(250); }
  const target = sel ? await page.$(sel) : null;
  if (target) await target.screenshot({ path: out }); else await page.screenshot({ path: out, fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(JSON.stringify({ errors, overflow }));
  await browser.close();
})();
