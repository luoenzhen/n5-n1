// Slow and failing connections: leaving while something loads must never draw over the next page. usage: node e2e_slow.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
const { chromium } = createRequire('/')('playwright');
const U = process.env.APP || 'http://localhost:8123/index.html', b = await chromium.launch(), errs = [];
async function page(slow, prefs) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  p.setDefaultTimeout(6000); p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(t => localStorage.getItem('jp-progress-1') || localStorage.setItem('jp-progress-1', t), JSON.stringify({ docs: { prefs: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [k, [v, 1]])) }, dirty: {} }));
  await p.route(slow, async r => { await new Promise(f => setTimeout(f, 700)); await r.continue().catch(() => {}); });
  return p;
}
const settled = async (p, sel, name) => { await p.waitForSelector(sel); await p.waitForTimeout(1300); assert(await p.locator(sel).count(), name + ': page was replaced'); assert(!/没有加载出来/.test(await p.textContent('#main')), name); assert.equal(await p.evaluate(() => document.body.className.includes('study')), false, name); console.log(name, 'ok'); };
await Promise.all([
  (async () => { const p = await page('**/strokes.json', {}); await p.goto(U); await p.click('[data-act=start]'); await p.goto(U + '#words'); await settled(p, '.it', 'leave kana lesson'); })(),
  (async () => { const p = await page('**/data/n4.json', { kanaSkip: true, level: 1 }); await p.goto(U); await p.click('[data-act=start]'); await p.goto(U + '#progress'); await settled(p, '.cal', 'leave word lesson'); })(),
  (async () => { const p = await page('**/data/g5.json', { kanaSkip: true, npd: 0, gpd: 2 }); await p.goto(U); await p.click('[data-act=start]'); await p.goto(U + '#prefs'); await settled(p, '#p-npd', 'leave grammar lesson'); })(),
  (async () => { const p = await page('**/data/t5.json', { kanaSkip: true }); await p.goto(U + '#tests'); await p.locator('[data-act=xlevelgo]').first().click(); await p.goto(U + '#prefs'); await settled(p, '#p-npd', 'leave level test'); await p.goto(U + '#tests'); await p.locator('[data-act=xlevelgo]').first().click(); await p.waitForSelector('.opt'); console.log('test starts again ok'); })(),
  // leave, then start again before the first load has finished
  (async () => { const p = await page('**/strokes.json', {}); await p.goto(U); await p.click('[data-act=start]'); await p.goto(U + '#progress'); await p.goto(U + '#today'); await p.click('[data-act=start]'); await p.waitForSelector('.sign .draw'); console.log('restart while loading ok'); })(),
  // a real failure offers a retry, and the retry shows the same first item
  (async () => {
    const p = await page('**/none', { kanaSkip: true, npd: 5, gpd: 0 }); let down = true;
    await p.route('**/data/n5.json', r => down ? r.abort() : r.continue());
    await p.goto(U); await p.click('[data-act=start]'); await p.waitForSelector('text=内容没有加载出来'); down = false; await p.click('[data-act=retry]');
    await p.waitForSelector('.sign .word'); assert.equal((await p.textContent('.sign .word')).trim(), '一'); console.log('retry after failure ok');
  })(),
]);
await b.close();
console.log('slow', errs.length ? errs : 'no errors'); process.exit(errs.length ? 1 : 0);
