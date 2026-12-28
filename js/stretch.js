// Slow speech down without lowering its pitch (WSOLA: overlap short windows, each lined up with the last one).
export async function stretch(ctx, buf, speed) {
  if (Math.abs(speed - 1) < 0.01) return buf;
  const x = buf.getChannelData(0), sr = buf.sampleRate, hop = Math.round(sr * 0.02), win = hop * 2, reach = Math.round(sr * 0.01);
  const frames = Math.max(1, Math.ceil(x.length / speed / hop)), y = new Float32Array(frames * hop + win), sum = new Float32Array(y.length);
  const w = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (i + 0.5) / win));
  const at = i => (i >= 0 && i < x.length ? x[i] : 0);
  const match = (a, b, step) => { let s = 0, e = 1e-9; for (let i = 0; i < hop; i += step) { const v = at(b + i); s += at(a + i) * v; e += v * v; } return s / Math.sqrt(e); };
  let from = 0, t = performance.now();
  for (let f = 0; f < frames; f++) {
    if (performance.now() - t > 24) { await new Promise(r => setTimeout(r)); t = performance.now(); } // keep the page responsive on long clips
    const aim = Math.round(f * hop * speed);
    if (f) {
      const next = from + hop; // what would follow naturally
      let best = -Infinity, pick = aim;
      const look = (lo, hi, by, step) => { for (let p = lo; p <= hi; p += by) { const s = match(next, p, step); if (s > best) { best = s; pick = p; } } };
      look(aim - reach, aim + reach, 6, 6);
      best = -Infinity; look(pick - 6, pick + 6, 1, 3);
      from = pick;
    }
    for (let i = 0, o = f * hop; i < win; i++) { y[o + i] += at(from + i) * w[i]; sum[o + i] += w[i]; }
  }
  for (let i = 0; i < y.length; i++) if (sum[i] > 1e-3) y[i] /= sum[i];
  const out = ctx.createBuffer(1, Math.min(y.length, Math.ceil(x.length / speed)), sr);
  out.getChannelData(0).set(y.subarray(0, out.length));
  return out;
}
