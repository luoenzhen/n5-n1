// Browsers may keep old files for ten minutes, and a tab left open never changes by itself.
// version.json is always fetched fresh; when it names another version, every file is fetched again and the page reloads.
export const VERSION = '5c2bd7ed23'; // written by tools/release.py
const TRIED = 'jp-updated-to';
let busy = () => false, checked = 0, bar = null;
async function newest() { try { const r = await fetch('version.json', { cache: 'no-store' }); return r.ok ? (await r.json()).v : null; } catch { return null; } }
async function renew(v) {
  try { sessionStorage.setItem(TRIED, v); } catch { /* blocked: the page then only updates when asked */ }
  const files = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin) && /\/(js|css)\/[^/]+$|voice\.json$/.test(u));
  await Promise.all([location.pathname, ...new Set(files)].map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
  location.reload();
}
function offer(v) {
  if (bar) return;
  bar = document.createElement('button'); bar.className = 'update'; bar.textContent = '有新版本，点这里更新'; bar.onclick = () => { bar.disabled = true; bar.textContent = '正在更新…'; renew(v); };
  document.querySelector('#main').before(bar);
}
async function check(first) {
  if (Date.now() - checked < 60000) return; checked = Date.now();
  const v = await newest(); if (!v || v === VERSION || VERSION === 'dev') return;
  let tried; try { tried = sessionStorage.getItem(TRIED) === v; sessionStorage.setItem('jp-can', '1'); } catch { tried = true; }
  if (first && !tried && !busy()) renew(v); else offer(v); // never twice by itself, so a half-finished release cannot loop
}
export function watch(isBusy) {
  busy = isBusy; check(true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(false); });
}
