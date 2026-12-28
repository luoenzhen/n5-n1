// Word sound comes from bundled recordings, so it works without a Japanese voice on the device.
// Only word examples need the device's Japanese voice, when there is one.
import { stretch } from './stretch.js';
let ctx = null, lens = null, node = null;
const packs = new Map();
export const opts = { speed: 0.8, voice: 'f' };
const RECORDED = 0.8; // the recordings are already spoken at the default, slower speed
let last = { key: '', buf: null }; // replaying the same clip needs no second stretch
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
// data/voice.json: byte lengths of every clip. f/m = words by voice, s = grammar sentences, rd = texts, t = tests, kana = [start, length]
let ready = null;
export const loadVoice = () => ready ||= load('data/voice.json', 'json').then(x => (lens = x)).catch(e => { ready = null; throw e; });
const span = (list, i) => { let at = 0; for (let k = 0; k < i; k++) at += list[k]; return [at, list[i]]; };
export function unlock() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume();
}
let ticket = 0;
async function play(name, from, size) {
  const t = ++ticket;
  unlock();
  const key = [name, from, opts.speed].join();
  let buf = last.key === key ? last.buf : null;
  if (!buf) {
    const raw = await ctx.decodeAudioData((await pack(name)).slice(from, from + size));
    if (t !== ticket) return;
    buf = await stretch(ctx, raw, opts.speed / RECORDED); last = { key, buf };
  }
  if (t !== ticket) return false;
  try { node?.stop(); } catch { /* already ended */ }
  synth?.cancel();
  node = ctx.createBufferSource();
  const x = buf.getChannelData(0), gain = ctx.createGain(); let peak = 0;
  for (let i = 0; i < x.length; i += 3) peak = Math.max(peak, Math.abs(x[i]));
  gain.gain.value = Math.min(4, 0.8 / (peak || 1)); // the kana recordings are much quieter than the words
  node.buffer = buf; node.connect(gain).connect(ctx.destination); node.start();
  const me = node; ended = new Promise(r => { me.onended = () => r(t === ticket); });
  return true;
}
function speak(text) {
  if (!voice) return;
  ++ticket; try { node?.stop(); } catch { /* already ended */ }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = 'ja-JP'; u.rate = opts.speed;
  synth.speak(u);
}
export const sayText = speak;
let ended = Promise.resolve(false);
const through = async (...clip) => (await play(...clip)) && ended; // resolves when the clip is over: true, or false if it was cut off
export function stop() { ++ticket; synth?.cancel(); try { node?.stop(); } catch { /* already ended */ } }
export async function sayWord(id, kana) {
  if (opts.voice === 'device' && voice) return speak(kana.replace(/〜/g, ''));
  await loadVoice();
  const v = opts.voice === 'm' || (opts.voice === 'mix' && Math.random() < 0.5) ? 'm' : 'f', p = Math.floor(id / 100);
  return play('v/' + v + p, ...span(lens[v][p], id % 100));
}
export async function sayKana(file) { await loadVoice(); return play('kana', ...lens.kana[file]); }
export const hasSentence = (g, i) => !!lens?.s[Math.floor(g / 10)]?.[g % 10]?.[i];
export async function saySentence(g, i, text) { // grammar examples: ten points to a file
  await loadVoice();
  if (!hasSentence(g, i)) return speak(text);
  const p = Math.floor(g / 10), before = lens.s[p].slice(0, g % 10).flat().reduce((a, b) => a + b, 0), [at, n] = span(lens.s[p][g % 10], i);
  return play('v/s' + p, before + at, n);
}
export async function sayLine(id, i) { await loadVoice(); return through('v/rd-' + id, ...span(lens.rd[id], i)); } // texts, dialogues, phrases
export async function sayTest(level, i) { await loadVoice(); return play('v/t' + level, ...span(lens.t[level], i)); }
export const preload = id => { loadVoice().catch(() => {}); if (opts.voice !== 'device') pack('v/' + (opts.voice === 'm' ? 'm' : 'f') + Math.floor(id / 100)).catch(() => {}); };
