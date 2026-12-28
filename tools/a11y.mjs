// Round-up of accessibility checks: names, contrast in both colour schemes, keyboard reach, focus visibility, headings.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright'), U = process.env.APP || 'http://localhost:8124/index.html', b = await chromium.launch(), out = new Map(), add = (k, w) => out.set(k, [...(out.get(k) || []), w]);
const t = Math.floor(Date.now() / 1000), seed = JSON.stringify({ docs: { prefs: { kanaSkip: [true, 1], npd: [5, 1], auto: [false, 1] }, s0: Object.fromEntries([...Array(20)].map((_, i) => [i, [i % 10, t + (i % 3 ? 9e4 * i : -50), t - 9e4, 3, i % 4, 9]])), g0: { g1: [2, t - 5, t - 9e5, 2, 2, 9] } }, dirty: {} });
for (const scheme of ['light', 'dark']) {
  const p = await (await b.newContext({ viewport: { width: 1000, height: 800 }, colorScheme: scheme })).newPage(); p.setDefaultTimeout(6000); await p.addInitScript(s => { localStorage.getItem('jp-progress-1') || localStorage.setItem('jp-progress-1', s); }, seed);
  const look = async where => {
    await p.waitForTimeout(250);
    for (const [k, w] of await p.evaluate(() => {
      const bad = [], cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }, lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .5 && !e.closest('[aria-hidden=true]'); };
      const back = e => { let c = [255, 255, 255, 0]; const st = []; for (let x = e; x; x = x.parentElement) { const q = rgb(getComputedStyle(x).backgroundColor); if (q[3] > 0) { st.push(q); if (q[3] === 1) break; } } let base = [255, 255, 255]; for (const q of st.reverse()) base = base.map((v, i) => v * (1 - q[3]) + q[i] * q[3]); void c; return base; };
      for (const e of document.querySelectorAll('button,a,input,select,textarea,[role=img],svg[role=img]')) { if (!seen(e)) continue; const n = (e.getAttribute('aria-label') || e.innerText || e.title || (e.id && document.querySelector(`label[for="${e.id}"]`)?.innerText) || e.closest('label')?.innerText || '').trim(); if (!n) bad.push(['no name', e.outerHTML.slice(0, 90)]); }
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const open = document.querySelector('dialog[open]');
      for (let n; (n = w.nextNode());) { const e = n.parentElement; if (!n.data.trim() || !seen(e) || e.closest('script,style,option') || (open && !open.contains(e)) || e.closest(':disabled')) continue; const s = getComputedStyle(e), fg = rgb(s.color), bg = back(e), f = fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3])), a = lum(f), c = lum(bg), r = (Math.max(a, c) + .05) / (Math.min(a, c) + .05), px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.6 && +s.fontWeight >= 700); if (r < (big ? 3 : 4.5) - .02) bad.push(['contrast ' + r.toFixed(1), `${e.tagName.toLowerCase()}.${e.className} "${n.data.trim().slice(0, 16)}"`]); }
      if (document.querySelectorAll('main h1').length !== 1 && !document.querySelector('.lesson,dialog[open]')) bad.push(['h1 count', String(document.querySelectorAll('main h1').length)]); if (!document.documentElement.lang) bad.push(['lang', 'missing']); const ids = [...document.querySelectorAll('[id]')].map(e => e.id), d = ids.filter((x, i) => ids.indexOf(x) !== i); if (d.length) bad.push(['same id twice', d.join()]);
      return bad;
    })) add(`${k}: ${w}`, `${where}/${scheme}`);
  };
  for (const h of ['today', 'kana', 'words', 'grammar', 'tests', 'progress', 'prefs', 'read-e2', 'read-l1', 'read-p1', 'read-q2', 'read-lyric', 'hard', 'hard-5', 'hard-36', 'read-after', 'read-b1', 'read-x2', 'read-z1', 'read-w4']) { await p.goto(U + '#' + h); await p.waitForTimeout(350); await look(h); }
  await p.goto(U + '#read'); for (const v of ['talk', 'phrase', 'school', 'lit', 'song', 'pro']) { await p.click(`[data-v=${v}]`); await look('read-' + v); }
  await p.goto(U + '#words'); await p.click('.it'); await p.waitForSelector('dialog[open]'); await look('word'); await p.click('#dlg .pitch'); await look('tone'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.goto(U + '#today'); await p.click('[data-act=start]'); await p.waitForSelector('.act'); await look('lesson'); const o = await p.$('.opt'); if (o) { await o.click(); await look('answer'); }
  await p.goto(U + '#tests'); await p.locator('[data-act=xlevelgo]').first().click(); await p.waitForSelector('.opt'); await look('exam');
  if (scheme === 'light') { // everything on a page can be reached with Tab, and focus can be seen
    for (const h of ['today', 'words', 'prefs', 'read-e2', 'kana']) { await p.goto(U + '#' + h); await p.waitForTimeout(400); const seen = new Set(); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return [e.outerHTML.slice(0, 70), (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none']; }); if (!r) break; seen.add(r[0]); if (!r[1]) add('focus cannot be seen: ' + r[0], h); } if (seen.size < 6) add('Tab reaches only ' + seen.size, h); }
  }
}
await b.close(); console.log(out.size ? [...out].map(([k, w]) => `${k}  [${[...new Set(w)].slice(0, 4).join(', ')}${w.length > 4 ? ' +' + (w.length - 4) : ''}]`).join('\n') : 'a11y no problems'); process.exit(out.size ? 1 : 0);
