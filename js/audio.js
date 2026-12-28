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

// The index and the recordings are separate files. After an update a tab left open, or the browser's cache, can hold an
// old one of either; the sizes then disagree, and both are fetched again instead of cutting a word in the wrong place.
let renew = false;
const STALE = new Error('recordings have changed');
const total = name => { const [, k, n] = /^v\/(rd-|[fmst])(\w+)$/.exec(name) || []; const L = k && lens?.[k === 'rd-' ? 'rd' : k]?.[n]; return L ? L.flat().reduce((a, b) => a + b, 0) : 0; };
const check = (name, size) => { if (total(name) && size !== total(name)) throw STALE; };
async function current(f) {
  try { return await f(); } catch (e) { if (e !== STALE) throw e; }
  renew = true; ready = null; packs.clear(); clips.clear(); last = { key: '', buf: null };
  try { if (!await voiceReady()) return false; return await f(); } finally { renew = false; }
}
const load = (url, kind) => fetch(url, renew ? { cache: 'reload' } : {}).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r[kind](); });
async function pack(name) {
  if (!packs.has(name)) {
    packs.set(name, load(`audio/${name}.mp3`, 'arrayBuffer').then(b => { check(name, b.byteLength); return b; }).catch(e => { packs.delete(name); throw e; }));
    if (packs.size > 24) packs.delete(packs.keys().next().value);
  }
  return packs.get(name);
}
// One word is a few KB inside a file of several hundred, so only its own bytes are fetched. A server that
// cannot send part of a file answers with all of it, which is then kept like any other pack.
const clips = new Map();
const PARTIAL = /^v\/[fmst]\d/; // texts and kana are played through, so those come whole
async function clip(name, from, size) {
  if (packs.has(name) || !PARTIAL.test(name)) return (await pack(name)).slice(from, from + size);
  const key = name + ':' + from;
  if (!clips.has(key)) {
    clips.set(key, part(name, from, size).catch(e => { clips.delete(key); throw e; }));
    if (clips.size > 80) clips.delete(clips.keys().next().value);
  }
  return (await clips.get(key)).slice(0); // decoding empties the buffer it is given
}
async function part(name, from, size) {
  const r = await fetch(`audio/${name}.mp3`, { headers: { Range: `bytes=${from}-${from + size - 1}` }, ...(renew ? { cache: 'reload' } : {}) });
  if (r.status === 206) check(name, +(r.headers.get('content-range') || '').split('/')[1] || total(name));
  if (r.status === 206 && (r.headers.get('content-range') || '').startsWith(`bytes ${from}-`)) { const b = await r.arrayBuffer(); if (b.byteLength === size) return b; }
  else if (r.status === 200) { const b = await r.arrayBuffer(); check(name, b.byteLength); packs.set(name, Promise.resolve(b)); return b.slice(from, from + size); }
  return (await pack(name)).slice(from, from + size);
}
// data/voice.json: byte lengths of every clip. f/m = words by voice, s = grammar sentences, rd = texts, t = tests, kana = [start, length]
let ready = null;
export const loadVoice = () => ready ||= load('data/voice.json', 'json').then(x => (lens = x)).catch(e => { ready = null; throw e; });
const span = (list, i) => { let at = 0; for (let k = 0; k < i; k++) at += list[k]; return [at, list[i]]; };
// Sound comes out of an ordinary media element. Web Audio alone is silent on an iPhone whose side switch is on
// mute, and in some in-app browsers, without reporting anything; it is only the fallback here.
let el = null, freed = false, webOnly = false, url = '', finish = () => {};
function wav(x, sr, gain) {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2)), t = (at, s) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  t(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); t(8, 'WAVE'); t(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * gain)) * 32767, true);
  return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
}
export function unlock() { // called on every tap: phones only allow sound that a tap has started
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
  try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
  if (freed || webOnly || (el && !el.paused)) return;
  if (!el) { el = new Audio(); el.setAttribute('playsinline', ''); el.preload = 'auto'; }
  el.src = url = wav(new Float32Array(1200), 24000, 1); // a moment of silence lets this element play later, after a download
  el.play().then(() => { freed = true; }).catch(() => {});
}
const decode = bytes => new Promise((ok, no) => { ctx.decodeAudioData(bytes, ok, no)?.catch?.(() => {}); }); // older Safari has no promise here
async function throughElement(x, sr, gain, t) { // true = playing, false = overtaken by another clip, null = this browser refused
  if (webOnly || !el) return null;
  const old = url, done = new Promise(r => { finish = r; }), mine = finish; ended = done;
  el.onended = () => mine(t === ticket);
  el.src = url = wav(x, sr, gain); if (old) URL.revokeObjectURL(old);
  try { await el.play(); freed = true; return t === ticket; } catch (e) {
    if (t !== ticket) { mine(false); return false; }
    if (e.name === 'NotSupportedError') webOnly = true;
    return null;
  }
}
function hush() { ++ticket; synth?.cancel(); finish(false); if (el && freed) el.pause(); try { node?.stop(); } catch { /* already ended */ } }
let ticket = 0;
export const cue = () => { const t = ++ticket; return () => t === ticket; }; // is what was asked for still wanted once it has loaded?
const voiceReady = async () => { const still = cue(); await loadVoice(); return still(); };
export const drop = () => { if (!el || el.paused || el.ended) ++ticket; }; // forget a sound that has not started yet
async function play(name, from, size) {
  const t = ++ticket;
  unlock();
  const key = [name, from, opts.speed].join();
  let buf = last.key === key ? last.buf : null;
  if (!buf) {
    const raw = await decode(await clip(name, from, size));
    if (t !== ticket) return false;
    buf = await stretch(ctx, raw, opts.speed / RECORDED); last = { key, buf };
  }
  if (t !== ticket) return false;
  try { node?.stop(); } catch { /* already ended */ }
  synth?.cancel(); finish(false);
  const x = buf.getChannelData(0); let peak = 0;
  for (let i = 0; i < x.length; i += 3) peak = Math.max(peak, Math.abs(x[i]));
  const loud = Math.min(4, 0.8 / (peak || 1)); // the kana recordings are much quieter than the words
  const out = await throughElement(x, buf.sampleRate, loud, t);
  if (out !== null) return out;
  node = ctx.createBufferSource(); const gain = ctx.createGain(); gain.gain.value = loud; node.buffer = buf; node.connect(gain).connect(ctx.destination); node.start();
  const me = node; ended = new Promise(r => { me.onended = () => r(t === ticket); });
  return true;
}
function speak(text) {
  if (!voice) return;
  hush();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = 'ja-JP'; u.rate = opts.speed;
  synth.speak(u);
}
export const sayText = speak;
let ended = Promise.resolve(false);
const through = async (...clip) => (await play(...clip)) && ended; // resolves when the clip is over: true, or false if it was cut off
export const stop = () => hush();
export async function sayWord(id, kana) {
  if (opts.voice === 'device' && voice) return speak(kana.replace(/〜/g, ''));
  if (!await voiceReady()) return false;
  const v = opts.voice === 'm' || (opts.voice === 'mix' && Math.random() < 0.5) ? 'm' : 'f', p = Math.floor(id / 100);
  return current(() => play('v/' + v + p, ...span(lens[v][p], id % 100)));
}
export async function sayKana(file) { return await voiceReady() && play('kana', ...lens.kana[file]); }
export const hasSentence = (g, i) => !!lens?.s[Math.floor(g / 10)]?.[g % 10]?.[i];
export async function saySentence(g, i, text) { // grammar examples: ten points to a file
  if (!await voiceReady()) return false;
  if (!hasSentence(g, i)) return speak(text);
  const p = Math.floor(g / 10);
  return current(() => { const before = lens.s[p].slice(0, g % 10).flat().reduce((a, b) => a + b, 0), [at, n] = span(lens.s[p][g % 10], i);
  return play('v/s' + p, before + at, n); });
}
export async function sayLine(id, i) { return await voiceReady() && current(() => through('v/rd-' + id, ...span(lens.rd[id], i))); } // texts, dialogues, phrases
export async function sayTest(level, i) { return await voiceReady() && current(() => play('v/t' + level, ...span(lens.t[level], i))); }
export async function preload(id) { // the next word, so that it starts at once
  if (opts.voice === 'device' && voice) return;
  try { await loadVoice(); const p = Math.floor(id / 100); for (const v of opts.voice === 'mix' ? 'fm' : opts.voice === 'm' ? 'm' : 'f') clip('v/' + v + p, ...span(lens[v][p], id % 100)).catch(() => {}); } catch { /* it will be fetched when played */ }
}
