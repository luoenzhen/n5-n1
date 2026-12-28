// Points that Chinese learners mix up: comparison, common mistakes, sentences read aloud, a short exercise, and reviews.
import * as S from './srs.js';
import * as A from './audio.js';
import * as D from './store.js';

export const isD = id => typeof id === 'string' && /^d\d/.test(id);
export function makeHard(ctx) {
  const { $, main, esc, rubyG, rich, bare, word, gram, ensure, ensureG, card, setCard, pref, alive, shuffle, toast, LEVELS, ICON } = ctx;
  let data = null, loading = null, cur = null, quiz = [], run = 0;
  const state = { f: '全部' };
  const load = () => loading ||= fetch('data/hard.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => (data = d)).catch(e => { loading = null; throw e; });
  const small = ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"');
  const done = id => { const r = D.get('read', id); return alive(r) ? r : null; };
  const failed = act => { main.innerHTML = `<div class="wrap"><section><h1>内容没有加载出来</h1><p class="muted" style="margin:10px 0">请检查网络后重试。</p><button class="btn main" data-act="${act}">重试</button></section></div>`; };
  const isJa = t => /[ぁ-ヺ]/.test(t), ja = t => isJa(t) ? `<span lang="ja">${rubyG(t)}</span>` : rich(t);
  const status = id => { const c = card(id), r = done(id); return c ? (c[0] === S.DONE ? '已掌握' : '在复习') : r ? `答对 ${r[1]}/${r[2]}` : ''; };

  async function view() {
    leave(); const me = run; main.innerHTML = '<p class="loading">正在加载…</p>';
    try { await load(); } catch { if (me === run) failed('hview'); return; }
    if (me !== run) return;
    const list = data.filter(x => state.f === '全部' || x.c === state.f), n = data.filter(x => done(x.id) || card(x.id)).length;
    main.innerHTML = `<div class="wrap narrow"><section><h1>难点</h1><p class="muted" style="margin-top:8px">中国学习者最容易混淆的语法和单词。先看对比和常见错误，再做三道题，还可以加入每天的复习。</p>
      <div class="seg" role="group" aria-label="类别" style="margin:16px 0 4px">${['全部', '语法', '单词'].map(t => `<button data-act="hf" data-v="${t}" aria-pressed="${state.f === t}">${t}</button>`).join('')}</div><p class="fine" style="margin-top:8px">共 ${data.length} 个，学过 ${n} 个。</p>
      ${LEVELS.map(l => { const a = list.filter(x => x.lv === l); return a.length ? `<h2 style="margin-top:22px">${l}</h2><ul class="list">${a.map(row).join('')}</ul>` : ''; }).join('')}</section></div>`;
  }
  const row = x => `<li><button class="it rd" data-act="hopen" data-id="${x.id}"><span class="lvl2">${x.c}</span><span><span class="w">${rich(x.t)}</span><span class="fine">${rich(x.why)}</span></span><span class="st">${status(x.id)}</span></button></li>`;

  const table = t => `<div class="tablewrap" tabindex="0" role="region" aria-label="对比表"><table class="cmp"><thead><tr>${t[0].map(c => `<th scope="col">${ja(c)}</th>`).join('')}</tr></thead><tbody>${t.slice(1).map(r => `<tr>${r.map((c, i) => i ? `<td>${ja(c)}</td>` : `<th scope="row">${ja(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  async function open(n) {
    leave(); const me = run; main.innerHTML = '<p class="loading">正在加载…</p>';
    let x; try { x = (await load())[n]; if (x) await Promise.all([...x.g.map(i => ensureG('g' + i)), ...x.w.map(ensure)]); } catch { if (me === run) failed('hretry'); return; }
    if (me !== run) return; if (!x) { location.replace('#hard'); return; }
    cur = x; quiz = x.quiz.map(q => ({ q: q[0], o: shuffle(q[1].map((t, i) => [t, i === 0])), why: q[2], zh: q[3], pick: null }));
    const link = (id, w, k, m) => `<li><button class="it" data-act="open" data-id="${id}"><span><span class="w" lang="ja">${esc(w)}</span>${k ? `<span class="k" lang="ja">${esc(k)}</span>` : ''}</span><span class="m">${esc(m)}</span><span class="st"></span></button></li>`;
    main.innerHTML = `<div class="wrap narrow reader hardp"><section><p><a class="back" href="#hard">返回难点</a></p><h1>${rich(x.t)}</h1><p class="muted" style="margin-top:8px">${x.lv} ${x.c}，${rich(x.why)}</p>
      ${x.body.map(b => `<p style="margin-top:14px">${rich(b)}</p>`).join('')}${table(x.table)}
      <p class="keyline"><b>一句话记住</b><br>${rich(x.key)}</p></section>
      <section class="flat"><h2>例句</h2><ul class="ex phr">${x.ex.map((e, i) => `<li><p lang="ja">${rubyG(e[0])}</p><button class="icon" data-act="hsay" data-i="${i}" aria-label="朗读">${small}</button><p class="zh">${rich(e[1])}</p></li>`).join('')}</ul></section>
      ${x.err.length ? `<section class="flat"><h2>常见错误</h2><ul class="errs">${x.err.map(e => `<li>${e[3] ? `<p class="fine">${esc(e[3])}</p>` : ''}<p class="bad2"><b aria-label="错误">✕</b><span lang="ja">${rubyG(e[0])}</span></p><p class="ok2"><b aria-label="正确">✓</b><span lang="ja">${rubyG(e[1])}</span></p><p class="why">${rich(e[2])}</p></li>`).join('')}</ul></section>` : ''}
      <section class="flat"><h2>练一练</h2><div id="hquiz"></div></section>
      ${x.g.length || x.w.length ? `<section class="flat"><h2>相关条目</h2><ul class="list glist">${x.g.map(i => link('g' + i, bare(gram[i].p), '', bare(gram[i].m))).join('')}${x.w.map(i => link(i, word[i].w, word[i].k, word[i].m)).join('')}</ul></section>` : ''}
      <section class="flat"><div class="row"><button class="btn main" data-act="hadd" id="hadd"></button><button class="btn" data-act="hnext">下一个难点</button></div></section></div>`;
    drawQuiz(); drawAdd();
  }
  function drawAdd() { const b = $('#hadd'); if (b) { const c = card(cur.id); b.disabled = !!c; b.textContent = c ? (c[0] === S.DONE ? '已掌握' : '已在复习里') : '加入每天的复习'; } }
  const gapped = q => rubyG(q).replace('（　）', '<span class="gap" role="img" aria-label="空格"></span>');
  function drawQuiz() {
    const box = $('#hquiz'); if (!box) return; const left = quiz.some(q => q.pick == null), right = quiz.filter(q => q.pick != null && q.o[q.pick][1]).length;
    box.innerHTML = quiz.map((q, n) => { const gap = q.q.includes('（　）'), j = q.o.some(o => isJa(o[0])); return `<div class="rq"><p class="xq">${gap ? `<span lang="ja">${gapped(q.q)}</span>` : rich(q.q)}</p>${gap ? `<p class="muted">${rich(q.zh)}</p>` : ''}<div class="opts one${q.o.every(o => bare(o[0]).length < 12) ? ' two2' : ''}${q.pick != null ? ' over' : ''}">${q.o.map((o, i) => `<button class="opt${j ? '' : ' zh'}${q.pick != null && o[1] ? ' yes' : q.pick === i ? ' no' : ''}" data-act="hpick" data-n="${n}" data-i="${i}"${j ? ' lang="ja"' : ''}${q.pick != null ? ' disabled' : ''}>${rubyG(o[0])}</button>`).join('')}</div>${q.pick != null ? `<p class="why">${rich(q.why)}</p>` : ''}</div>`; }).join('') + (left ? '' : `<p class="verdict good" style="margin-top:18px;text-align:left" role="status">答对 ${right} / ${quiz.length} 题。${right < quiz.length ? '建议加入复习，隔几天再考自己一次。' : ''}</p>`);
  }
  function pick(b) {
    const q = quiz[+b.dataset.n]; if (!q || q.pick != null) return; q.pick = +b.dataset.i;
    if (quiz.every(v => v.pick != null)) D.put('read', cur.id, [1, quiz.filter(v => v.o[v.pick][1]).length, quiz.length, Date.now()]);
    drawQuiz(); main.querySelector(`[data-act=hpick][data-n="${b.dataset.n}"]`)?.closest('.rq').querySelector('.why')?.scrollIntoView({ block: 'nearest' });
  }
  function leave() { run++; A.stop(); }
  function next() { const i = data.indexOf(cur), n = [...data.slice(i + 1), ...data.slice(0, i)].filter(x => state.f === '全部' || x.c === state.f).find(x => !done(x.id)); location.hash = n ? 'hard-' + n.id.slice(1) : 'hard'; }

  // for reviews: one of the point's own questions, a different one each time
  const get = id => data[+id.slice(1)];
  const question = (id, turn) => { const x = get(id), q = x.quiz[turn % x.quiz.length]; return { x, gap: q[0].includes('（　）'), q: q[0], opts: shuffle(q[1].map((t, i) => [t, i ? 0 : 1])), why: q[2], zh: q[3], ja: q[1].some(isJa) }; };
  const cardHTML = (id, band) => { const x = get(id); return `<div class="sign"><div class="face"><span class="lvl">${x.lv}</span><div class="pos" style="margin-top:2px">难点</div><p class="mean" style="font-size:23px;margin-top:8px">${rich(x.t)}</p></div>${band}</div><p class="keyline"><b>一句话记住</b><br>${rich(x.key)}</p>${table(x.table)}`; };
  async function related(id) { await load(); return data.filter(x => typeof id === 'number' ? x.w.includes(id) : x.g.includes(+id.slice(1))); }
  async function suggest() { await load(); const lv = pref('level'), x = data.find(v => !done(v.id) && LEVELS.indexOf(v.lv) >= lv) || data.find(v => !done(v.id)); return x ? `<li><button class="it rd" data-act="hopen" data-id="${x.id}"><span class="lvl2">${x.lv}</span><span><span class="w">难点：${rich(x.t)}</span><span class="fine">${rich(x.why)}</span></span><span class="st"></span></button></li>` : ''; }
  return { view, open, leave, load, get, question, cardHTML, related, suggest, gapped,
    act: { hview: view, hretry: () => open(+location.hash.slice(6)), hf: b => { state.f = b.dataset.v; view(); }, hopen: b => { const h = 'hard-' + b.dataset.id.slice(1); document.querySelectorAll('dialog[open]').forEach(d => d.close()); location.hash = h; }, hpick: pick, hnext: next,
      hsay: b => A.sayLine(cur.id, +b.dataset.i).catch(() => toast('朗读没有加载出来，请检查网络。')), hadd: () => { if (!card(cur.id)) { setCard(cur.id, S.learn(Date.now())); toast('已加入，10 分钟后开始复习'); } drawAdd(); } } };
}
