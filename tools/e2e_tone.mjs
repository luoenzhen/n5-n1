// Pitch accent line and its explanation. usage: node e2e_tone.mjs [shot dir]
import { createRequire } from 'node:module'; import assert from 'node:assert';
const { chromium } = createRequire('/')('playwright'), dir = process.argv[2], U = process.env.APP || 'http://localhost:8123/index.html', b = await chromium.launch(), errs = [];
const open = async (vp, scheme) => { const p = await (await b.newContext({ viewport: vp, colorScheme: scheme || 'light' })).newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => errs.push(String(e))); await p.addInitScript(() => { localStorage.setItem('jp-progress-1', JSON.stringify({ docs: { prefs: { kanaSkip: [true, 1], npd: [5, 1], gpd: [0, 1] } }, dirty: {} })); window._n = 0; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function () { _n++; return o.call(this); }; }); return p; };
const p = await open({ width: 390, height: 760 });
// [search, low/high, type]: one of each kind, a one-sound word, two accents, a long word
for (const [w, k, hl, kind] of [['選ぶ', 'えらぶ', '低高低', '中高型'], ['猫', 'ねこ', '高低', '头高型'], ['桜', 'さくら', '低高高', '平板型'], ['妹', 'いもうと', '低高高高', '尾高型'], ['卵', 'たまご', '低高低', '中高型'], ['木', 'き', '高', '头高型']]) {
  await p.goto(U + '#words'); await p.waitForSelector('.it'); await p.locator('[data-act=wlv]').nth(5).click(); await p.waitForTimeout(150); await p.fill('#search', w); await p.waitForFunction(x => document.querySelector('.it .w')?.textContent === x, w); await p.locator('.it').first().click(); await p.waitForSelector('#dlg .pitch');
  assert.equal(await p.locator('#dlg .contour').first().textContent(), k); assert((await p.textContent('#dlg .tonecap')).startsWith(hl), w + (await p.textContent('#dlg .tonecap')));
  if (dir && w === '妹') await p.screenshot({ path: dir + '/tone-tail.png' });
  await p.click('#dlg .pitch'); await p.waitForSelector('#tone[open]'); const t = await p.textContent('#tone'); assert(t.includes(hl + '，' + kind), w); assert(!/undefined|NaN/.test(t)); if (w === '卵') assert(t.includes('也有人读 ⓪')); assert.equal(await p.locator('.tt tr.on').count(), 1);
  if (dir && w === '選ぶ') { await p.screenshot({ path: dir + '/tone.png' }); await p.locator('.tone-pairs').evaluate(e => e.scrollIntoView({ block: 'end' })); await p.screenshot({ path: dir + '/tone2.png' }); }
  if (w === '選ぶ') { for (const i of [0, 3, 14]) { const n = await p.evaluate(() => _n); await p.locator('[data-act=tsay]').nth(i).click(); await p.waitForFunction(v => _n > v, n); } }
  await p.keyboard.press('Escape'); await p.waitForTimeout(60); assert(await p.locator('#dlg[open]').count()); assert.equal(await p.locator('#tone[open]').count(), 0); if (dir && w === '選ぶ') await p.screenshot({ path: dir + '/tone-card.png' }); await p.click('[data-act=shut]');
}
// inside a lesson: Escape closes the explanation, not the lesson
await p.goto(U + '#today'); await p.click('[data-act=start]'); await p.waitForSelector('.lesson .pitch'); if (dir) await p.screenshot({ path: dir + '/tone-lesson.png' }); await p.click('.lesson .pitch'); await p.waitForSelector('#tone[open]'); await p.keyboard.press('Escape'); await p.waitForTimeout(80); assert(await p.locator('.lesson .pitch').count(), 'lesson closed');
await b.close(); console.log('tone', errs.length ? errs : 'no errors'); process.exit(errs.length ? 1 : 0);
