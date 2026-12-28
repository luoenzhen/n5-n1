// Is progress safe, and do stray actions do harm? Two tabs, backup after a reset, damaged or blocked storage, late sounds, keys while loading.
import { createRequire } from 'node:module';
import assert from 'node:assert';
const { chromium } = createRequire('/')('playwright'), U = process.env.APP || 'http://localhost:8124/index.html', b = await chromium.launch(), KEY = 'jp-progress-1', HEAR = new URL('hear.js', import.meta.url).pathname;
const only = process.argv[2]; let failed = 0;
const seed = (cards = {}, prefs = {}) => JSON.stringify({ docs: { prefs: Object.fromEntries(Object.entries({ kanaSkip: true, npd: 5, gpd: 0, auto: false, ...prefs }).map(([k, v]) => [k, [v, 1]])), ...cards }, dirty: {} });
const ctx = async (text, opt = {}) => { const c = await b.newContext({ viewport: { width: 420, height: 800 }, ...opt }); if (text) await c.addInitScript(([k, t]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, t); }, [KEY, text]); return c; };
const tab = async (c, hash = '') => { const p = await c.newPage(); p.errs = []; p.setDefaultTimeout(6000); p.on('pageerror', e => p.errs.push(String(e))); await p.goto(U + hash); await p.waitForSelector('#main h1, #main .loading, .lesson'); return p; };
const docs = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)).docs, KEY), hide = p => p.evaluate(() => dispatchEvent(new Event('pagehide')));
const learn = async (p, n) => { await p.click('[data-act=start]'); for (let i = 0; i < n; i++) { await p.waitForSelector('.act .main'); await p.click('.act .main'); } for (let i = 0; i < n; i++) { await p.waitForSelector('.opt:not(:disabled)'); const k = await p.evaluate(async () => { const w = document.querySelector('[data-ask]').textContent, r = (await (await fetch('data/n5.json')).json()).filter(x => x[1] === w).map(x => [x[2], x[3]]).flat(); return [...document.querySelectorAll('.opt')].findIndex(o => r.includes(o.textContent)); }); await p.locator('.opt').nth(k).click(); await p.click('.act .main'); } };
const T = {
  async 'an old tab does not wipe progress made in another tab'() {
    const c = await ctx(seed()), old = await tab(c), p = await tab(c); await learn(p, 5); await p.waitForTimeout(600); assert.equal(Object.keys((await docs(p)).s0).length, 5);
    await hide(old); assert.equal(Object.keys((await docs(p)).s0 || {}).length, 5, 'words lost after leaving the old tab');
    await old.waitForTimeout(100); assert.match(await old.textContent('.hero'), /10 分钟|刚学的|任务完成/, 'the old tab still shows the old plan');
    await old.evaluate(() => { location.hash = 'prefs'; }); await old.selectOption('#p-npd', '30'); await old.waitForTimeout(600); const d = await docs(p); assert.equal(Object.keys(d.s0).length, 5); assert.equal(d.prefs.npd[0], 30);
  },
  async 'two tabs studying at once keep both results'() {
    const t = Math.floor(Date.now() / 1000), c = await ctx(seed({ s0: { 1: [1, t - 9, t - 9e4, 1, 0, 5], 2: [1, t - 8, t - 9e4, 1, 0, 5] } }, { npd: 0, mode: 'flip' })), a = await tab(c), d = await tab(c);
    for (const p of [a, d]) { await p.click('[data-act=start]'); await p.click('[data-act=reveal]'); await p.click('[data-act=rate][data-g=ok]'); await p.waitForTimeout(700); } await hide(a); await hide(d);
    const r = (await docs(a)).s0; assert.equal(r[1][0], 2); assert.equal(r[2][0], 2, 'the second tab repeated the first card'); const log = Object.values(await docs(a)).flatMap(x => Object.entries(x)).filter(([k]) => /^\d{4}-/.test(k)); assert.equal(log[0][1][2], 2, 'reviews counted');
  },
  async 'a backup made after a reset does not bring the cleared words back'() {
    const t = Math.floor(Date.now() / 1000), c = await ctx(seed({ s0: { 7: [4, t, t, 5, 0, Date.now() - 1e6] } })), p = await tab(c, '#prefs'); await p.click('[data-act=reset]'); await p.click('[data-act=resetYes]'); await p.waitForSelector('.hero'); await learn(p, 1).catch(() => {});
    const text = await p.evaluate(async () => (await import(new URL('js/store.js', location.href))).exportAll()), n = await tab(await ctx(seed()), '#prefs'); await n.fill('#restore', text); await n.click('[data-act=restore]'); await n.evaluate(() => { location.hash = 'progress'; }); await n.waitForSelector('.tiles'); assert(!/学过 1 个/.test(await n.textContent('.hero h1')), 'cleared word came back');
  },
  async 'backup and restore give the same progress'() {
    const t = Math.floor(Date.now() / 1000), s = { s0: { 7: [4, t + 9e4, t, 5, 1, 9] }, g0: { g3: [2, t + 9e4, t, 3, 0, 9] }, kana: { あ: [3, t, t, 3, 0, 9] }, marks: { 7: [1, 9] }, read: { e1: [1, 2, 3, 9] } }, p = await tab(await ctx(seed(s))), text = await p.evaluate(async () => (await import(new URL('js/store.js', location.href))).exportAll());
    const n = await tab(await ctx(seed()), '#prefs'); await n.fill('#restore', text); await n.click('[data-act=restore]'); await n.waitForTimeout(100); await hide(n); const d = await docs(n); for (const [id, x] of Object.entries(s)) for (const k in x) assert.deepEqual(d[id][k].slice(0, -1), x[k].slice(0, -1), id + k);
  },
  async 'damaged storage does not stop the app'() {
    for (const bad of ['{"docs":', '[]', '{"docs":null}', '{"docs":{"s0":null,"kana":5,"prefs":{"level":[99,1],"npd":null}},"dirty":7}', '{"docs":{"s0":{"3":"x","4":[1],"5":[null,null,null,null,null,1]}}}']) {
      const c = await b.newContext({ viewport: { width: 420, height: 800 } }); await c.addInitScript(([k, t]) => { if (!sessionStorage.x) { sessionStorage.x = 1; localStorage.setItem(k, t); localStorage.setItem('jp-lyrics-1', '{"a":1}'); localStorage.setItem('jp-exam-1', '{"qs":5}'); } }, [KEY, bad]);
      const p = await tab(c); for (const h of ['today', 'kana', 'words', 'grammar', 'progress', 'prefs', 'tests', 'read-lyric']) { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(150); assert.deepEqual(p.errs, [], bad + ' ' + h); assert(!/undefined|NaN/.test(await p.textContent('#main')), bad + ' ' + h); } await c.close();
    }
  },
  async 'says so when the browser refuses to save'() {
    const c = await ctx(); await c.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); const p = await tab(c, '#prefs'); await p.selectOption('#p-npd', '30'); await p.waitForTimeout(700); assert.match(await p.textContent('#sync'), /没有保存|无法保存/); assert.deepEqual(p.errs, []);
  },
  async 'keys pressed while a test loads do nothing'() {
    const c = await ctx(seed()), p = await tab(c, '#tests'); await p.click('[data-act=xplace]'); let hold; await p.route(/\/(t5|n5)\.json/, async r => { await new Promise(x => { hold = x; setTimeout(x, 2500); }); await r.continue(); });
    for (let i = 0; i < 8; i++) { await p.waitForSelector('.opt'); const k = await p.evaluate(async i => { const x = JSON.parse(localStorage.getItem('jp-exam-1')); return x.qs[i].r; }, i); await p.locator('.opt').nth(k).click(); await p.click('[data-act=xnext]'); }
    for (const k of ['1', '2', 'p', 'Enter']) await p.keyboard.press(k); await p.waitForTimeout(100); assert.deepEqual(p.errs, []); hold?.(); await p.waitForSelector('.opt', { timeout: 9000 }); assert.equal(await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('jp-exam-1')); return x.qs.slice(0, 8).filter((q, i) => x.ans[i] === q.r).length; }), 8);
  },
  async 'no sound starts after the page has been left'() {
    const c = await ctx(seed({}, { auto: true })); await c.addInitScript({ path: HEAR }); await c.addInitScript(() => { window._got = 0; _hear(() => _got++); }); const p = await c.newPage(); p.setDefaultTimeout(6000); await p.route(/voice\.json|\.mp3/, async r => { await new Promise(x => setTimeout(x, 700)); await r.continue().catch(() => {}); });
    await p.goto(U + '#kana'); await p.locator('.kcell').nth(3).click(); await p.evaluate(() => { location.hash = 'words'; }); await p.waitForTimeout(2600); assert.equal(await p.evaluate(() => _got), 0);
  },
  async 'an unknown page or word does not break anything'() {
    const c = await ctx(seed()), p = await tab(c); for (const h of ['read-zz9', 'read-q999', 'read-p99', 'read-qx', 'xyz', 'lesson', '%E3%81%82', 'read-']) { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(250); assert((await p.textContent('#main')).trim().length > 20, h); } assert.deepEqual(p.errs, []);
  },
  async 'identical word tiles can go in either order'() { const p = await tab(await ctx(seed())); const n = await p.evaluate(async () => { let n = 0; for (const l of [1, 2, 3, 4, 5]) for (const g of await (await fetch(`data/g${l}.json`)).json()) for (const e of g[5]) if (e[2]) { if (e[2].length < 2) n += 1000; if (new Set(e[2]).size < e[2].length) n++; } return n; }); console.log('   sentences with identical tiles:', n); assert(n < 1000); },
};
for (const [name, f] of Object.entries(T)) { if (only && !name.includes(only)) continue; try { await f(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', String(e.message).split('\n').slice(0, 3).join(' ').slice(0, 300)); } }
await b.close(); console.log('data', failed ? failed + ' failed' : 'no errors'); process.exit(failed ? 1 : 0);
