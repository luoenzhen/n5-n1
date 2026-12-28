// Ten mobile checks. usage: node mobile_audit.mjs <round 1-10> [shot dir]   (APP=url to test another address)
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const round = +process.argv[2], dir = process.argv[3], U = process.env.APP || 'http://localhost:8123/index.html';
const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 1, locale: 'zh-CN' };
const ROUNDS = {
  1: ['small phone 320x568', { viewport: { width: 320, height: 568 } }],
  2: ['iPhone 390x664', { viewport: { width: 390, height: 664 } }],
  3: ['Android 360x640', { viewport: { width: 360, height: 640 } }],
  4: ['large phone 430x932', { viewport: { width: 430, height: 932 } }],
  5: ['landscape 667x375', { viewport: { width: 667, height: 375 } }],
  6: ['dark mode 390x664', { viewport: { width: 390, height: 664 }, colorScheme: 'dark' }],
  7: ['large text (130%) 375x667', { viewport: { width: 375, height: 667 } }],
  8: ['keyboard open 375x330', { viewport: { width: 375, height: 330 } }],
  9: ['folded 280x653 and tablet 768x1024', { viewport: { width: 280, height: 653 } }],
  10: ['journey: slow phone, touch, back button, rotation', { viewport: { width: 390, height: 664 } }],
};
const [name, opt] = ROUNDS[round], found = new Map(), b = await chromium.launch();
const report = (screen, text) => { const k = text; if (!found.has(k)) found.set(k, []); found.get(k).push(screen); };
const now = Math.floor(Date.now() / 1000);
async function page(cards = [], prefs = {}, o = opt) {
  const p = await (await b.newContext({ ...touch, ...o })).newPage(), docs = { prefs: {} };
  p.setDefaultTimeout(8000); p.on('pageerror', e => report('any', 'script error: ' + e));
  for (const [id, c] of cards) (docs[typeof id === 'number' ? 's' + Math.floor(id / 100) : /^g\d/.test(id) ? 'g' + Math.floor(id.slice(1) / 100) : 'kana'] ||= {})[id] = c;
  for (const [k, v] of Object.entries(prefs)) docs.prefs[k] = [v, 1];
  await p.addInitScript(t => localStorage.getItem('jp-progress-1') || localStorage.setItem('jp-progress-1', t), JSON.stringify({ docs, dirty: {} }));
  return p;
}
// runs in the page: everything a finger or eye would trip over
const inspect = () => {
  const out = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > .05; };
  const label = e => `<${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}> "${(e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 16)}"`;
  const dlg = document.querySelector('#tone[open]') || document.querySelector('dialog[open]'), root = dlg || document.body, W = innerWidth, H = innerHeight;
  if (document.documentElement.scrollWidth > W + 1) out.push(`page scrolls sideways by ${document.documentElement.scrollWidth - W}px`);
  const all = [...root.querySelectorAll('*')].filter(e => !e.closest('svg') && vis(e));
  const parse = c => { const m = c.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0]; return /srgb/.test(c) ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ground = e => { for (let x = e; x; x = x.parentElement) { const c = parse(getComputedStyle(x).backgroundColor); if (c[3] > .9) return c; } return [255, 255, 255, 1]; };
  for (const e of all) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), own = [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
    if ((r.right > W + 1 || r.left < -1) && !e.closest('.scroll') && s.position !== 'fixed') out.push(`runs off the side: ${label(e)}`);
    if (own) {
      const px = parseFloat(s.fontSize);
      if (px < 13 && !e.closest('rt,rp')) out.push(`text ${px}px: ${label(e)}`);
      if (e.closest('rt') && px < 9) out.push(`furigana under 9px (${px.toFixed(1)}px) in ${e.closest('ruby').parentElement.closest('[class]')?.className || 'text'}`);
      if (e.scrollWidth > e.clientWidth + 2 && s.overflowX !== 'visible' && s.display !== 'inline') out.push(`text cut off: ${label(e)}`);
      if (!e.closest(':disabled,.over,[aria-hidden=true]')) { const a = lum(parse(s.color)), g = lum(ground(e)), k = (Math.max(a, g) + .05) / (Math.min(a, g) + .05), big = px >= 24 || px >= 18.6 && +s.fontWeight >= 700; if (k < (big ? 3 : 4.5)) out.push(`contrast ${k.toFixed(1)}: ${label(e)}`); }
      // words broken in the middle of a button
      const range = document.createRange(); range.selectNodeContents([...e.childNodes].find(n => n.nodeType === 3 && n.data.trim()));
      if (e.matches('nav a,.btn,.seg button,.rates button') && new Set([...range.getClientRects()].map(x => Math.round(x.top))).size > 1) out.push(`label wraps: ${label(e)}`);
    }
    if (e.matches('input,select,textarea') && parseFloat(s.fontSize) < 16) out.push(`field under 16px makes iPhone zoom: ${label(e)}`);
    if (e.matches('button,a,select,input,summary,textarea') && !e.disabled) {
      const inText = (e.tagName === 'A' && e.closest('p')) || e.matches('.tok');
      if (!inText && !e.closest('.cal,.cols') && /* chart marks: the same numbers are in the table below */ (r.height < 43.5 || r.width < 32) && !e.matches('[type=file]')) out.push(`tap target ${Math.round(r.width)}x${Math.round(r.height)}: ${label(e)}`);
    }
  }
  // the main button must be on screen, uncovered
  const main = document.querySelector('.act .o:not(:disabled), .act .main');
  if (main && !dlg) { const r = main.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (r.bottom > H + 1 || !main.contains(hit)) out.push(`main button hidden or covered: ${label(main)}`); }
  const opts = [...document.querySelectorAll('.stage > .opts:not(.over) .opt')]; // unanswered question
  const tall = opts.reduce((h, o) => h + o.getBoundingClientRect().height, 0) > H * .42; // long sentences as answers have to scroll on a small phone
  if (opts.length && !tall && !document.querySelector('.passage')) { const bar = document.querySelector('.act').getBoundingClientRect().top, seen = opts.filter(o => o.getBoundingClientRect().bottom <= bar + 1).length; if (seen < Math.min(4, H < 480 || W < 330 ? 3 : 4)) out.push(`only ${seen} of ${opts.length} answers visible without scrolling`); }
  const bar = document.querySelector('.act'); if (bar && bar.getBoundingClientRect().height > H * .42) out.push(`bottom bar takes ${Math.round(bar.getBoundingClientRect().height / H * 100)}% of the screen`);
  if (dlg) { const x = dlg.querySelector('[data-act=shut],[data-act=tshut]')?.getBoundingClientRect(); if (!x || x.bottom > H + 1 || x.top < 0) out.push('detail window: close button is not on screen when it opens'); }
  const head = document.querySelector('.top'), nav = document.querySelector('nav'); if (head && vis(head) && !dlg) { const h = head.getBoundingClientRect().height + (getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().height : 0); if (h > H * .3) out.push(`header and tabs take ${Math.round(h / H * 100)}% of the screen`); }
  return [...new Set(out)];
};
async function look(p, screen) {
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(120);
  if (round === 7) await p.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (!e.dataset.z && !e.closest('svg')) { e.dataset.z = getComputedStyle(e).fontSize; } for (const e of document.querySelectorAll('[data-z]')) e.style.fontSize = parseFloat(e.dataset.z) * 1.3 + 'px'; });
  for (const t of await p.evaluate(inspect)) if (!(round === 7 && /contrast|text \d/.test(t))) report(screen, t);
  if (dir) await p.screenshot({ path: `${dir}/m${round}-${screen}.png` });
}
const cards = []; for (let i = 0; i < 140; i++) cards.push([i, [i % 10, now + 9e4 * (1 + i % 6), now - 9e4, 3, i % 4, 1]]); for (let i = 0; i < 30; i++) cards.push(['g' + i, [i % 10, now + 9e4, now - 9e4, 3, i % 4, 1]]);
const go = async (p, h) => { await p.goto(U + '#' + h); await p.waitForSelector(h === 'words' || h === 'grammar' ? '.it' : 'h1'); };

async function pages() {
  const f = await page(); await go(f, 'today'); await look(f, 'first-day');
  const p = await page(cards, { kanaSkip: true });
  for (const h of ['today', 'words', 'grammar', 'tests', 'progress', 'prefs']) { await go(p, h); await look(p, h); }
  await go(p, 'words'); await p.locator('.it').nth(3).tap(); await p.waitForSelector('dialog[open]'); await look(p, 'word-detail'); await p.locator('#dlg .pitch').tap(); await p.waitForSelector('#tone[open]'); await look(p, 'tone'); await p.locator('[data-act=tshut]').tap(); await p.locator('[data-act=shut]').tap();
  await go(p, 'words'); await p.locator('[data-act=wlv][data-v="5"]').tap(); await p.waitForSelector('#theme'); await p.waitForSelector('.it'); await look(p, 'advanced'); await p.selectOption('#theme', '惯用句与谚语'); await p.locator('.it', { hasText: '虎穴' }).tap(); await p.waitForSelector('dialog[open]'); await look(p, 'proverb'); await p.locator('[data-act=shut]').tap(); await p.locator('[data-act=wlearn]').tap(); await p.waitForSelector('.sign .word'); await look(p, 'advanced-learn'); await p.locator('[data-act=quit]').tap(); await p.locator('[data-act=wlv][data-v="0"]').tap(); await p.waitForSelector('.it');
  await go(p, 'grammar'); await p.locator('[data-act=wlv][data-v="5"]').tap(); await p.waitForSelector('#theme'); await p.waitForSelector('.it'); await look(p, 'advanced-grammar'); await p.locator('.it').nth(6).tap(); await p.waitForSelector('dialog[open]'); await look(p, 'advanced-grammar-detail'); await p.locator('[data-act=shut]').tap(); await p.locator('[data-act=wlv][data-v="0"]').tap(); await p.waitForSelector('.it');
  await go(p, 'read-after'); await p.waitForSelector('.exam'); await look(p, 'after-n1'); await go(p, 'read-b2'); await p.waitForSelector('.ln'); await look(p, 'pro-talk'); await go(p, 'read-z4'); await p.waitForSelector('.rq'); await look(p, 'pro-set'); await p.locator('.opt').first().tap(); await look(p, 'pro-set-answer'); await go(p, 'read-w4'); await p.waitForSelector('.task'); await p.locator('[data-act=wshow]').first().tap(); await look(p, 'pro-write');
  await go(p, 'hard'); await p.waitForSelector('.it.rd'); await look(p, 'hard'); for (const i of [0, 23, 34, 47]) { await go(p, 'hard-' + i); await p.waitForSelector('.cmp'); await look(p, 'hard-' + i); for (let n = 0; n < 3; n++) await p.locator('.rq').nth(n).locator('.opt').first().tap(); await look(p, 'hard-done-' + i); }
  await go(p, 'grammar'); await p.locator('.it').nth(5).tap(); await p.waitForSelector('dialog[open]'); await look(p, 'grammar-detail'); await p.locator('[data-act=shut]').tap();
  await go(p, 'kana'); await p.waitForSelector('.kcell'); await look(p, 'kana');
  for (const k of ['あ', 'む', 'ん', 'ぽ', 'りょ']) { // tapping any kana shows it where the learner is looking
    const c = p.locator(`.kcell[data-k="${k}"]`); await c.scrollIntoViewIfNeeded(); await c.tap(); await p.waitForSelector('.kside .draw .s'); await p.waitForTimeout(450);
    const s = await p.evaluate(k => { const r = e => e.getBoundingClientRect(), c = r(document.querySelector(`.kcell[data-k="${k}"]`)), d = r(document.querySelector('.kside .draw')), b = r(document.querySelector('.kside .play')), hit = (x, sel) => !!document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)?.closest(sel); return { cell: hit(c, '.kcell'), drawing: hit(d, '.kside'), play: hit(b, '.play'), nav: r(document.querySelector('nav a')).bottom < 0 || hit(r(document.querySelector('nav a')), 'nav') }; }, k);
    for (const [n, ok] of Object.entries(s)) if (!ok) report('kana-' + k, `${n} is hidden after the tap`);
  }
  await look(p, 'kana-open'); if (await p.locator('.kshut').isVisible()) { await p.locator('.kshut').tap(); if (await p.locator('.kside').isVisible()) report('kana', 'panel does not close'); }
  for (const t of ['talk', 'phrase', 'school', 'lit', 'song', 'pro']) { await p.goto(U + '#read'); await p.locator(`[data-v=${t}]`).tap(); await p.waitForSelector('.it.rd'); await look(p, 'read-' + t); }
  await p.goto(U + '#read-lyric'); await p.fill('#ltitle', 'テスト'); await p.fill('#ltext', '青い空の下で君と歩いた\n新しい朝が来るまで手紙を書いた'); await p.locator('[data-act=lgo]').tap(); await p.waitForSelector('#rwords .it'); await look(p, 'lyric');
  for (const id of ['q3', 'k2', 'e6', 'r3', 's6', 'm3', 'l6', 'p8']) { await p.goto(U + '#read-' + id); await p.waitForSelector('.ln,.phr,#rwords .it'); if (id === 'e6') await p.waitForSelector('#rwords .it'); await look(p, 'read-' + id); await p.evaluate(() => scrollTo(0, document.body.scrollHeight * .7)); await look(p, 'read-' + id + '-end'); }
}
async function lessons() {
  const k = await page(); await go(k, 'today'); await k.locator('[data-act=start]').tap(); await k.waitForSelector('.sign .draw'); await look(k, 'kana-lesson');
  for (let i = 0; i < 5; i++) { await k.locator('.act .main').tap(); await k.waitForTimeout(60); } await k.waitForSelector('.opt'); await look(k, 'kana-check');
  const w = await page([], { kanaSkip: true, npd: 5, gpd: 0 }); await go(w, 'today'); await w.locator('[data-act=start]').tap(); await w.waitForSelector('.sign .word'); await look(w, 'word-lesson');
  const g = await page([], { kanaSkip: true, npd: 0, gpd: 2 }); await go(g, 'today'); await g.locator('[data-act=start]').tap(); await g.waitForSelector('.gram'); await look(g, 'grammar-lesson');
  for (const [mode, ids, st] of [['choice', [10, 250, 400, 9000, 10400], [0, 1, 2, 3, 1]], ['flip', [9100], [4]], ['type', [10], [6]], ['auto', ['g40', 'g620', 'g141', 'g300', 'g700'], [0, 2, 1, 3, 4]]]) {
    const p = await page(ids.map((id, i) => [id, [st[i], now - 100 + i, now - 9e5, 2, 0, 1]]), { kanaSkip: true, npd: 0, gpd: 0, mode });
    await go(p, 'today'); await p.locator('[data-act=start]').tap();
    for (let i = 0; i < ids.length; i++) {
      await p.waitForSelector('.opt:not(:disabled),#pool,#answer,[data-act=reveal]'); await look(p, `${mode}-${ids[i]}`);
      if (await p.$('#answer')) { await p.fill('#answer', 'ka'); await p.locator('.go').tap(); } else if (await p.$('#pool')) { for (let n; (n = await p.locator('#pool button.tile').count());) await p.locator('#pool button.tile').first().tap(); await look(p, `${mode}-${ids[i]}-filled`); await p.locator('#ok').tap(); }
      else if (await p.$('[data-act=reveal]')) await p.locator('[data-act=reveal]').tap(); else await p.locator('.opt').first().tap();
      await p.waitForSelector('.act [data-act=rate]'); await look(p, `${mode}-${ids[i]}-answer`); await p.locator('.act [data-act=rate]').first().tap(); await p.waitForTimeout(80);
    }
    if (mode === 'choice') { await p.waitForSelector('.end'); await look(p, 'wait-or-end'); }
  }
}
async function exams() {
  const p = await page([], { kanaSkip: true, auto: false }); await go(p, 'tests'); await p.locator('[data-act=xlevelgo]').nth(3).tap();
  for (let i = 0; i < 30; i++) { await p.waitForSelector('.opt'); if ([0, 5, 9, 11, 14, 18, 20, 23, 25, 28].includes(i)) await look(p, 'exam-' + i); await p.locator('.opt').nth(i % 4).tap(); await p.locator('[data-act=xnext]').tap(); }
  await p.waitForSelector('.wrongs'); await look(p, 'exam-result');
}
async function typing() { // only what matters while the keyboard is up
  const inView = (p, sel) => p.locator(sel).evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
  for (const id of [10, 600, 9000]) {
    const p = await page([[id, [6, now - 9, now - 9e5, 2, 0, 1]]], { kanaSkip: true, npd: 0, gpd: 0, mode: 'type' }, { viewport: { width: 375, height: 667 } });
    await go(p, 'today'); await p.locator('[data-act=start]').tap(); await p.waitForSelector('#answer'); await p.setViewportSize({ width: 375, height: 330 }); await p.locator('#answer').tap(); await p.keyboard.type('sensei'); await p.waitForTimeout(250);
    for (const [s, t] of [['#answer', 'typing field'], ['.go', 'confirm button'], ['#live', 'kana preview']]) if (!await inView(p, s)) report('type-' + id, `keyboard open: ${t} is hidden`);
    if (!await p.locator('.sign .word, .sign .ask').first().evaluate(e => { const r = e.getBoundingClientRect(); return r.bottom > 20 && r.top < innerHeight; })) report('type-' + id, 'keyboard open: the question itself is out of view');
    if (dir) await p.screenshot({ path: `${dir}/m8-type-${id}.png` });
    await p.locator('.go').tap(); await p.waitForSelector('.act [data-act=rate]');
  }
  const p = await page([], { kanaSkip: true }); for (const h of ['words', 'grammar']) { await go(p, h); await p.locator('#search').tap(); await p.fill('#search', 'ta'); await p.waitForTimeout(400); if (!await inView(p, '#search')) report(h, 'keyboard open: search field is hidden'); const r = await p.locator('.it').first().boundingBox(); if (!r || r.y > 330 - 40) report(h, 'keyboard open: no search result is visible'); if (dir) await p.screenshot({ path: `${dir}/m8-${h}.png` }); }
}
async function journey() {
  const p = await page([[10, [1, now - 9, now - 9e5, 2, 0, 1]], [250, [0, now - 8, now - 9e5, 2, 0, 1]]], { kanaSkip: true, npd: 5 }), c = await p.context().newCDPSession(p);
  await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8 * 2, uploadThroughput: 7.5e5 / 8 }); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const t = Date.now(); await p.goto(U, { waitUntil: 'commit' }); await p.waitForSelector('[data-act=start]', { timeout: 20000 }); const ready = Date.now() - t; if (ready > 5000) report('today', `slow start on 4G: ${(ready / 1000).toFixed(1)}s before the first button`);
  await p.locator('[data-act=start]').tap(); await p.waitForSelector('.opt', { timeout: 15000 });
  await p.goBack(); await p.waitForTimeout(500); if (!p.url().includes(new URL(U).host)) report('lesson', 'back button leaves the site'); else if (!await p.locator('.hero').count()) report('lesson', 'back button does not return to the start page');
  await p.locator('[data-act=start]').tap(); await p.waitForSelector('.opt'); await p.setViewportSize({ width: 664, height: 390 }); await p.waitForTimeout(200); if (!await p.locator('.opt').count()) report('lesson', 'rotation loses the question'); await p.setViewportSize({ width: 390, height: 664 });
  await p.locator('.opt').first().tap(); await p.waitForSelector('.act [data-act=rate]'); const y = await p.evaluate(() => { scrollTo(0, 400); return scrollY; }); await p.locator('.act [data-act=rate]').first().tap(); await p.waitForTimeout(500); if (await p.evaluate(() => scrollY) > 5) report('lesson', 'next question starts scrolled down');
  await p.reload(); await p.waitForSelector('.hero', { timeout: 15000 }).catch(() => report('lesson', 'reloading during a lesson does not return to the start page'));
  await p.goto(U + '#words'); await p.waitForSelector('.it', { timeout: 15000 }); await p.locator('.it').nth(2).tap(); await p.waitForSelector('dialog[open]'); await p.mouse.click(4, 4); await p.waitForTimeout(150); if (await p.locator('dialog[open]').count()) report('word-detail', 'tapping outside does not close the window');
  const before = Date.now(); await p.fill('#search', 'たべ'); await p.waitForFunction(() => /食べ/.test(document.querySelector('.it')?.innerText || ''), null, { timeout: 6000 }).catch(() => report('words', 'search finds nothing')); if (Date.now() - before > 1500) report('words', `search takes ${Date.now() - before}ms on a slow phone`);
  await p.goto(U + '#tests'); await p.locator('[data-act=xlevelgo]').first().tap(); await p.waitForSelector('.opt', { timeout: 20000 }); await p.locator('.opt').first().tap(); await p.goBack(); await p.waitForTimeout(500); if (!await p.locator('[data-act=xresume]').count()) report('exam', 'back button during a test does not keep it for later');
  const m = await p.evaluate(async () => { const r = await fetch('manifest.json'); return r.ok && !!document.querySelector('link[rel=apple-touch-icon]') && !!document.querySelector('meta[name=theme-color]'); }); if (!m) report('home screen', 'home-screen icon, manifest or browser bar colour is missing');
  console.log(`   first button after ${(ready / 1000).toFixed(1)}s on slow 4G with a slow processor`);
}
const run = async (...f) => { const r = await Promise.allSettled(f.map(x => x())); r.forEach((x, i) => { if (x.status === 'rejected') report(f[i].name, 'stopped: ' + String(x.reason).split('\n')[0]); }); };
if (round === 8) await run(typing); else if (round === 10) await run(journey); else await run(pages, lessons, exams);
if (round === 9) { opt.viewport = { width: 768, height: 1024 }; await run(pages, lessons, exams); }
await b.close();
console.log(`round ${round} (${name}): ${found.size ? found.size + ' issues' : 'clean'}`);
for (const [t, s] of found) console.log(`  - ${t}  [${s.length > 2 ? s[0] + ' +' + (s.length - 1) : s.join(', ')}]`);
process.exit(found.size ? 1 : 0);
