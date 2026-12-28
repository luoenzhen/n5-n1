// Placement test and level tests. Nothing is marked until the end, and an unfinished test can be resumed.
import * as S from './srs.js';
import * as K from './kana.js';
import * as A from './audio.js';
import * as D from './store.js';

const SAVE = 'jp-exam-1';
export const SECS = [['vocab', '文字和词汇'], ['grammar', '语法'], ['reading', '阅读'], ['listening', '听力']];
export const PASS = { total: .7, part: .4 };

export function makeExam(ctx) {
  const { enter, $, main, esc, rubyG, rich, bare, word, gram, loadLevel, loadGram, card, setCard, pref, setPref, alive, readingSet, others, hasKanji, LEVELS, START, GSTART, shuffle, toast, route, ICON } = ctx;
  let x = null, on = false;
  const files = {};
  const loadTest = i => files[i] ||= fetch(`data/t${5 - i}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete files[i]; throw e; });
  const store = () => { try { if (x && !x.over) localStorage.setItem(SAVE, JSON.stringify(x)); else localStorage.removeItem(SAVE); } catch { /* the test just cannot be resumed */ } };
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(SAVE)); return v?.qs?.length ? v : null; } catch { return null; } };

  /* ---------- building ---------- */
  const mix = q => { const right = q.o[0]; q.o = shuffle([...q.o]); q.r = q.o.indexOf(right); return q; };
  const fixed = (sec, i) => r => mix({ sec, q: r[0], o: r[1], why: r[2], ...(sec === 'reading' ? { p: r[3] } : {}), ...(sec === 'listening' ? { script: r[3], a: [5 - i, r[5]] } : {}) });
  const pooled = sec => r => mix({ sec, q: r[0], o: r[1], why: r[2], zh: r[3] });
  const cloze = g => { const q = g.qs[Math.floor(Math.random() * g.qs.length)]; return mix({ sec: 'grammar', q: q[0], o: q[1], zh: q[2], why: q[3] || `「${g.p}」：${g.m}`, id: g.id }); };
  const some = (a, n) => shuffle([...a]).slice(0, n);
  const wordsOf = (i, f) => word.slice(START[i], START[i + 1]).filter(w => w && !/[〜（(]/.test(w.w) && f(w));
  const reading = w => mix({ sec: 'vocab', q: `【${w.w}】怎么读？`, o: readingSet(w), why: `${w.w}（${w.k}）：${w.m}`, id: w.id });
  const meaning = w => mix({ sec: 'vocab', q: `【${w.w}】是什么意思？`, o: [w.m, ...others(w, 3).map(y => y.m)], why: `${w.w}：${w.m}`, id: w.id });

  async function levelPaper(i) {
    const [t] = await Promise.all([loadTest(i), loadLevel(i), loadGram(i)]), F = t.fixed;
    return [
      ...some(F.vocab, 3).map(fixed('vocab', i)), ...some(t.pool.vocab, 4).map(pooled('vocab')), ...some(wordsOf(i, w => hasKanji(w.w)), 3).map(reading),
      ...some(F.grammar, 3).map(fixed('grammar', i)), ...some(t.pool.grammar, 3).map(pooled('grammar')), ...some(gram.slice(GSTART[i], GSTART[i + 1]), 4).map(cloze),
      ...F.reading.map(fixed('reading', i)), ...F.listening.map((r, n) => fixed('listening', i)([...r.slice(0, 5), n])),
    ];
  }
  // placement: 8 kana, then 10 questions a level until one level is not passed
  async function placeBlock(i) {
    if (i < 0) return some(K.HIRA_BASE, 4).concat(some(K.KATA_BASE, 4)).map(k => {
      const list = K.isKatakana(k) ? K.KATA_BASE : K.HIRA_BASE, r = K.romajiOf(k);
      const no = [...new Set(shuffle([...list]).map(K.romajiOf))].filter(v => v !== r).slice(0, 3);
      return mix({ sec: 'kana', q: `【${k}】怎么读？`, o: [r, ...no], why: `${k} 读 ${r}`, lv: -1 });
    });
    const [t] = await Promise.all([loadTest(i), loadLevel(i), loadGram(i)]);
    return [...some(wordsOf(i, w => hasKanji(w.w)), 4).map(reading), ...some(wordsOf(i, w => !hasKanji(w.w)), 2).map(meaning),
      ...some(t.pool.grammar, 2).map(pooled('grammar')), ...some(gram.slice(GSTART[i], GSTART[i + 1]), 2).map(cloze)].map(q => ({ ...q, lv: i }));
  }

  /* ---------- running ---------- */
  const show = () => { on = true; document.body.classList.add('study'); enter(); scrollTo(0, 0); };
  function wait(text) { show(); main.innerHTML = `<div class="lesson"><div class="end"><p class="muted">${text}</p><div class="row"><button class="btn" data-act="xleave">返回</button></div></div></div>`; }
  function failed(e, again) {
    console.error(e);
    main.innerHTML = '<div class="lesson"><div class="end"><h1>题目没有加载出来</h1><p class="muted">请检查网络后重试。</p><div class="row"><button class="btn main" data-act="xretry">重试</button><button class="btn" data-act="xleave">返回</button></div></div></div>';
    retry = again;
  }
  let retry = null, busy = false, from = 0, run = 0; // run changes when the test screen is closed
  async function start(kind, lv = null) {
    if (busy) return; busy = true; wait('正在出题…');
    const me = ++run;
    try {
      const qs = kind === 'level' ? await levelPaper(lv) : await placeBlock(-1);
      if (me !== run) return;
      x = { kind, lv, at: 0, ans: [], qs, secs: 0 };
      from = Date.now(); store(); draw();
    } catch (e) { if (me === run) { x = null; failed(e, () => start(kind, lv)); } }
    finally { if (me === run) busy = false; }
  }
  function resume() { run++; x = saved(); if (!x) return route(); from = Date.now(); show(); draw(); }
  const clock = () => { x.secs += Math.min(180, Math.round((Date.now() - from) / 1000)); from = Date.now(); };
  function leave() { run++; busy = false; A.stop(); if (x && !x.over) { clock(); store(); toast('测试已保存，可以稍后继续'); } x = null; on = false; document.body.classList.remove('study'); route(); }

  const text = t => (/[ぁ-ヺ]/.test(t) ? `<span lang="ja">${rubyG(t)}</span>` : rubyG(t)).replace(/【([^】]*)】/g, '<u>$1</u>').replace('（　）', '<span class="gap" role="img" aria-label="空格"></span>');
  const isJa = o => o.some(t => /[ぁ-ヺ]/.test(t)) || !o.some(t => /[；，……]|[词动问场数谓语频约这们说时间个么]/.test(bare(t)));
  const big = t => bare(t).length < 14;
  function body(q) {
    return `${q.p ? `<div class="passage" lang="ja">${rubyG(q.p)}</div>` : ''}${q.a ? `<div class="listen"><button class="play big" data-act="xplay" aria-label="播放录音">${ICON.play}</button><p class="fine">可以重复听</p></div>` : ''}
      <p class="xq">${text(q.q)}</p>${q.zh ? `<p class="muted">${rich(q.zh)}</p>` : ''}`;
  }
  function draw() {
    const q = x.qs[x.at], pick = x.ans[x.at], ja = isJa(q.o), place = x.kind === 'place', last = x.at === x.qs.length - 1, part = place ? (q.lv < 0 ? '五十音' : LEVELS[q.lv]) : SECS.find(k => k[0] === q.sec)[1];
    main.innerHTML = `<div class="lesson"><div class="study-top"><button class="icon" data-act="xleave" aria-label="暂停测试">${ICON.close}</button>
      <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${x.qs.length}" aria-valuenow="${x.at + 1}"><i style="width:${(x.at + 1) / x.qs.length * 100}%"></i></div><span class="fine">${place ? `第 ${x.at + 1} 题` : `${x.at + 1} / ${x.qs.length}`}</span></div>
      <div class="stage"><p class="hint">${part}</p>${body(q)}<div class="opts one${q.o.every(big) ? ' two2' : ''}" role="group" aria-label="选项">${q.o.map((o, i) => `<button class="opt${ja ? '' : ' zh'}" data-act="xpick" data-i="${i}" aria-pressed="${pick === i}"${ja ? ' lang="ja"' : ''}>${rubyG(o)}</button>`).join('')}</div></div>
      <div class="act"><div class="rates" style="grid-template-columns:1fr 2fr">${place ? '<button data-act="xskip">不会</button>' : `<button data-act="xback" ${x.at ? '' : 'disabled'}>上一题</button>`}<button class="o" data-act="xnext" ${pick == null && place ? 'disabled' : ''}>${last && !place ? '交卷' : '下一题'}</button></div></div></div>`;
    scrollTo(0, 0); A.stop();
    if (q.a && pref('auto')) playNow();
  }
  const play = async (i = x.at) => {
    const q = x.qs[i];
    if (q.a.length === 3) { const l = +q.a[0].slice(1); q.a = [l, (await loadTest(5 - l)).fixed.listening.findIndex(r => r[3] === q.script)]; } // a test saved by an older version
    return A.sayTest(...q.a);
  };
  const playNow = i => play(i).catch(() => toast('录音没有加载出来，请检查网络。'));
  function pick(i) {
    if (!(i < x.qs[x.at].o.length)) return;
    x.ans[x.at] = i; store();
    main.querySelectorAll('.opt').forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    $('[data-act=xnext]').disabled = false;
  }
  async function next(skip) {
    if (busy || !x) return;
    if (skip) x.ans[x.at] = -1;
    if (x.kind === 'place' && x.ans[x.at] == null) return;
    clock();
    if (x.at < x.qs.length - 1) { x.at++; store(); return draw(); }
    if (x.kind === 'level') {
      const left = x.qs.filter((_, i) => x.ans[i] == null).length;
      if (left && !x.warned) { x.warned = true; x.at = x.qs.findIndex((_, i) => x.ans[i] == null); store(); draw(); return toast(`还有 ${left} 题没答。再交一次就直接评分。`); }
      return finish();
    }
    const lv = x.qs[x.at].lv, ok = x.qs.filter((q, i) => q.lv === lv && x.ans[i] === q.r).length;
    if (ok < 7 || lv === 4) { x.to = ok >= 7 ? 4 : lv; return finish(); }
    busy = true; wait(`${lv < 0 ? '五十音' : LEVELS[lv]} 没问题，继续下一级…`);
    const me = run;
    try { const more = await placeBlock(lv + 1); if (me !== run) return; x.qs.push(...more); x.at++; store(); draw(); } catch (e) { if (me === run) failed(e, () => { draw(); next(); }); }
    finally { if (me === run) busy = false; }
  }

  /* ---------- result ---------- */
  function finish() {
    x.over = true; A.stop();
    const right = x.qs.filter((q, i) => x.ans[i] === q.r).length, n = x.qs.length, id = Date.now().toString(36);
    if (x.kind === 'level') {
      x.parts = SECS.map(([k]) => { const a = x.qs.map((q, i) => [q, x.ans[i]]).filter(v => v[0].sec === k); return [a.filter(v => v[1] === v[0].r).length, a.length]; });
      x.pass = right / n >= PASS.total && x.parts.every(p => p[0] / p[1] >= PASS.part);
      D.put('tests', 'L_' + id, [x.lv, right, n, ...x.parts.map(p => p[0]), x.secs, x.pass ? 1 : 0, Date.now()]);
    } else D.put('tests', 'P_' + id, [x.to, right, n, x.secs, Date.now()]);
    store(); result();
  }
  const wrongIds = () => [...new Set(x.qs.filter((q, i) => x.ans[i] !== q.r && q.id != null).map(q => q.id))];
  function result() {
    const right = x.qs.filter((q, i) => x.ans[i] === q.r).length, n = x.qs.length, bad = x.qs.map((q, i) => [q, x.ans[i], i]).filter(v => v[1] !== v[0].r), ids = wrongIds(), min = Math.max(1, Math.round(x.secs / 60));
    let head, note, act, bars;
    if (x.kind === 'level') {
      head = x.pass ? `${LEVELS[x.lv]} 通过了` : `${LEVELS[x.lv]} 还差一点`;
      const weak = SECS.filter((_, i) => x.parts[i][0] / x.parts[i][1] < PASS.part).map(k => k[1]);
      note = x.pass ? '这一级的基础已经稳了。' : right / n >= PASS.total ? `总分够了，但${weak.join('、')}偏弱，先补这一部分。` : '复习一段时间再来。词汇和语法题每次会换一批。';
      bars = SECS.map((k, i) => [k[1], ...x.parts[i]]);
      act = x.pass && x.lv < 4 && pref('level') <= x.lv ? `<button class="btn main" data-act="xlevel" data-v="${x.lv + 1}">开始学 ${LEVELS[x.lv + 1]}</button>` : '';
    } else {
      const kana = x.to < 0;
      head = kana ? '从五十音开始' : `建议从 ${LEVELS[x.to]} 开始`;
      bars = [...new Set(x.qs.map(q => q.lv))].map(l => { const a = x.qs.map((q, i) => [q, x.ans[i]]).filter(v => v[0].lv === l); return [l < 0 ? '五十音' : LEVELS[l], a.filter(v => v[1] === v[0].r).length, a.length]; });
      const top = bars[bars.length - 1];
      note = kana ? '假名还不熟，先花几天学五十音，后面会轻松很多。' : x.to === 4 && top[1] >= 7 ? '各级都答得不错，直接学 N1 查漏补缺。' : `${LEVELS[x.to]} 答对 ${top[1]} 题，不到 7 题，从这一级学最合适。`;
      act = `<button class="btn main" data-act="xlevel" data-v="${x.to}">${kana ? '开始学五十音' : `从 ${LEVELS[x.to]} 开始学`}</button>`;
    }
    main.innerHTML = `<div class="hero" style="padding-bottom:30px"><div class="wrap"><h1>${head}</h1><p style="margin-top:10px">${note}</p><div class="tiles"><div><b>${right} / ${n}</b><span>答对</span></div><div><b>${min}</b><span>分钟</span></div></div></div></div>
      <div class="wrap narrow"><section><h2>各部分得分</h2>${bars.map(([k, a, b]) => `<div class="score"><span>${k}</span><div class="bar" role="img" aria-label="${k} ${a} / ${b}"><i style="width:${a / b * 100}%"></i></div><span class="fine">${a} / ${b}</span></div>`).join('')}
      <div class="row" style="margin-top:20px">${act}${ids.length ? `<button class="btn" data-act="xadd">把答错的 ${ids.length} 个加入复习</button>` : ''}<button class="btn" data-act="xleave">返回</button></div>
      ${x.kind === 'level' ? `<p class="fine" style="margin-top:14px">通过标准：总分达到 ${PASS.total * 100}%，每部分不低于 ${PASS.part * 100}%。这是本页自己的标准，不等于 JLPT 的合格线。</p>` : ''}</section>
      <section style="padding-top:0"><h2>${bad.length ? `答错的 ${bad.length} 题` : '全部答对'}</h2><ol class="wrongs">${bad.map(([q, a, i]) => `<li>${q.p ? `<details><summary>看原文</summary><div class="passage" lang="ja">${rubyG(q.p)}</div></details>` : ''}
        ${q.a ? `<div class="row"><button class="btn small" data-act="xplay" data-i="${i}">再听一遍</button></div><details><summary>看录音文字</summary><div class="passage" lang="ja">${esc(q.script)}</div></details>` : ''}
        <p class="xq">${text(q.q)}</p>${a >= 0 && a != null ? `<p class="no2">你选的：<span lang="ja">${rubyG(q.o[a])}</span></p>` : '<p class="no2">没有作答</p>'}<p class="yes2">正确：<span lang="ja">${rubyG(q.o[q.r])}</span></p><p class="why">${rich(q.why)}</p></li>`).join('')}</ol></section></div>`;
    scrollTo(0, 0);
  }
  function addWrong(b) {
    const ids = wrongIds(), t = Date.now();
    for (const id of ids) { const c = card(id); setCard(id, c && c[0] < S.DONE ? S.rate(c, 'forget', t) : c ? [0, S.dueFor(0, t), Math.floor(t / 1000), c[3], c[4] + 1, t] : S.learn(t)); }
    b.disabled = true; b.textContent = `已加入 ${ids.length} 个，10 分钟后开始复习`;
  }
  function useLevel(i) {
    if (i < 0) { setPref('kanaSkip', false); setPref('level', 0); } else { setPref('kanaSkip', true); setPref('level', i); }
    x = null; on = false; document.body.classList.remove('study');
    toast(i < 0 ? '已安排五十音课程' : `已改为从 ${LEVELS[i]} 开始`);
    location.hash = 'today'; route();
  }

  /* ---------- the tests page ---------- */
  const records = () => Object.entries(D.all('tests')).filter(e => alive(e[1])).map(([k, r]) => ({ place: k[0] === 'P', r, t: r[r.length - 1] })).sort((a, b) => b.t - a.t);
  const passed = i => records().some(v => !v.place && v.r[0] === i && v.r[8]);
  function seen(i) {
    let n = 0; const all = START[i + 1] - START[i] + GSTART[i + 1] - GSTART[i];
    for (let k = START[i]; k < START[i + 1]; k++) if (card(k)) n++;
    for (let k = GSTART[i]; k < GSTART[i + 1]; k++) if (card('g' + k)) n++;
    return n / all;
  }
  const ready = () => { for (let i = pref('level'); i < 5; i++) if (seen(i) < 1) return -1; else if (!passed(i)) return i; return -1; };
  const day = t => { const d = new Date(t); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  function view() {
    const rec = records(), half = saved();
    main.innerHTML = `<div class="wrap narrow"><section><h1>测试</h1>${half ? `<div class="filled" style="text-align:left"><p style="padding-top:10px"><b>${half.kind === 'level' ? LEVELS[half.lv] + ' 升级测试' : '定级测试'}</b>还没做完，停在第 ${half.at + 1} 题。</p><div class="row" style="margin-top:10px"><button class="btn small main" data-act="xresume">继续</button><button class="btn small" data-act="xdrop">放弃</button></div></div>` : ''}
      <h2 style="margin-top:28px">定级测试</h2><p class="muted">不知道从哪一级学起？先测五十音，再从 N5 往上，每级 10 题，答对不到 7 题就停。遇到不会的直接点“不会”，结果更准。</p><p style="margin-top:14px"><button class="btn main" data-act="xplace">开始定级</button></p></section>
      <section style="padding-top:0"><h2>升级测试</h2><p class="muted">每级 30 题，包括词汇、语法、阅读和听力，大约 20 到 30 分钟。做完才显示答案，中途离开会保存。</p>
      <ul class="list" style="margin-top:14px">${LEVELS.map((l, i) => { const mine = rec.filter(v => !v.place && v.r[0] === i), best = mine.length ? Math.max(...mine.map(v => Math.round(v.r[1] / v.r[2] * 100))) : null; return `<li class="xrow"><b>${l}</b><span>${passed(i) ? '已通过' : mine.length ? '还没通过' : '没考过'}${best != null ? `，最好 ${best}%` : ''}<span class="fine">，学过 ${Math.floor(seen(i) * 100)}%</span></span><button class="btn small" data-act="xlevelgo" data-v="${i}">${mine.length ? '再考一次' : '开始'}</button></li>`; }).join('')}</ul>
      <p class="fine" style="margin-top:12px">词汇和语法题每次随机抽取。阅读和听力每级各 5 题，重考时会重复。</p><p style="margin-top:16px"><a href="#read-after">N1 之后还能考什么？</a></p></section>
      ${rec.length ? `<section style="padding-top:0"><h2>记录</h2><table><tr><th>日期</th><th>测试</th><th class="n">答对</th><th>结果</th></tr>${rec.slice(0, 20).map(v => `<tr><td>${day(v.t)}</td><td>${v.place ? '定级' : LEVELS[v.r[0]]}</td><td class="n">${v.r[1]} / ${v.r[2]}</td><td>${v.place ? (v.r[0] < 0 ? '五十音' : LEVELS[v.r[0]] + ' 起') : v.r[8] ? '通过' : '未通过'}</td></tr>`).join('')}</table></section>` : ''}</div>`;
  }

  function key(e) {
    if (!x || x.over) { if (e.key === 'Escape') leave(); return; }
    if (e.key === 'Escape') leave();
    else if (busy || !main.querySelector('.opt')) return; // the next questions are still loading
    else if (/^[1-4]$/.test(e.key)) pick(e.key - 1);
    else if (e.key === 'Enter') { if (e.target.closest('button') && e.target.matches(':focus-visible')) return; e.preventDefault(); next(); }
    else if ((e.key === 'p' || e.key === 'P') && x.qs[x.at].a) playNow();
  }
  return {
    view, key, ready, active: () => on, close: () => { if (on) { run++; busy = false; A.stop(); if (x && !x.over) { clock(); store(); } x = null; on = false; document.body.classList.remove('study'); } },
    act: {
      xplace: () => start('place'), xlevelgo: b => start('level', +b.dataset.v), xresume: resume, xdrop: () => { x = null; store(); view(); },
      xleave: leave, xpick: b => pick(+b.dataset.i), xnext: () => next(), xskip: () => next(true), xback: () => { if (x.at) { clock(); x.at--; store(); draw(); } },
      xplay: b => playNow(b.dataset.i == null ? x.at : +b.dataset.i), xadd: addWrong, xlevel: b => useLevel(+b.dataset.v), xretry: () => retry?.(),
    },
  };
}
