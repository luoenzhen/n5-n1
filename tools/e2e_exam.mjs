// Placement and level tests in Chromium. usage: node e2e_exam.mjs <level|place|looks|papers> <shot dir>
import { createRequire } from 'node:module';
import assert from 'node:assert';
const { chromium } = createRequire('/')('playwright');
const [, , which, dir] = process.argv, U = process.env.APP || 'http://localhost:8123/index.html';
const b = await chromium.launch(), errs = [];
let last;
process.on('uncaughtException', async e => { console.log(String(e.stack).slice(0, 900)); await last?.screenshot({ path: `${dir}/xfail-${which}.png` }).catch(() => {}); process.exit(1); });
async function page(opt = {}, prefs = {}) {
  const c = await b.newContext({ locale: 'zh-CN', viewport: { width: 1100, height: 820 }, ...opt }), p = await c.newPage();
  p.setDefaultTimeout(6000); last = p;
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  const docs = { prefs: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [k, [v, 1]])) };
  await p.addInitScript(t => { if (!localStorage.getItem('jp-progress-1')) localStorage.setItem('jp-progress-1', t); }, JSON.stringify({ docs, dirty: {} }));
  return p;
}
const exam = p => p.evaluate(() => JSON.parse(localStorage.getItem('jp-exam-1')));
const saved = p => p.evaluate(() => { dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('jp-progress-1')).docs; });
async function answer(p, right) {
  const x = await exam(p), q = x.qs[x.at];
  assert.equal(await p.locator('.opt').count(), 4);
  await p.locator('.opt').nth(right ? q.r : (q.r + 1) % 4).click();
  await p.click('[data-act=xnext]');
  return q;
}
if (which === 'level') {
  const p = await page({}, { kanaSkip: true });
  await p.goto(U + '#tests'); await p.locator('[data-act=xlevelgo]').first().click(); await p.waitForSelector('.opt');
  let x = await exam(p);
  const count = k => x.qs.filter(q => q.sec === k).length;
  assert.deepEqual([x.qs.length, count('vocab'), count('grammar'), count('reading'), count('listening')], [30, 10, 10, 5, 5]);
  for (let i = 0; i < 12; i++) await answer(p, true);
  await p.click('[data-act=xback]'); assert.equal(await p.locator('.opt[aria-pressed=true]').count(), 1); await p.click('[data-act=xnext]');
  await p.keyboard.press('Escape'); await p.waitForSelector('text=还没做完'); await p.reload(); await p.click('[data-act=xresume]');
  assert.equal((await exam(p)).at, 12);
  for (let i = 12; i < 30; i++) {
    if (i === 20) await p.screenshot({ path: dir + '/x-reading.png' });
    if (i === 25) { await p.waitForSelector('.listen'); await p.screenshot({ path: dir + '/x-listen.png' }); }
    await answer(p, i % 6 !== 0);
  }
  await p.waitForSelector('text=N5 通过了'); await p.screenshot({ path: dir + '/x-pass.png', fullPage: true });
  assert.equal(await exam(p), null);
  let d = await saved(p); let r = Object.values(d.tests)[0]; assert.deepEqual(r.slice(0, 3), [0, 27, 30]); assert.equal(r[8], 1);
  await p.click('[data-act=xlevel]'); await p.waitForSelector('.counts'); d = await saved(p); assert.equal(d.prefs.level[0], 1);
  // fail: all wrong, then send the misses to review
  await p.goto(U + '#tests'); await p.waitForSelector('text=已通过'); await p.locator('[data-act=xlevelgo]').nth(4).click(); await p.waitForSelector('.opt');
  await p.click('[data-act=xnext]'); for (let i = 1; i < 30; i++) await answer(p, false);
  await p.waitForSelector('.toast:not([hidden])'); assert.equal((await exam(p)).at, 0); await answer(p, false);
  for (let i = 1; i < 30; i++) await p.click('[data-act=xnext]');
  await p.waitForSelector('text=N1 还差一点'); const t = await p.textContent('[data-act=xadd]'), n = +t.match(/\d+/)[0]; assert(n >= 6 && n <= 7, t);
  await p.click('[data-act=xadd]'); d = await saved(p); const got = Object.keys(d).filter(k => /^[sg]\d/.test(k)).flatMap(k => Object.values(d[k])); assert.equal(got.length, n); assert(got.every(c => c[0] === 0));
  await p.click('[data-act=xleave]'); await p.waitForSelector('text=记录');
}
if (which === 'place') {
  const p = await page(); await p.goto(U); await p.click('text=学过一些，先测水平'); await p.click('text=开始定级'); await p.waitForSelector('.opt'); await p.screenshot({ path: dir + '/x-place.png' });
  for (let i = 0; i < 8; i++) await answer(p, true);
  for (let i = 0; i < 10; i++) { await p.waitForSelector('.opt'); await answer(p, i > 2); }
  for (let i = 0; i < 10; i++) { await p.waitForSelector('.opt'); if (i < 5) await answer(p, true); else await p.click('[data-act=xskip]'); }
  await p.waitForSelector('text=建议从 N4 开始'); await p.screenshot({ path: dir + '/x-placed.png', fullPage: true });
  await p.click('text=从 N4 开始学'); await p.waitForSelector('.counts'); const d = await saved(p); assert.equal(d.prefs.level[0], 1); assert.equal(d.prefs.kanaSkip[0], true);
  const q = await page(); await q.goto(U + '#tests'); await q.click('text=开始定级'); await q.waitForSelector('.opt'); for (let i = 0; i < 8; i++) await q.click('[data-act=xskip]'); await q.waitForSelector('h1:has-text("从五十音开始")');
}
if (which === 'papers') { // every level builds, options are distinct, and every recording decodes
  const p = await page({}, { kanaSkip: true, auto: false });
  for (let l = 0; l < 5; l++) for (let k = 0; k < 4; k++) {
    await p.goto(U + '#tests'); await p.reload(); await p.locator('[data-act=xlevelgo]').nth(l).click(); await p.waitForSelector('.opt');
    const x = await exam(p); assert.equal(x.qs.length, 30);
    for (const q of x.qs) { assert.equal(new Set(q.o).size, 4, JSON.stringify(q.o)); assert(q.r >= 0 && q.why); }
    if (!k) {
      const s = await p.evaluate(async qs => { const o = AudioBufferSourceNode.prototype.start, d = []; AudioBufferSourceNode.prototype.start = function () { d.push(this.buffer.duration); return o.call(this); }; const A = await import(new URL('js/audio.js', location.href)); for (const q of qs) await A.playPart(...q.a); AudioBufferSourceNode.prototype.start = o; return d; }, x.qs.filter(q => q.a));
      console.log('N' + (5 - l), 'listening seconds', s.map(v => v.toFixed(0)).join()); assert.equal(s.length, 5); assert(s.every(v => v > 2 && v < 90));
    }
    await p.keyboard.press('Escape'); await p.click('[data-act=xdrop]');
  }
}
if (which === 'looks') {
  for (const [n, o] of Object.entries({ phone: { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true }, small: { viewport: { width: 320, height: 640 } }, dark: { colorScheme: 'dark', viewport: { width: 720, height: 900 } } })) {
    const p = await page(o, { kanaSkip: true, auto: false }), wide = async w => { const x = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 0) errs.push(`${n} ${w} overflows by ${x}`); };
    await p.goto(U + '#tests'); await p.waitForSelector('.xrow'); await wide('tests'); await p.screenshot({ path: `${dir}/${n}-tests.png`, fullPage: true });
    await p.locator('[data-act=xlevelgo]').nth(1).click(); await p.waitForSelector('.opt');
    for (let i = 0; i < 30; i++) { await wide('question ' + i); if ([0, 4, 20, 25].includes(i)) await p.screenshot({ path: `${dir}/${n}-x${i}.png` }); await answer(p, i % 2); }
    await p.waitForSelector('.wrongs'); await wide('result'); await p.screenshot({ path: `${dir}/${n}-xresult.png`, fullPage: true });
    await p.goto(U + '#progress'); await wide('progress');
  }
}
await b.close();
console.log(which, errs.length ? errs : 'no errors');
process.exit(errs.length ? 1 : 0);
