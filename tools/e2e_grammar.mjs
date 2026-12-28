// Grammar lessons and exercises, driven in Chromium. usage: node e2e_grammar.mjs <flow|types|audio|looks> <shot dir>
import { createRequire } from 'node:module';
import assert from 'node:assert';
import fs from 'node:fs';
const { chromium } = createRequire('/')('playwright');
const [, , which, dir] = process.argv, U = 'http://localhost:8123/index.html';
const b = await chromium.launch(), errs = [];
let last;
process.on('uncaughtException', async e => {
  console.log(String(e.stack).slice(0, 900));
  await last?.screenshot({ path: `${dir}/gfail-${which}.png` }).catch(() => {});
  process.exit(1);
});
async function page(opt = {}) {
  const c = await b.newContext({ locale: 'zh-CN', viewport: { width: 1100, height: 820 }, ...opt }), p = await c.newPage();
  p.setDefaultTimeout(6000); last = p;
  p.on('pageerror', e => errs.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load/.test(m.text())) errs.push(m.text()); });
  return p;
}
const docOf = id => typeof id === 'number' ? 's' + Math.floor(id / 100) : 'g' + Math.floor(id.slice(1) / 100);
async function seed(p, cards, prefs) {
  const docs = { prefs: {} };
  for (const [id, c] of cards) (docs[docOf(id)] ||= {})[id] = c;
  for (const [k, v] of Object.entries(prefs)) docs.prefs[k] = [v, 1];
  await p.addInitScript(t => { if (!localStorage.getItem('jp-progress-1')) localStorage.setItem('jp-progress-1', t); }, JSON.stringify({ docs, dirty: {} }));
}
const saved = p => p.evaluate(() => { dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('jp-progress-1')); });
const G = JSON.parse(fs.readFileSync(new URL('../data/g5.json', import.meta.url)));
const bare = t => t.replace(/\[[^\]]*\]/g, ''), gloss = t => bare(t.replace(/（[^）]*[一-鿿][^）]*）/g, ''));
// text without the furigana
const txt = h => h.evaluate(el => {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let s = '';
  while (w.nextNode()) if (!w.currentNode.parentElement.closest('rt,rp')) s += w.currentNode.data;
  return s;
});
async function solve(p, right = true) {
  await p.waitForSelector('.opt,#pool');
  const hint = await p.textContent('.hint');
  if (await p.$('#pool')) {
    const zh = await txt(await p.$('.sign .ask')), e = G.flatMap(r => r[5]).find(x => bare(x[1]) === zh);
    assert(e, 'example for ' + zh);
    for (const c of right ? e[2] : [...e[2]].reverse()) {
      for (const t of await p.$$('#pool button.tile')) if (await txt(t) === bare(c).replace(/。$/, '')) { await t.click(); break; }
    }
    await p.click('#ok');
    return hint;
  }
  const os = await p.$$('.opt'), ot = [];
  for (const o of os) ot.push(await txt(o));
  assert.equal(new Set(ot).size, 4, hint + ot);
  let want;
  if (/空格/.test(hint)) {
    const q = await txt(await p.$('.sign .sent')), zh = await txt(await p.$('.sign .mean'));
    const m = G.flatMap(r => r[8]).find(x => bare(x[0]).replace('（　）', '') === q && bare(x[2]) === zh);
    assert(m, q); want = bare(m[1][0]);
  } else if (/什么意思/.test(hint)) {
    const s = await txt(await p.$('.sign .word')); want = bare(G.find(r => gloss(r[1]) === s)[3]);
  } else {
    const s = await txt(await p.$('.sign .ask')); want = gloss(G.find(r => bare(r[3]) === s)[1]);
  }
  const i = ot.findIndex(t => (t === want) === right);
  assert(i >= 0, `${hint} want ${want} in ${ot}`);
  await os[i].click();
  return hint;
}
const now = Math.floor(Date.now() / 1000);
if (which === 'flow') {
  const p = await page();
  await seed(p, [], { kanaSkip: true, npd: 0, gpd: 2 });
  await p.goto(U);
  assert.match(await p.textContent('.counts'), /新语法/);
  await p.click('text=开始学习');
  await p.waitForSelector('text=看懂了');
  await p.screenshot({ path: dir + '/g-intro.png', fullPage: true });
  await p.click('.act .main'); await p.click('.act .main');
  await solve(p, false); await p.waitForSelector('.verdict.bad'); await p.screenshot({ path: dir + '/g-wrong.png' }); await p.click('.act .main');
  for (let i = 0; i < 2; i++) { await solve(p); await p.waitForSelector('.verdict.good'); await p.click('.act .main'); }
  await p.waitForSelector('text=歇一会儿');
  let d = await saved(p);
  assert.deepEqual(Object.keys(d.docs.g0).sort(), ['g0', 'g1']);
  const ld = Object.keys(d.docs).find(k => k.startsWith('log-')), gk = Object.keys(d.docs[ld]).find(k => k[0] === 'g');
  assert.equal(d.docs[ld][gk][0], 2); assert.deepEqual(d.docs[ld][gk.slice(1)].slice(0, 4), [0, 0, 0, 0]);
  await p.click('[data-act=undo]'); await p.waitForSelector('.opt');
  d = await saved(p);
  assert.equal(d.docs[ld][gk][0], 1); assert.equal(Object.values(d.docs.g0).filter(c => c[0] === 0).length, 1);
  // default pace with 20 words a day
  const q = await page(); await seed(q, [], { kanaSkip: true }); await q.goto(U);
  assert.match((await q.textContent('.counts')).replace(/\s/g, ''), /20新单词4新语法/);
}
if (which === 'types') {
  const cs = []; for (let i = 0; i < 27; i++) cs.push(['g' + (30 + i * 4), [i % 9, now - 90 + i, now - 9e4, i % 4, 0, 1]]);
  const q = await page(); await seed(q, cs, { kanaSkip: true, npd: 0, gpd: 0 }); await q.goto(U); await q.click('text=开始学习');
  const seen = {};
  for (let i = 0; i < 27; i++) {
    await q.waitForSelector('.opt,#pool');
    const h0 = await q.textContent('.hint'); if (!seen[h0]) await q.screenshot({ path: `${dir}/gq${Object.keys(seen).length + 1}.png` });
    const h = await solve(q, i % 6 !== 5); seen[h] = (seen[h] || 0) + 1;
    await q.waitForSelector(i % 6 === 5 ? '.verdict.bad' : '.verdict.good');
    if (i === 2) await q.screenshot({ path: dir + '/g-rated.png' });
    await q.keyboard.press('Enter'); await q.waitForTimeout(40);
  }
  console.log(seen);
  const d = await saved(q);
  cs.forEach(([id, c], i) => assert.equal(d.docs[docOf(id)][id][0], i % 6 === 5 ? 0 : Math.min(9, c[0] + 1), id));
}
if (which === 'audio') {
  const q = await page(); await q.goto(U);
  const [secs, bad] = await q.evaluate(async () => {
    const o = AudioBufferSourceNode.prototype.start, d = [], bad = [];
    AudioBufferSourceNode.prototype.start = function () { d.push(this.buffer.duration); return o.call(this); };
    const A = await import('./js/audio.js'); await A.loadVoice();
    const L = (await (await fetch('data/voice.json')).json()).s;
    for (let n = 0; n < 76; n++) { const s = (await (await fetch(`audio/v/s${n}.mp3`)).arrayBuffer()).byteLength; if (s !== L[n].flat().reduce((x, y) => x + y, 0)) bad.push(n); }
    for (const [g, i] of [[0, 0], [9, 2], [144, 1], [500, 2], [754, 0]]) await A.saySentence(g, i, '');
    return [d, bad];
  });
  console.log('sentence seconds', secs.map(x => x.toFixed(1)).join()); assert.equal(secs.length, 5); assert(secs.every(x => x > .6 && x < 12)); assert.deepEqual(bad, []);
}
if (which === 'looks') {
  const cs = []; for (let i = 0; i < 96; i++) cs.push(['g' + i, [i % 10, now + 9e4, now - 9e4, 3, i % 5, 1]]); for (let i = 0; i < 300; i++) cs.push([i, [i % 10, now + 9e4 * (i % 6), now - 9e4, 3, 0, 1]]);
  for (const [n, o] of Object.entries({ desk: {}, phone: { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true }, small: { viewport: { width: 320, height: 640 } }, dark: { colorScheme: 'dark', viewport: { width: 720, height: 900 } } })) {
    const p = await page(o); await seed(p, cs, { kanaSkip: true });
    const wide = async w => { const x = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 0) errs.push(`${n} ${w} overflows by ${x}`); };
    await p.goto(U); await p.waitForTimeout(500); await wide('today'); await p.screenshot({ path: `${dir}/${n}-gtoday.png`, fullPage: true });
    await p.goto(U + '#progress'); await p.waitForTimeout(400); await wide('progress');
    await p.goto(U + '#grammar'); await p.waitForSelector('.glist .it'); await wide('grammar'); await p.screenshot({ path: `${dir}/${n}-grammar.png` });
    await p.fill('#search', 'nagara'); await p.waitForTimeout(300); await p.click('.it'); await p.waitForSelector('dialog[open] .gram'); await wide('dialog'); await p.screenshot({ path: `${dir}/${n}-gdialog.png` });
    await p.click('[data-act=drill]'); await p.waitForSelector('.opt,#pool'); await wide('drill');
  }
}
await b.close();
console.log(which, errs.length ? errs : 'no errors');
process.exit(errs.length ? 1 : 0);
