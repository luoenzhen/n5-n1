// Dialogues, phrases, texts and literature. usage: node e2e_read.mjs <talk|text|phrase|audio|all> [shot dir]
import { createRequire } from 'node:module';
import assert from 'node:assert';
import fs from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [, , which, dir] = process.argv, U = process.env.APP || 'http://localhost:8123/index.html', J = n => JSON.parse(fs.readFileSync(new URL(`../data/${n}.json`, import.meta.url)));
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
let last;
process.on('uncaughtException', async e => { console.log(String(e.stack).slice(0, 900)); if (dir) await last?.screenshot({ path: `${dir}/rfail-${which}.png` }).catch(() => {}); process.exit(1); });
async function page(prefs = { kanaSkip: true }, vp = { width: 1000, height: 800 }) {
  const p = await (await b.newContext({ locale: 'zh-CN', viewport: vp })).newPage(); p.setDefaultTimeout(7000); last = p;
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  p.on('response', r => { if (r.status() >= 400 && !/fonts|favicon/.test(r.url())) errs.push(r.status() + ' ' + r.url()); });
  await p.addInitScript({path:new URL('hear.js',import.meta.url).pathname});
  await p.addInitScript(t => {
    if (!localStorage.getItem('jp-progress-1')) localStorage.setItem('jp-progress-1', t);
    // clips end at once, so a whole text can be played through in a test
    window._clips = []; _hear(x => _clips.push(x), () => !window._real);
  }, JSON.stringify({ docs: { prefs: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [k, [v, 1]])) }, dirty: {} }));
  return p;
}
const saved = p => p.evaluate(() => { dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('jp-progress-1')).docs; });
const shot = (p, n) => dir && p.screenshot({ path: `${dir}/${n}.png`, fullPage: true });
const bare = t => t.replace(/\[[^\]]*\]/g, '');
async function quiz(p, item) { // answer every question correctly
  const n = await p.locator('.rq').count(); assert.equal(n, item.quiz.length);
  for (let i = 0; i < n; i++) {
    const want = bare(item.quiz[i][1][0]), os = p.locator('.rq').nth(i).locator('.opt'); assert.equal(await os.count(), 4);
    for (let k = 0; k < 4; k++) { const t = await os.nth(k).evaluate(e => { const w = document.createTreeWalker(e, 4); let s = ''; while (w.nextNode()) if (!w.currentNode.parentElement.closest('rt,rp')) s += w.currentNode.data; return s; }); if (t === want) { await os.nth(k).click(); break; } }
  }
  await p.waitForSelector(`text=答对 ${n} / ${n} 题`);
}
if (which === 'talk') {
  const e = J('talks')[0], p = await page(); await p.goto(U + '#read'); await p.waitForSelector('.it.rd'); assert.equal(await p.locator('.it.rd').count(), 24); await shot(p, 'r-list');
  await p.locator('.it.rd').first().click(); await p.waitForSelector('.ln'); assert.equal(await p.locator('.ln').count(), e.lines.length); await p.waitForSelector('#rwords .it'); await shot(p, 'r-talk');
  await p.click('#rplay'); await p.waitForFunction(n => _clips.length >= n && document.querySelector('#rplay').textContent === '连续朗读', e.lines.length, { timeout: 15000 }); assert.equal(await p.evaluate(() => _clips.length), e.lines.length);
  // role play: my lines are not read until I say I am done
  await p.selectOption('#rrole', 'L'); await p.evaluate(() => { _clips.length = 0; }); await p.click('#rplay'); const mine = e.lines.filter(l => l[0] === 'L').length;
  for (let i = 0; i < mine; i++) { await p.waitForSelector('[data-act=rsaid]'); if (!i) { assert.equal(await p.evaluate(() => _clips.length), 1); assert.equal(await p.locator('.ln.mine.on .ja').evaluate(x => getComputedStyle(x).visibility), 'hidden'); await shot(p, 'r-role'); } await p.click('[data-act=rsaid]'); await p.waitForTimeout(60); }
  await p.waitForFunction(() => document.querySelector('#rplay').textContent === '连续朗读');
  await p.click('[data-act=rzh]'); assert.equal(await p.locator('.ln .zh').nth(2).evaluate(x => getComputedStyle(x).visibility), 'hidden'); await p.locator('.ln').nth(2).click(); assert.equal(await p.locator('.ln .zh').nth(2).evaluate(x => getComputedStyle(x).visibility), 'visible');
  await quiz(p, e); let d = await saved(p); assert.deepEqual(d.read.e1.slice(0, 3), [1, 3, 3]);
  const add = await p.textContent('[data-act=radd]'), n = +add.match(/\d+/)[0]; await p.click('[data-act=radd]'); d = await saved(p); assert.equal(Object.keys(d).filter(k => /^s\d/.test(k)).flatMap(k => Object.values(d[k])).filter(c => c[0] === 0).length, n);
  await p.click('[data-act=rnext]'); await p.waitForFunction(() => location.hash === '#read-e2'); await p.waitForSelector('.ln'); await p.goBack(); await p.waitForFunction(() => location.hash === '#read-e1'); await p.goto(U + '#progress'); await p.waitForSelector('text=读过的课文');
  // leaving while it reads stops the sound
  await p.goto(U + '#read-e3'); await p.waitForSelector('.ln'); await p.click('#rplay'); await p.waitForTimeout(200); await p.goto(U + '#words'); const c = await p.evaluate(() => _clips.length); await p.waitForTimeout(1200); assert(await p.evaluate(() => _clips.length) <= c + 1, 'still reading after leaving');
}
if (which === 'text') {
  const all = J('texts'), p = await page(); await p.goto(U + '#read'); await p.click('[data-v=school]'); await p.waitForSelector('text=日本中学'); await shot(p, 'r-school'); await p.click('[data-v=lit]'); await p.waitForFunction(() => document.querySelectorAll('.it.rd').length === 10);
  for (const id of ['s6', 'm2', 'l1', 's9']) { const x = all.find(v => v.id === id); await p.goto(U + '#read-' + id); await p.waitForSelector('.ln'); assert.equal(await p.locator('.ln').count(), x.lines.length); await shot(p, 'r-' + id); await quiz(p, x); }
  const d = await saved(p); assert.equal(Object.keys(d.read).length, 4);
  await p.goto(U + '#today'); await p.waitForSelector('#tread .it'); assert.equal(await p.locator('#tread .it').count(), 3); await p.goto(U + '#read-zzz'); await p.waitForFunction(() => location.hash === '#read');
}
if (which === 'phrase') {
  const g = J('phrases'), p = await page({ kanaSkip: true, npd: 0, gpd: 0 }); await p.goto(U + '#read'); await p.click('[data-v=phrase]'); await p.waitForSelector('text=紧急情况'); await p.locator('.it.rd').nth(2).click(); await p.waitForSelector('.phr'); await shot(p, 'r-phrases');
  await p.click('[data-act=paddall]'); let d = await saved(p); assert.equal(Object.keys(d.phr).length, 10);
  await p.goto(U + '#today'); await p.click('[data-act=early]'); const flat = g.flatMap(x => x.items), seen = {};
  for (let i = 0; i < 10; i++) { // stage 0 asks for the Japanese; answer from the data
    await p.waitForSelector('.opt:not(:disabled)'); const h = await p.textContent('.hint'); seen[h] = 1; const zh = (await p.textContent('.sign .ask')).trim(), want = bare(flat.find(f => f[1] === zh)[0]), os = p.locator('.opt'); assert.equal(await os.count(), 4);
    for (let k = 0; k < 4; k++) { const t = await os.nth(k).evaluate(e => { const c = e.cloneNode(true); for (const r of [...c.querySelectorAll('rt,rp')]) r.textContent = ''; return c.textContent; }); if (t === want) { await os.nth(k).click(); break; } }
    await p.waitForSelector('.verdict.good'); if (!i) await shot(p, 'r-pcard'); await p.locator('.act .o').click(); await p.waitForTimeout(60);
  }
  await p.waitForSelector('.end'); d = await saved(p); assert(Object.values(d.phr).every(c => c[0] === 1)); console.log(Object.keys(seen));
  await p.goto(U + '#read-p9'); await p.click('[data-act=pdrill]'); const kinds = new Set(); for (let i = 0; i < 10; i++) { await p.waitForSelector('.opt:not(:disabled)'); kinds.add(await p.textContent('.hint')); assert.equal(await p.locator('.opt').count(), 4); await p.locator('.opt').first().click(); await p.click('.act .main'); await p.waitForTimeout(50); } await p.waitForSelector('text=自由练习'); await p.click('text=返回'); await p.waitForFunction(() => location.hash === '#read-p9'); console.log([...kinds]);
}
if (which === 'audio') { // every file has exactly the bytes the index says, every item has a recording, and a sample of each kind decodes
  const V = J('voice'), size = n => fs.statSync(new URL(`../audio/${n}.mp3`, import.meta.url)).size, sum = a => a.flat().reduce((x, y) => x + y, 0); let n = 0;
  const same = (f, L) => { assert.equal(size('v/' + f), sum(L), f); assert(L.flat().every(v => v > 400), f + ' has a missing clip'); n += L.flat().length; };
  const G = [5, 4, 3, 2, 1, 0].flatMap(l => J('g' + l)), mute = (f, L, says) => { assert.equal(size('v/' + f), sum(L), f); L.flat().forEach((v, i) => says[i] ? assert(v > 400, f + ' ' + i) : assert.equal(v, 0, f + ' ' + i)); n += L.flat().length; }; // lines that compare forms with an arrow are not read out
  for (const v of 'fm') { assert.equal(sum(V[v].map(x => x.length)), 11061); V[v].forEach((L, i) => same(v + i, L)); } V.s.forEach((L, i) => mute('s' + i, L, G.slice(i * 10, i * 10 + 10).flatMap(g => g[5].map(e => !/→|／/.test(e[0]))))); for (const [k, L] of Object.entries(V.rd)) same('rd-' + k, L); for (const [k, L] of Object.entries(V.t)) same('t' + k, L);
  assert.equal(V.s.flat().length, 809); for (const [f, id] of [['texts', x => x.id], ['talks', x => x.id], ['phrases', (_, i) => 'p' + i]]) J(f).forEach((x, i) => assert.equal(V.rd[id(x, i)].length, (x.lines || x.items).length + (f === 'talks' ? 1 : 0), id(x, i)));
  const p = await page(); await p.goto(U); const s = await p.evaluate(async () => { window._real = true; const A = await import(new URL('js/audio.js', location.href)), out = []; const go = async (what, f) => { _clips.length = 0; await f(); out.push([what, _clips[0]]); };
    for (const v of ['f', 'm']) { A.opts.voice = v; for (let i = 7; i < 11061; i += 430) await go(v + i, () => A.sayWord(i, '')); } for (let g = 0; g < 809; g += 40) await go('g' + g, () => A.saySentence(g, 1, '')); for (const id of ['e1', 'e20', 's6', 'l1', 'k4', 'p3']) for (const i of [0, 2]) await go(id, () => A.sayLine(id, i).then(() => {})); for (const l of [5, 1]) await go('t' + l, () => A.sayTest(l, 0)); await go('kana', () => A.sayKana('a')); A.stop(); return out; });
  console.log(n, 'recordings;', s.length, 'decoded'); const odd = s.filter(x => !(x[1] > .2 && x[1] < 90)); assert.deepEqual(odd, []);
}
if (which === 'song') {
  const songs = J('songs'), p = await page(); await p.goto(U + '#read'); await p.click('[data-v=song]'); await p.waitForSelector('text=90 年代'); assert.equal(await p.locator('[data-id^=q]').count(), songs.length); await shot(p, 'r-songs');
  for (let i = 0; i < songs.length; i++) { await p.evaluate(h => { location.hash = h; }, 'read-q' + i); await p.waitForFunction(t => document.querySelector('.reader h1')?.textContent === t, songs[i].t); await p.waitForSelector('#rwords .it'); assert.equal(await p.locator('#rwords .it').count(), songs[i].words.length); const links = await p.locator('.reader .row a').evaluateAll(a => a.map(x => x.href)); assert.equal(links.length, 3); assert(links.every(h => h.startsWith('https://') && !/undefined/.test(h))); }
  await p.goto(U + '#read-q0'); await p.waitForSelector('#rwords .it'); await shot(p, 'r-song'); await p.click('[data-act=rheard]'); assert((await saved(p)).read.q0);
  // lyrics pasted by the learner (these lines were written for this test)
  await p.goto(U + '#read-lyric'); await p.fill('#ltitle', '<b>テスト</b>'); await p.fill('#ltext', '青い空の下で 君と歩いた\n忘れない <img src=x onerror=alert(1)>\n新しい朝が来る\n心の話を話した\n花が咲く'); await p.click('[data-act=lgo]'); await p.waitForSelector('.lyrics p'); assert.equal(await p.locator('.lyrics p').count(), 5); const told = await p.textContent('#rwords'); for (const k of ['あるく', 'こころ', 'はなす', 'はなし', 'さく']) assert(told.includes(k), k); assert(!told.includes('しん')); assert.equal(await p.locator('.lyrics img').count(), 0);
  const toks = await p.locator('.tok').evaluateAll(t => t.map(e => [...e.childNodes].map(n => n.nodeName === 'RUBY' ? n.firstChild.data : n.data || '').join(''))); for (const w of ['青い', '空', '君', '歩', '忘れ', '新しい', '朝', '来る', '話', '花', '心']) assert(toks.includes(w), w + ' in ' + toks); await p.waitForSelector('#rwords .it'); await shot(p, 'r-lyric');
  await p.locator('.tok').first().click(); await p.waitForSelector('#dlg[open]'); await p.click('[data-act=shut]'); assert(!JSON.stringify(await saved(p)).includes('青い空')); // never enters synced data
  await p.reload(); await p.waitForSelector('[data-act=lopen]'); await p.click('[data-act=lopen]'); await p.waitForSelector('.lyrics p'); await p.click('[data-act=ldel]'); await p.waitForTimeout(80); assert.equal(await p.locator('[data-act=lopen]').count(), 0);
}
if (which === 'all') { // every page opens and fits a small phone
  const ids = [...J('talks'), ...J('texts')].map(x => x.id).concat([...Array(10)].map((_, i) => 'p' + i), J('songs').map((_, i) => 'q' + i), 'lyric', 'after', ...['talks', 'texts', 'sets', 'write'].flatMap(k => J('pro')[k].map(x => x.id))), p = await page({ kanaSkip: true }, { width: 360, height: 640 });
  await p.goto(U + '#read'); for (const id of ids) { await p.evaluate(h => { location.hash = h; }, 'read-' + id); await p.waitForFunction(h => document.querySelector('.reader .ln, .reader .phr, .reader #rwords, .reader #ltext, .reader .exam, .reader .rq, .reader .task') && location.hash === '#read-' + h, id); await p.waitForTimeout(30); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) errs.push(`${id} overflows ${w}`); if (/undefined|\[object|NaN/.test(await p.textContent('#main'))) errs.push(id + ' shows broken text'); if (await p.evaluate(() => /[一-鿿]\[[ぁ-ゖ]/.test(document.querySelector('#main').innerText))) errs.push(id + ' raw furigana'); }
  console.log(ids.length, 'pages opened');
}
await b.close();
console.log(which, errs.length ? errs.slice(0, 12) : 'no errors'); process.exit(errs.length ? 1 : 0);
