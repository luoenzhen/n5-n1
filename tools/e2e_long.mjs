// Longer checks. usage: node e2e_long.mjs <monkey seed | days>
import { createRequire } from 'node:module';
import assert from 'node:assert';
const { chromium } = createRequire('/')('playwright'), [, , which, arg] = process.argv, U = process.env.APP || 'http://localhost:8123/index.html', DAYS = [0, 1, 2, 4, 7, 15, 30, 60, 120];
const b = await chromium.launch(), errs = [], trail = [];
const mk = async (vp, prefs) => { const p = await (await b.newContext({ viewport: vp, locale: 'zh-CN' })).newPage(); p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(String(e) + ' after ' + trail.slice(-6).join(' > '))); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load|404/.test(m.text())) errs.push(m.text().slice(0, 200) + ' after ' + trail.slice(-6).join(' > ')); }); await p.route(/\/audio\//, r => r.abort()); await p.addInitScript(t => localStorage.getItem('jp-progress-1') || localStorage.setItem('jp-progress-1', t), JSON.stringify({ docs: { prefs: Object.fromEntries(Object.entries(prefs).map(([k, v]) => [k, [v, 1]])) }, dirty: {} })); return p; };
const docs = p => p.evaluate(() => { dispatchEvent(new Event('pagehide')); return JSON.parse(localStorage.getItem('jp-progress-1')).docs; });
const check = (d, now) => { // every stored record is well formed
  for (const [id, all] of Object.entries(d)) if (/^(kana|phr|[sg]\d+)$/.test(id)) for (const [k, c] of Object.entries(all)) {
    assert(c.length === 6 && c.every(Number.isFinite), `${id}/${k} ${c}`); assert(c[0] >= -1 && c[0] <= 9, `${id}/${k} stage ${c[0]}`); assert(c[3] >= 0 && c[4] >= 0 && c[4] <= c[3] + 40, `${id}/${k} ${c}`);
    if (c[0] === 0) assert(c[1] <= now + 700, `${k} waits too long`); if (c[0] > 0 && c[0] < 9) assert(c[1] - c[2] <= DAYS[c[0]] * 86400 && c[1] - c[2] > (DAYS[c[0]] - 1) * 86400 - 3700, `${k} stage ${c[0]} due after ${(c[1] - c[2]) / 86400} days`);
  } else if (id.startsWith('log-')) for (const r of Object.values(all)) assert(r.every(v => Number.isFinite(v) && v >= 0), id + r);
};
if (which === 'monkey') {
  let r = (+arg || 1) * 7919; const rnd = n => (r = r * 16807 % 2147483647) % n, p = await mk(arg % 2 ? { width: 390, height: 700 } : { width: 1000, height: 760 }, arg % 3 ? { kanaSkip: true, npd: 5 } : {});
  await p.goto(U); const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 48000 && !errs.length) {
    const act = await p.evaluate(k => {
      const top = document.querySelector('#tone[open]') || document.querySelector('dialog[open]') || document, seen = [...top.querySelectorAll('button:not(:disabled),nav a,a.back,a[href^="#"],select,input[type=search],#answer,#ltext')].filter(e => { const x = e.getBoundingClientRect(); return x.width && x.height && getComputedStyle(e).visibility !== 'hidden' && !/resetYes|save|copy|restore/.test(e.dataset.act || ''); }); if (!seen.length) return 'nothing to press: ' + location.hash + ' ' + document.body.innerText.slice(0, 80);
      const e = seen[k % seen.length], name = (e.dataset.act || e.id || e.tagName) + ':' + (e.innerText || '').trim().slice(0, 10).replace(/\s+/g, ' ');
      if (e.tagName === 'SELECT') { e.selectedIndex = k % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); } else if (/INPUT|TEXTAREA/.test(e.tagName)) { e.focus(); e.value = ['taberu', '学', '', 'ん<', 'あいうえお'][k % 5]; e.dispatchEvent(new Event('input', { bubbles: true })); } else e.click(); return name; }, rnd(1e6));
    trail.push(act); if (act.startsWith('nothing')) errs.push(act + ' after ' + trail.slice(-5).join(' > ')); n++;
    if (rnd(25) === 0) { const k = ['Escape', 'Enter', '1', '2', 'p', ' '][rnd(6)]; trail.push('key ' + k); await p.keyboard.press(k); } if (rnd(60) === 0) { trail.push('back'); await p.goBack().catch(() => {}); if (!p.url().startsWith('http')) await p.goto(U); } if (rnd(90) === 0) { trail.push('reload'); await p.reload(); }
    await p.waitForTimeout(rnd(4) ? 15 : 120);
    if (n % 12 === 0) { const s = await p.evaluate(() => ({ t: document.querySelector('#main').innerText, w: document.documentElement.scrollWidth - innerWidth, study: document.body.classList.contains('study'), lesson: !!document.querySelector('.lesson,.hero,.wrongs,.loading') })); if (/undefined|\[object |NaN/.test(s.t)) errs.push('broken text after ' + trail.slice(-8).join(' > ') + ': ' + s.t.match(/.{0,30}(undefined|\[object |NaN).{0,30}/)[0]); if (!s.t.trim()) errs.push('empty page after ' + trail.slice(-6).join(' > ')); if (s.w > 1) errs.push(`sideways scroll ${s.w} after ` + trail.slice(-5).join(' > ')); if (s.study && !s.lesson) errs.push('bars hidden outside a lesson after ' + trail.slice(-6).join(' > ')); }
  }
  try { check(await docs(p), Date.now() / 1000); } catch (e) { errs.push(e.message); }
  console.log(`seed ${arg}: ${n} actions`);
}
if (which === 'days') { // forty days of study with a moving clock: 80% remembered
  let r = 4242; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, start = new Date('2027-02-20T20:00:00').getTime(), p = await mk({ width: 900, height: 700 }, { kanaSkip: true, npd: 4, gpd: 1, auto: false, mode: 'flip' }); await p.clock.install({ time: start }); const load = [], T0 = Date.now(); let seen = 0, day = 0;
  for (; day < 40 && Date.now() - T0 < 100000; day++) {
    await p.clock.setSystemTime(start + day * 864e5 + (day % 5 === 0 ? 5 * 36e5 : 0)); if (day % 13 === 12) continue; // some days very late at night, some days off
    await p.goto(U + '#today'); await p.reload(); await p.waitForSelector('.hero'); if (await p.locator('.hero [data-act=start]').count()) await p.click('.hero [data-act=start]'); let steps = 0, rev = 0;
    for (; steps < 700; steps++) {
      const st = await p.evaluate(ok => { const q = s => document.querySelector(s); if (q('.end')) return q('[data-act=now]') ? 'wait' : 'end'; if (q('#answer')) { q('[data-act=giveup]').click(); return 'type'; } const o = [...document.querySelectorAll('.stage>.opts .opt:not(:disabled)')]; if (o.length) { o[Math.floor(ok * 97) % o.length].click(); return 'opt'; } const pool = [...document.querySelectorAll('#pool button.tile')]; if (pool.length) { pool[0].click(); return 'tile'; } if (q('#ok')) { q('#ok').click(); return 'order'; } const v = q('[data-act=reveal]'); if (v) { v.click(); return 'reveal'; } const g = [...document.querySelectorAll('.stage [data-act=rate],.act [data-act=rate]')]; if (g.length) { const want = ok < .12 ? 'forget' : ok < .2 ? 'vague' : ok > .95 ? 'easy' : 'ok'; (g.find(e => e.dataset.g === want) || g[0]).click(); return 'rate'; } const m = q('.act .main'); if (m) { m.click(); return 'next'; } return 'none'; }, rnd());
      if (st === 'rate') rev++; if (st === 'end') break; if (st === 'wait') { await p.clock.fastForward(601000); } await p.clock.runFor(30); await p.waitForTimeout(6);
    }
    assert(steps < 700, 'a study day never ended: day ' + day); load.push(rev); seen += rev; const now = await p.evaluate(() => Date.now()); check(await docs(p), now / 1000); await p.click('[data-act=quit]');
    if (day % 8 === 0) for (const h of ['today', 'progress']) { await p.goto(U + '#' + h); await p.waitForSelector('.hero'); assert(!/undefined|NaN/.test(await p.textContent('#main'))); }
  }
  const d = await docs(p), words = Object.entries(d).filter(([k]) => /^s\d/.test(k)).reduce((a, [, v]) => a + Object.values(v).filter(c => c[0] >= 0).length, 0); console.log(`${day} days, ${words} words, ${seen} reviews, per day: ${load.join(' ')}`); assert(words >= (day - 4) * 4 - 4 || load.some(v => v > 50), 'new words stopped arriving');
}
await b.close(); console.log(which, errs.length ? errs.slice(0, 5) : 'no errors'); process.exit(errs.length ? 1 : 0);
