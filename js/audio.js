// Word sound comes from bundled recordings, so it works without a Japanese voice on the device.
// Sentences use the device's Japanese voice, when there is one.
let ctx = null, lens = null, node = null;
const packs = new Map();
const starts = [];
export const opts = { rate: 1, device: false };
let voice = null;
const synth = window.speechSynthesis;
function pick() {
  const v = (synth?.getVoices?.() || []).filter(v => /^ja/i.test(v.lang));
  voice = v.find(v => /natural|premium|enhanced|google|kyoko|o-ren|nanami/i.test(v.name)) || v[0] || null;
}
if (synth) { pick(); synth.addEventListener?.('voiceschanged', () => { pick(); dispatchEvent(new Event('voice')); }); }
export const hasVoice = () => !!voice;

const load = (url, kind) => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r[kind](); });
async function pack(name) {
  if (!packs.has(name)) {
    packs.set(name, load(`audio/${name}.mp3`, 'arrayBuffer').catch(e => { packs.delete(name); throw e; }));
    if (packs.size > 24) packs.delete(packs.keys().next().value);
  }
  return packs.get(name);
}
const lengths = () => lens ||= load('data/audio.json', 'json').catch(e => { lens = null; throw e; });
export function unlock() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
}
let ticket = 0;
async function play(name, from, size) {
  const t = ++ticket;
  unlock();
  const buf = await ctx.decodeAudioData((await pack(name)).slice(from, from + size));
  if (t !== ticket) return;
  try { node?.stop(); } catch { /* already ended */ }
  synth?.cancel();
  node = ctx.createBufferSource();
  node.buffer = buf; node.connect(ctx.destination); node.start();
}
function speak(text) {
  if (!voice) return;
  ++ticket; try { node?.stop(); } catch { /* already ended */ }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = 'ja-JP'; u.rate = opts.rate;
  synth.speak(u);
}
export const sayText = speak;
export const playPart = play;
export function stop() { ++ticket; synth?.cancel(); try { node?.stop(); } catch { /* already ended */ } }
export async function sayWord(id, kana) {
  if (opts.device && voice) return speak(kana.replace(/〜/g, ''));
  const L = (await lengths()).words, p = Math.floor(id / 100);
  if (!starts[p]) { let s = 0; starts[p] = L[p].map(n => (s += n) - n); }
  return play('w' + p, starts[p][id % 100], L[p][id % 100]);
}
export async function sayKana(file) { const [a, n] = (await lengths()).kana[file]; return play('kana', a, n); }
// grammar example sentences: pack = 10 grammar points, gl[pack][point][sentence] = byte length (0 = no recording)
let gl = null, glNow = null;
export const loadSentences = () => gl ||= load('data/gaudio.json', 'json').then(x => (glNow = x)).catch(e => { gl = null; throw e; });
export const hasSentence = (g, i) => !!glNow?.[Math.floor(g / 10)]?.[g % 10]?.[i];
export async function saySentence(g, i, text) {
  await loadSentences();
  if (!hasSentence(g, i)) return speak(text);
  const p = Math.floor(g / 10); let from = 0;
  for (let a = 0; a <= g % 10; a++) for (let b = 0; b < (a === g % 10 ? i : glNow[p][a].length); b++) from += glNow[p][a][b];
  return play('s' + p, from, glNow[p][g % 10][i]);
}
export const preload = id => { lengths().catch(() => {}); pack('w' + Math.floor(id / 100)).catch(() => {}); };
