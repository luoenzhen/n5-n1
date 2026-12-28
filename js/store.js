// Progress lives in this browser first, then syncs to the viewer's private rows in the page database.
// Every record is an array whose last item is the time it changed (ms); the newer record always wins,
// so two devices can study on the same day without overwriting each other.
const KEY = 'jp-progress-1', DEV_KEY = 'jp-device';
const docs = {};   // docId -> {key: record}
let dirty = {};    // docId -> {key: 1}
let col = null, known = new Set(), confirmed = false, sending = false, timer = 0, saveTimer = 0;
export const sync = { state: 'local', note: '' };
const listeners = new Set();
export const onChange = f => listeners.add(f);
const emit = why => listeners.forEach(f => f(why));

const mod = r => r[r.length - 1];
// a record is a flat array ending in its time; a card has six numbers. Anything else is damage and is left out
const sound = (id, r) => Array.isArray(r) && r.length > 0 && r.every(x => x !== null && typeof x !== 'object') && Number.isFinite(r[r.length - 1]) && (!/^(kana|phr|dif|[sg]\d+)$/.test(id) || (r.length === 6 && r.every(Number.isFinite)));
let wrote = null; // what this tab last read from or wrote to storage
// take in what another tab has saved since, so that a tab left open never writes old progress over new
function absorb(raw) {
  if (!raw || raw === wrote) return false;
  let changed = false;
  try {
    const v = JSON.parse(raw); wrote = raw;
    for (const id in v.docs || {}) if (mergeDoc(id, v.docs[id])) changed = true;
    for (const id in v.dirty || {}) for (const k in v.dirty[id]) if (docs[id]?.[k]) (dirty[id] ||= {})[k] = 1;
  } catch { /* unreadable: ours replaces it */ }
  return changed;
}

let dev = Math.random().toString(36).slice(2, 8);
try {
  absorb(localStorage.getItem(KEY));
  dev = localStorage.getItem(DEV_KEY) || dev;
  localStorage.setItem(DEV_KEY, dev);
} catch { /* storage is blocked or full: see saveNow */ }
export const device = dev;

function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0;
  let news = false;
  try {
    const raw = localStorage.getItem(KEY); news = absorb(raw);
    const text = JSON.stringify({ docs, dirty }); if (text !== raw) localStorage.setItem(KEY, text); wrote = text;
    if (sync.blocked) { sync.blocked = false; emit('sync'); }
  } catch { if (!sync.blocked) { sync.blocked = true; emit('sync'); emit('blocked'); } }
  if (news) emit('remote');
}
addEventListener('storage', e => { if (e.key === KEY && absorb(e.newValue)) emit('remote'); });
export const get = (doc, key) => docs[doc]?.[key];
export const all = doc => docs[doc] || {};
export const docIds = () => Object.keys(docs);

export function put(doc, key, rec) {
  const old = get(doc, key);
  if (old && mod(rec) <= mod(old)) rec[rec.length - 1] = mod(old) + 1;
  (docs[doc] ||= {})[key] = rec;
  (dirty[doc] ||= {})[key] = 1;
  if (!saveTimer) saveTimer = setTimeout(saveNow, 400);
  clearTimeout(timer); timer = setTimeout(flush, 2500);
}
function mergeDoc(id, body) {
  let changed = false;
  for (const k in body) {
    const r = body[k];
    if (!sound(id, r)) continue;
    const mine = docs[id]?.[k];
    if (!mine || mod(r) > mod(mine)) { (docs[id] ||= {})[k] = [...r]; if (dirty[id]) delete dirty[id][k]; changed = true; }
  }
  return changed;
}
async function flush() {
  if (!col || !confirmed || sending) return;
  sending = true;
  try {
    for (const id of Object.keys(dirty)) {
      const keys = Object.keys(dirty[id]);
      if (!keys.length) { delete dirty[id]; continue; }
      const c = {}; for (const k of keys) c[k] = docs[id][k];
      sync.state = 'saving'; emit('sync');
      if (known.has(id)) await col.doc(id).update({ c });
      else { await col.doc(id).set({ c: docs[id] }); known.add(id); }
      for (const k of keys) if (docs[id][k] === c[k]) delete dirty[id][k];
      if (!Object.keys(dirty[id]).length) delete dirty[id];
    }
    sync.state = 'synced'; sync.note = '';
  } catch (e) {
    sync.state = 'error';
    sync.note = e?.code === 'quota_exceeded' ? '云端空间已满' : '';
    if (e?.code !== 'revoked' && e?.code !== 'not_granted') { clearTimeout(timer); timer = setTimeout(flush, 20000 + Math.random() * 10000); }
  }
  sending = false; saveNow(); emit('sync');
  if (sync.state === 'synced' && Object.keys(dirty).length) timer = setTimeout(flush, 2500);
}
export async function connect() {
  if (!window.claude?.use) { navigator.storage?.persist?.().catch(() => {}); return; } // plain website: this browser only
  sync.state = 'connecting'; emit('sync');
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]).catch(() => []);
  const id = await user?.id?.();
  if (!db || !id) { sync.state = 'local'; emit('sync'); return; }
  col = db.collection('data/users/' + id);
  const slow = setTimeout(() => { if (!confirmed) { sync.state = 'error'; emit('sync'); } }, 10000);
  col.onSnapshot(snap => {
    let changed = false;
    for (const d of snap.docs) { known.add(d.id); if (mergeDoc(d.id, d.data()?.c || {})) changed = true; }
    if (!snap.metadata.fromCache && !confirmed) {
      confirmed = true; clearTimeout(slow);
      sync.state = 'synced'; emit('sync'); flush();
    }
    if (changed) { saveNow(); emit('remote'); }
  }, () => { clearTimeout(slow); col = null; sync.state = 'error'; emit('sync'); });
}
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveNow(); flush(); } else try { if (absorb(localStorage.getItem(KEY))) emit('remote'); } catch { /* blocked */ } });

export const exportAll = () => JSON.stringify({ app: 'japanese-n5-n1', version: 1, saved: new Date().toISOString(), docs });
export function importAll(text) {
  const d = JSON.parse(text);
  if (d.app !== 'japanese-n5-n1' || !d.docs || typeof d.docs !== 'object') throw new Error('format');
  let n = 0; const now = Date.now(), cleared = +d.docs.prefs?.resetAt?.[0] || 0; // records from before a reset stay cleared
  for (const id in d.docs) for (const k in d.docs[id]) {
    const r = d.docs[id][k];
    if (!/^[\w.-]+$/.test(id) || !sound(id, r) || (id !== 'prefs' && mod(r) < cleared)) continue;
    // a restored record counts as the newest version, so it also reaches other devices
    put(id, k, [...r.slice(0, -1), now]); n++;
  }
  saveNow(); emit('remote');
  return n;
}
