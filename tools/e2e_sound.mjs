// Is there sound on a phone? Plays after real taps under the strict autoplay rule, and in browsers where one way of playing is missing.
import { createRequire } from 'node:module';
import assert from 'node:assert';
const { chromium, devices } = createRequire('/')('playwright'), U = process.env.APP || 'http://localhost:8124/index.html', b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] }), errs = [];
const HEAR = new URL('hear.js', import.meta.url).pathname;
const open = async (hash, setup, slow) => {
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(String(e)));
  if (setup) await p.addInitScript(setup); await p.addInitScript({ path: HEAR }); await p.addInitScript(() => { window._got = []; _hear((s, how) => _got.push(how)); localStorage.setItem('jp-progress-1', JSON.stringify({ docs: { prefs: { kanaSkip: [true, 1], npd: [5, 1], gpd: [0, 1] } }, dirty: {} })); });
  if (slow) await p.route(/\.mp3|voice\.json/, async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
  await p.goto(U + hash); return p;
};
const got = (p, n) => p.waitForFunction(n => _got.length >= n, n).then(() => p.evaluate(() => _got.join()));
const cases = { ordinary: null,
  'media element refused': () => { const o = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { return Promise.reject(new DOMException('no', 'NotSupportedError')); }; void o; },
  'web audio kept silent': () => { AudioContext.prototype.resume = () => new Promise(() => {}); },
  'old Safari': () => { const o = AudioContext.prototype.decodeAudioData; AudioContext.prototype.decodeAudioData = function (x, ok, no) { o.call(this, x).then(ok, no); }; window.webkitAudioContext = AudioContext; delete window.AudioContext; } };
for (const [name, setup] of Object.entries(cases)) for (const slow of [false, true]) {
  const p = await open('#kana', setup, slow); await p.waitForSelector('.kcell'); await p.locator('.kcell').nth(3).tap(); const kana = await got(p, 1); await p.locator('.kcell').nth(4).tap(); await got(p, 2);
  const w = await open('#today', setup, slow); await w.locator('[data-act=start]').tap(); await w.waitForSelector('.sign .word'); const word = await got(w, 1); await w.locator('.sign .play').tap(); await got(w, 2);
  const want = name === 'media element refused' ? 'web' : 'element'; assert.equal(kana, want, name); assert.equal(word.split(',')[0], want, name); console.log(name, slow ? '(slow network)' : '', 'kana', kana, '| word', word);
  await p.close(); await w.close();
}
{ // stopping, and a second tap that overtakes the first
  const p = await open('#kana'); await p.waitForSelector('.kcell'); await p.locator('.kcell').nth(1).tap(); await got(p, 1);
  const r = await p.evaluate(async () => { const A = await import(new URL('js/audio.js', location.href)); const all = await Promise.all([A.sayKana('a'), A.sayKana('ka'), A.sayKana('sa')]), line = A.sayLine('e1', 0); await new Promise(r => setTimeout(r, 500)); A.stop(); return [all, await Promise.race([line, new Promise(r => setTimeout(() => r('stuck'), 1500))])]; });
  assert.deepEqual(r, [[false, false, true], false]);
}
await b.close(); console.log('sound', errs.length ? errs : 'no errors'); process.exit(errs.length ? 1 : 0);
