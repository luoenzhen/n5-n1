// Dialogues, everyday phrases, school texts and literature.
import * as S from './srs.js';
import * as A from './audio.js';
import * as D from './store.js';

const TABS = { talk: '会话', phrase: '常用语', school: '课文', lit: '名著', song: '歌曲', pro: '进阶' };
const GROUPS = { story: ['分级短文', '原创短文，从最简单的句子开始。'], school1: ['日本小学', '小学国语和音乐课本里常见的作品。'], school2: ['日本中学', '中学国语课本里常见的作品和古文。'] };

export function makeReader(ctx) {
  const { $, main, esc, rubyG, rich, bare, word, ensure, card, setCard, addLog, setPref, pref, alive, shuffle, toast, LEVELS, ICON, begin, loadLevel, hasKanji, ensureG, gram } = ctx;
  const files = {}, data = {};
  const load = n => files[n] ||= fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => (data[n] = d)).catch(e => { delete files[n]; throw e; });
  const state = { tab: 'talk', zh: true };
  let doc = null, run = 0, resume = null, quiz = null;
  const small = ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"');
  const done = id => { const r = D.get('read', id); return alive(r) ? r : null; };
  const doneCount = () => Object.values(D.all('read')).filter(alive).length;
  const failed = again => { main.innerHTML = `<div class="wrap"><section><h1>内容没有加载出来</h1><p class="muted" style="margin:10px 0">请检查网络后重试。</p><button class="btn main" data-act="${again}">重试</button></section></div>`; };

  /* ---------- lists ---------- */
  const row = (id, ja, zh, sub, lv) => `<li><button class="it rd" data-act="ropen" data-id="${id}"><span class="lvl2">${lv}</span><span><span class="w"${ja ? ' lang="ja"' : ''}>${ja ? rubyG(ja) : esc(zh)}</span><span class="fine">${ja ? esc(zh) + (sub ? `，${esc(sub)}` : '') : esc(sub)}</span></span><span class="st">${done(id) ? '读过' : ''}</span></button></li>`;
  async function view() {
    leave();
    const t = state.tab;
    main.innerHTML = `<div class="wrap narrow"><section><h1>课文</h1><div class="seg" role="group" aria-label="类别" style="margin:16px 0">${Object.entries(TABS).map(([k, v]) => `<button data-act="rtab" data-v="${k}" aria-pressed="${t === k}">${v}</button>`).join('')}</div><div id="rlist"><p class="loading">正在加载…</p></div></section></div>`;
    let html;
    try {
      if (t === 'talk') html = `<p class="muted">林雨从上海来到东京留学。跟着她过一年，每集一个真实场景：先听，再跟读，最后扮演角色。</p><ul class="list">${(await load('talks')).map(e => row(e.id, '', `${e.no}. ${e.t}`, e.key.zh, e.lv)).join('')}</ul>`;
      else if (t === 'phrase') html = `<p class="muted">出门就能用的一百句，按场景分好。可以整组加入每天的复习。</p><ul class="list">${(await load('phrases')).map((g, i) => { const n = g.items.filter((_, k) => card('p' + (i * 10 + k))).length; return `<li><button class="it rd" data-act="ropen" data-id="p${i}"><span class="lvl2">${g.items.length} 句</span><span><span class="w">${esc(g.name)}</span><span class="fine" lang="ja">${esc(bare(g.items[0][0]))} ${esc(bare(g.items[1][0]))}</span></span><span class="st">${n ? `在复习 ${n}` : ''}</span></button></li>`; }).join('')}</ul>`;
      else if (t === 'song') html = await songList();
      else if (t === 'pro') html = proList(await load('pro'));
      else {
        const all = await load('texts'), list = g => `<ul class="list">${all.filter(x => x.g === g).map(x => row(x.id, x.t, x.tz, x.by, x.lv)).join('')}</ul>`;
        html = t === 'lit' ? `<p class="muted">日本近代文学的名段，多数也在高中国语课本里。原文难，先看译文再听朗读也可以。</p>${list('lit')}` : Object.entries(GROUPS).map(([g, [n, d]]) => `<h2 style="margin-top:26px">${n}</h2><p class="muted">${d}</p>${list(g)}`).join('') + '<p class="fine" style="margin-top:18px">现行课本里仍受版权保护的作品没有收录。名篇都是节选，原文来自青空文库。</p>';
      }
    } catch { if ($('#rlist') && state.tab === t) failed('rview'); return; }
    if ($('#rlist') && state.tab === t) $('#rlist').innerHTML = html;
  }

  /* ---------- one text ---------- */
  async function open(id) {
    leave(); doc = null;
    if (id === 'lyric') return lyricPage();
    if (id === 'after') return afterPage();
    if (id[0] === 'z') return setPage(id);
    if (id[0] === 'w') return writePage(id);
    if (id[0] === 'q') return songPage(+id.slice(1));
    main.innerHTML = '<p class="loading">正在加载…</p>';
    const kind = id[0] === 'p' ? 'phrases' : id[0] === 'e' ? 'talks' : /[bx]/.test(id[0]) ? 'pro' : 'texts', me = ++run;
    let all; try { all = await load(kind); } catch { if (me === run) failed('rretry'); return; }
    if (me !== run) return;
    if (kind === 'phrases') return scene(+id.slice(1));
    if (kind === 'pro') all = id[0] === 'b' ? all.talks : all.texts;
    const x = all.find(v => v.id === id); if (!x) { location.replace('#read'); return; }
    const talk = kind === 'talks' || id[0] === 'b', pro = kind === 'pro';
    doc = { id, x, talk, role: '', lines: x.lines.map(l => talk ? { who: l[0], ja: l[1], zh: l[2] } : { ja: l[0], zh: l[1] }) };
    quiz = x.quiz.map(q => ({ q: q[0], o: shuffle(q[1].map((t, i) => [t, i === 0])), why: q[2], zh: q[3] || '', pick: null }));
    state.tab = pro ? 'pro' : talk ? 'talk' : x.g === 'lit' ? 'lit' : x.g === 'song' ? 'song' : 'school';
    const links = talk ? x.words.map(w => [w[3], w[0], w[1], w[2]]) : x.words.map(i => [i]);
    main.innerHTML = `<div class="wrap narrow reader${state.zh ? '' : ' nozh'}"><section>
      <p><a class="back" href="#read">返回列表</a></p>
      ${talk ? `<h1>${esc(x.t)}</h1><p class="muted" style="margin-top:8px">${pro ? x.c : `第 ${x.no} 集`}，${x.lv}</p><p style="margin-top:10px">${esc(x.scene)}</p>` : `<h1 lang="ja">${rubyG(x.t)}</h1><p class="muted" style="margin-top:8px">${esc(x.tz)}，${esc(x.by)}，约 ${x.lv}${x.src ? '（节选）' : ''}</p><p style="margin-top:10px">${rich(x.d)}</p>`}
      <div class="tool"><button class="btn small main" data-act="rplay" id="rplay">连续朗读</button><button class="btn small" data-act="rfuri" aria-pressed="${pref('furi')}">假名</button><button class="btn small" data-act="rzh" aria-pressed="${state.zh}">译文</button>
      ${talk ? `<label class="role">我来扮演 <select id="rrole"><option value="">不扮演</option>${Object.entries(x.roles).map(([k, r]) => `<option value="${k}">${esc(r[1])}</option>`).join('')}</select></label>` : ''}</div>
      <p class="hint" id="rhint" role="status" hidden></p>
      <div class="lines${talk ? ' talk' : ''}">${doc.lines.map((l, i) => `<button class="ln${talk ? ' who-' + (l.who === 'L' ? 'me' : 'other') : ''}" data-act="rline" data-i="${i}">${talk ? `<span class="who">${esc(x.roles[l.who][1])}</span>` : ''}<span class="ja" lang="ja">${rubyG(l.ja)}</span><span class="zh">${esc(l.zh)}</span></button>`).join('')}</div>
      <p class="fine">点一句就读那一句。</p></section>
      ${talk ? `<section class="flat"><h2>这一集的重点</h2><div class="filled" style="text-align:left"><div class="row" style="padding-top:8px;flex-wrap:nowrap"><p class="sent" lang="ja" style="flex:1">${rubyG(x.key.ja)}</p><button class="icon" data-act="rkey" aria-label="朗读重点句">${small}</button></div><p>${esc(x.key.zh)}</p><p class="muted" style="margin-top:8px">${rich(x.key.d)}</p></div>
        ${x.notes.map(n => `<p class="note"><b lang="ja">${rubyG(n[0])}</b><br>${rich(n[1])}</p>`).join('')}<p class="note"><b>在日本</b><br>${rich(x.tip)}</p></section>` : ''}
      ${links.length ? `<section class="flat"><h2>生词</h2><div id="rwords"><p class="muted">正在加载…</p></div></section>` : ''}
      <section class="flat"><h2>${talk ? '小练习' : '读懂了吗'}</h2><div id="rquiz"></div></section></div>`;
    drawQuiz();
    if (links.length) drawWords(links, me);
  }
  async function drawWords(links, me) {
    const ids = links.map(l => l[0]).filter(i => i >= 0);
    try { await Promise.all(ids.map(ensure)); } catch { if (me === run && $('#rwords')) $('#rwords').innerHTML = '<p class="muted">生词没有加载出来。</p>'; return; }
    if (me !== run || !$('#rwords')) return;
    doc.ids = ids;
    const fresh = ids.filter(i => !card(i)).length;
    $('#rwords').innerHTML = `${ids.length ? `<p style="margin-bottom:10px"><button class="btn small" data-act="radd" ${fresh ? '' : 'disabled'}>${fresh ? `把 ${fresh} 个生词加入复习` : '生词都在复习里了'}</button></p>` : ''}<ul class="list">${links.map(l => { const w = l[0] >= 0 ? word[l[0]] : null, c = w && card(w.id); return `<li><button class="it" ${w ? `data-act="open" data-id="${w.id}"` : 'data-act="rnone"'}><span><span class="w" lang="ja">${esc(w ? w.w : l[1])}</span><span class="k" lang="ja">${esc(w ? w.k : l[2])}</span></span><span class="m">${esc(l[3] || w.m)}</span><span class="st">${c ? (c[0] === S.DONE ? '已掌握' : '在复习') : ''}</span></button></li>`; }).join('')}</ul>`;
  }
  function drawQuiz() {
    const box = $('#rquiz'); if (!box) return;
    const left = quiz.filter(q => q.pick == null).length, right = quiz.filter(q => q.pick != null && q.o[q.pick][1]).length;
    box.innerHTML = quiz.map((q, n) => { const ja = q.o.every(o => /[ぁ-ヺ]/.test(o[0])) || /（　）/.test(q.q); return `<div class="rq"><p class="xq">${/[ぁ-ヺ]/.test(q.q) && !/[？?]$/.test(q.q) ? `<span lang="ja">${rubyG(q.q).replace('（　）', '<span class="gap" role="img" aria-label="空格"></span>')}</span>` : rich(q.q)}</p>${q.zh ? `<p class="muted">${esc(q.zh)}</p>` : ''}
      <div class="opts one${q.o.every(o => bare(o[0]).length < 12) ? ' two2' : ''}${q.pick != null ? ' over' : ''}">${q.o.map((o, i) => `<button class="opt${ja ? '' : ' zh'}${q.pick != null && o[1] ? ' yes' : q.pick === i ? ' no' : ''}" data-act="rpick" data-n="${n}" data-i="${i}"${ja ? ' lang="ja"' : ''}${q.pick != null ? ' disabled' : ''}>${ja ? rubyG(o[0]) : rich(o[0])}</button>`).join('')}</div>${q.pick != null ? `<p class="why">${rich(q.why)}</p>` : ''}</div>`; }).join('') + (left ? '' : `<p class="verdict good" style="margin-top:18px;text-align:left">答对 ${right} / ${quiz.length} 题，已记为读过。</p><p><button class="btn small" data-act="rnext">读下一篇</button></p>`);
  }
  function pick(b) {
    const q = quiz[+b.dataset.n]; if (!q || q.pick != null) return;
    q.pick = +b.dataset.i;
    if (quiz.every(v => v.pick != null)) D.put('read', doc.id, [1, quiz.filter(v => v.o[v.pick][1]).length, quiz.length, Date.now()]);
    drawQuiz();
  }

  /* ---------- reading aloud ---------- */
  const speakLine = i => A.sayLine(doc.id, i);
  const mark = i => main.querySelectorAll('.ln').forEach((e, k) => e.classList.toggle('on', k === i));
  const hint = t => { const h = $('#rhint'); if (h) { h.hidden = !t; h.innerHTML = t || ''; } };
  const bad = () => toast('朗读没有加载出来，请检查网络。');
  function halt() { run++; resume?.(false); resume = null; A.stop(); const b = $('#rplay'); if (b) b.textContent = '连续朗读'; main.querySelectorAll('.ln').forEach(e => e.classList.remove('on', 'mine')); hint(''); }
  async function playAll() {
    if (!doc) return; if (doc.playing) { doc.playing = false; return halt(); }
    const d = doc, me = ++run; d.playing = true; $('#rplay').textContent = '停止'; A.unlock();
    main.querySelectorAll('.ln').forEach((e, i) => e.classList.toggle('mine', !!d.role && d.lines[i].who === d.role));
    try {
      for (let i = 0; i < d.lines.length; i++) {
        if (me !== run) return;
        mark(i); main.querySelectorAll('.ln')[i]?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
        if (d.role && d.lines[i].who === d.role) {
          hint('轮到你了，看着中文说出来。<button class="btn small main" data-act="rsaid">说完了</button>');
          if (!await new Promise(r => { resume = r; }) || me !== run) return;
          resume = null; hint(''); main.querySelectorAll('.ln')[i]?.classList.remove('mine'); // show the original, then read it for comparison
        }
        await speakLine(i); if (me !== run) return;
        await new Promise(r => setTimeout(r, 350));
      }
    } catch { if (me === run) bad(); }
    if (me === run) { d.playing = false; halt(); }
  }
  function sayOne(i) {
    if (doc.playing) { doc.playing = false; halt(); }
    const me = ++run, el = main.querySelectorAll('.ln')[i]; mark(i); el?.classList.add('seen'); A.unlock();
    speakLine(i).then(() => { if (me === run) mark(-1); }, bad);
  }
  function leave() { if (doc?.playing) doc.playing = false; run++; resume?.(false); resume = null; A.stop(); }

  /* ---------- phrases ---------- */
  function scene(n) {
    const g = data.phrases[n]; if (!g) { location.replace('#read'); return; }
    doc = null; state.tab = 'phrase';
    const ids = g.items.map((_, i) => 'p' + (n * 10 + i)), fresh = ids.filter(i => !card(i)).length;
    main.innerHTML = `<div class="wrap narrow reader"><section><p><a class="back" href="#read">返回列表</a></p><h1>${esc(g.name)}</h1>
      <div class="tool"><button class="btn small main" data-act="paddall" data-n="${n}" ${fresh ? '' : 'disabled'}>${fresh ? `把 ${fresh} 句加入复习` : '都在复习里了'}</button><button class="btn small" data-act="pdrill" data-n="${n}">练习这一组</button><button class="btn small" data-act="rfuri" aria-pressed="${pref('furi')}">假名</button></div>
      <ul class="ex phr">${g.items.map((p, i) => `<li><p lang="ja">${rubyG(p[0])}</p><button class="icon" data-act="psay" data-id="${ids[i]}" aria-label="朗读">${small}</button><p class="zh"><b>${esc(p[1])}</b><br>${rich(p[2])}</p></li>`).join('')}</ul></section></div>`;
  }
  const phrase = id => { const n = +id.slice(1), g = data.phrases[Math.floor(n / 10)], p = g.items[n % 10]; return { id, n, ja: p[0], zh: p[1], note: p[2], scene: g.name }; };
  const allPhrases = () => data.phrases.flatMap((g, i) => g.items.map((_, k) => phrase('p' + (i * 10 + k))));
  async function sayPhrase(id) { const still = A.cue(); await load('phrases'); if (!still()) return false; const n = +id.slice(1), g = Math.floor(n / 10); run++; return A.sayLine('p' + g, n % 10); }

  /* ---------- songs ---------- */
  const DECADES = [['90', '90 年代'], ['00', '00 年代'], ['10', '10 年代']];
  async function songList() {
    const [songs, texts] = await Promise.all([load('songs'), load('texts')]);
    return `<p class="muted">流行歌的歌词受版权保护，这里不放全文，只介绍歌曲、讲解歌名和相关单词，并附上听歌和查歌词的链接。</p>
      <div class="filled" style="text-align:left"><p style="padding-top:10px"><b>想逐句学一首歌？</b>把手上的歌词贴进来，自动标出里面的生词。歌词只留在这个浏览器里。</p><p style="margin-top:10px"><a class="btn small main" href="#read-lyric">贴歌词学习</a></p></div>
      ${DECADES.map(([d, n]) => `<h2 style="margin-top:28px">${n}</h2><ul class="list">${songs.map((x, i) => x.d === d ? `<li><button class="it rd" data-act="ropen" data-id="q${i}"><span class="lvl2">${x.y}</span><span><span class="w" lang="ja">${esc(x.t)}</span><span class="fine" lang="ja">${esc(x.by)}</span></span><span class="st">${done('q' + i) ? '学过' : ''}</span></button></li>` : '').join('')}</ul>`).join('')}
      <h2 style="margin-top:28px">老歌和童谣</h2><p class="muted">版权已到期，有全文、朗读和译文。</p><ul class="list">${texts.filter(x => x.g === 'song' || ['s1', 's2', 's3'].includes(x.id)).map(x => row(x.id, x.t, x.tz, x.by, x.lv)).join('')}</ul>`;
  }
  async function songPage(n) {
    const me = ++run; main.innerHTML = '<p class="loading">正在加载…</p>';
    let x; try { x = (await load('songs'))[n]; if (x?.g >= 0) await ensureG('g' + x.g); } catch { if (me === run) failed('rretry'); return; }
    if (me !== run) return; if (!x) { location.replace('#read'); return; }
    state.tab = 'song'; doc = { id: 'q' + n, song: true };
    const find = encodeURIComponent(x.t + ' ' + x.by), name = encodeURIComponent(x.t), g = x.g >= 0 ? gram[x.g] : null;
    main.innerHTML = `<div class="wrap narrow reader"><section><p><a class="back" href="#read">返回列表</a></p><h1 lang="ja">${esc(x.t)}</h1><p class="muted" lang="ja" style="margin-top:8px">${esc(x.k)}</p><p style="margin-top:6px"><b lang="ja">${esc(x.by)}</b>，${x.y} 年</p><p style="margin-top:14px">${rich(x.about)}</p>
      <p class="note" style="margin-top:14px"><b>歌名里的日语</b><br>${rich(x.note)}</p>
      <div class="row" style="margin-top:16px"><a class="btn small main" href="https://www.youtube.com/results?search_query=${find}" target="_blank" rel="noopener">在 YouTube 听</a><a class="btn small" href="https://open.spotify.com/search/${find}" target="_blank" rel="noopener">在 Spotify 听</a><a class="btn small" href="https://www.uta-net.com/search/?Keyword=${name}&Aselect=2&Bselect=3" target="_blank" rel="noopener">在歌ネット查歌词</a></div>
      <p class="fine" style="margin-top:10px">链接打开的是搜索结果，请选官方版本。看歌词时可以把不懂的部分贴到<a href="#read-lyric">贴歌词学习</a>里查生词。</p></section>
      ${g ? `<section class="flat"><h2>可以顺便学的语法</h2><ul class="list glist"><li><button class="it" data-act="open" data-id="${g.id}"><span><span class="w" lang="ja">${esc(bare(g.p))}</span></span><span class="m">${esc(bare(g.m))}</span><span class="st"></span></button></li></ul></section>` : ''}
      <section class="flat"><h2>听歌前先记这些词</h2><p class="muted" style="margin-bottom:10px">和这首歌的主题有关的词。</p><div id="rwords"><p class="muted">正在加载…</p></div></section>
      <section class="flat"><button class="btn" data-act="rheard" ${done(doc.id) ? 'disabled' : ''}>${done(doc.id) ? '已记为学过' : '这首学过了'}</button></section></div>`;
    drawWords(x.words.map(i => [i]), me);
  }

  /* ---------- lyrics the learner brings: kept in this browser, never sent anywhere ---------- */
  const LY = 'jp-lyrics-1';
  const lyrics = () => { try { const v = JSON.parse(localStorage.getItem(LY)); return Array.isArray(v) ? v.filter(x => typeof x?.t === 'string' && typeof x.x === 'string') : []; } catch { return []; } };
  const keep = v => { try { localStorage.setItem(LY, JSON.stringify(v)); return true; } catch { return false; } };
  let index = null;
  async function wordIndex() {
    if (index) return index;
    await Promise.all([0, 1, 2, 3, 4, 5].map(loadLevel));
    const exact = new Map(), stem = new Map();
    for (const w of word) {
      const t = w.w.replace(/〜/g, ''), kana = !/[一-鿿々ァ-ヺ]/.test(t);
      if (!t || (kana && t.length < 3)) continue;
      const old = exact.get(t), affix = v => /〜/.test(v.w) || /^……/.test(v.m) || /^(接尾|接頭|造)/.test(v.p); // a full word wins over a prefix, suffix or counter
      if (!old || (affix(old) && !affix(w))) exact.set(t, w);
      if (hasKanji(t) && /動[12]|イ形/.test(w.p)) { const b = t.slice(0, -1); if (hasKanji(b)) (stem.get(b) || stem.set(b, []).get(b)).push(w); }
    }
    return (index = { exact, stem });
  }
  // longest dictionary word at each position; verbs and adjectives also match by their unchanging part
  function split(line, { exact, stem }) {
    const out = []; let plain = '';
    for (let i = 0; i < line.length;) {
      let hit = null;
      for (let n = Math.min(9, line.length - i); n > 0 && !hit; n--) {
        const t = line.slice(i, i + n), e = exact.get(t);
        const after = line[i + n] || '', verb = stem.has(t) && /[ぁ-ゖ]/.test(after);
        if (e && !(n === 1 && !hasKanji(t)) && !(verb && !/[はがをにでとのもへやよねか]/.test(after))) hit = [t, e];
        else if (verb) { const c = stem.get(t); hit = [t, c.find(w => w.w[n] === line[i + n]) || c[0]]; }
      }
      if (hit) { if (plain) out.push([plain]); plain = ''; out.push(hit); i += hit[0].length; } else plain += line[i++];
    }
    if (plain) out.push([plain]);
    return out;
  }
  function over(t, w) { // reading above the kanji of a matched word
    if (!hasKanji(t)) return esc(t);
    let a = w.w, k = w.k; while (a.length > 1 && a.slice(-1) === k.slice(-1)) { a = a.slice(0, -1); k = k.slice(0, -1); }
    return t.startsWith(a) ? `<ruby>${esc(a)}<rp>(</rp><rt>${esc(k)}</rt><rp>)</rp></ruby>${esc(t.slice(a.length))}` : esc(t);
  }
  async function lyricPage(at = -1) {
    const me = ++run, all = lyrics(), cur = all[at]; state.tab = 'song'; doc = { id: 'lyric', song: true };
    main.innerHTML = `<div class="wrap narrow reader"><section><p><a class="back" href="#read">返回列表</a></p><h1>贴歌词学习</h1><p class="muted" style="margin-top:8px">贴上你自己找到的日文歌词，每行一句。内容只保存在这个浏览器里，不会上传，也不包含在备份里。</p>
      ${all.length ? `<h2 style="margin-top:24px">我的歌词</h2><ul class="list">${all.map((v, i) => `<li class="xrow lyr"><button class="link" data-act="lopen" data-i="${i}" lang="ja">${esc(v.t)}</button><button class="link" data-act="ldel" data-i="${i}" aria-label="删除 ${esc(v.t)}">删除</button></li>`).join('')}</ul>` : ''}
      <label for="ltitle" style="display:block;margin-top:22px">歌名</label><input id="ltitle" class="lin" maxlength="60" value="${esc(cur?.t || '')}"><label for="ltext" style="display:block;margin-top:12px">歌词</label><textarea id="ltext" rows="8" spellcheck="false" lang="ja" maxlength="6000">${esc(cur?.x || '')}</textarea>
      <p style="margin-top:12px"><button class="btn main" data-act="lgo">分析生词</button></p></section><div id="lout"></div></div>`;
    if (cur) analyse(cur.x, me);
  }
  async function analyse(text, me) {
    const out = $('#lout'); out.innerHTML = '<p class="muted">正在查词…</p>';
    let ix; try { ix = await wordIndex(); } catch { if (me === run) out.innerHTML = '<p class="muted">词库没有加载出来，请检查网络。</p>'; return; }
    if (me !== run) return;
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 200).map(l => [l, split(l, ix)]), ids = [...new Set(lines.flatMap(l => l[1].filter(p => p[1]).map(p => p[1].id)))];
    if (!lines.some(l => /[ぁ-ヺ一-鿿]/.test(l[0]))) { out.innerHTML = '<p class="muted">没有找到日文，请检查贴进来的内容。</p>'; return; }
    out.innerHTML = `<section class="flat"><h2>逐句看</h2><p class="fine" style="margin-bottom:8px">点带下划线的词看意思。自动识别，同形词和活用形偶尔会认错。</p><div class="lyrics" lang="ja">${lines.map(([l, ps]) => `<p>${ps.map(p => p[1] ? `<button class="tok" data-act="open" data-id="${p[1].id}">${over(p[0], p[1])}</button>` : esc(p[0])).join('')}${A.hasVoice() ? `<button class="icon tiny" data-act="sent" data-t="${esc(l)}" aria-label="朗读这一句">${small}</button>` : ''}</p>`).join('')}</div></section>
      <section class="flat"><h2>里面的单词</h2><div id="rwords"></div></section>`;
    if (ids.length) drawWords(ids.sort((a, b) => a - b).map(i => [i]), me); else $('#rwords').innerHTML = '<p class="muted">词库里没有找到对应的词。</p>';
    out.scrollIntoView({ block: 'start' });
  }

  /* ---------- after N1: exams, business, natural speech, reading between the lines, writing ---------- */
  const item = (id, t, sub, mark) => `<li><button class="it rd" data-act="ropen" data-id="${id}"><span class="lvl2">${mark}</span><span><span class="w">${rich(t)}</span><span class="fine">${rich(sub)}</span></span><span class="st">${done(id) ? (id[0] === 'z' ? `${done(id)[1]}/${done(id)[2]}` : id[0] === 'w' ? '练过' : '读过') : ''}</span></button></li>`;
  const SKILLS = [['敬语', '尊敬语、自谦语不混用。', ['z1']], ['商务日语', '会议、谈判、电话、拜访、汇报。', ['b1', 'b2', 'b3', 'b4', 'b5', 'z2']], ['自然口语', '朋友和同事之间真正怎么说。', ['b6', 'b7']], ['言外之意', '听懂没说出口的意思。', ['b8', 'b9', 'b10', 'z3']], ['高级阅读', '社论、论文、评论和演讲。', ['x1', 'x2', 'x3', 'x4']], ['高级写作', '邮件、报告、小论文，写完对照参考答案。', ['w1', 'w2', 'w3', 'w4', 'z8']], ['语言综合和汉字', '母语者考试的常见题。', ['z4', 'z7', 'z5', 'z6']]];
  const find = (p, id) => [...p.talks, ...p.texts, ...p.sets, ...p.write].find(x => x.id === id);
  const line = (p, id) => { const x = find(p, id); return item(id, x.t, x.d && id[0] !== 'x' ? x.d : x.scene || x.tz, { b: '会话', x: '阅读', z: `${x.quiz?.length} 题`, w: '写作' }[id[0]]); };
  function proList(p) {
    return `<p class="muted">过了 N1 以后学什么？JLPT 不考说和写，所以合格了也未必能流畅交流。这里按能力分成七类，都在 N1 之后的考试和工作里用得上。</p>
      <div class="filled" style="text-align:left"><p style="padding-top:10px"><b>N1 之后还能考什么？</b>五种考试的等级、内容和准备方法，还有推荐路线。</p><p style="margin-top:10px"><a class="btn small main" href="#read-after">看考试介绍</a></p></div>
      ${SKILLS.map(([n, d, ids]) => `<h2 style="margin-top:28px">${n}</h2><p class="muted">${d}</p><ul class="list">${ids.map(i => line(p, i)).join('')}</ul>`).join('')}<p class="fine" style="margin-top:18px">高级单词和语法在“词库”和“语法”的“高级”里，文学作品在“名著”里。</p>`;
  }
  async function pro(id) { const me = ++run; main.innerHTML = '<p class="loading">正在加载…</p>'; let p; try { p = await load('pro'); } catch { if (me === run) failed('rretry'); return null; } if (me !== run) return null; state.tab = 'pro'; const x = id && find(p, id); if (id && !x) { location.replace('#read'); return null; } doc = { id: id || 'after', x, song: true }; return [p, x]; }
  async function afterPage() {
    const r = await pro(); if (!r) return; const p = r[0], step = (a, b) => `<li><b>${a}</b><span>${b}</span></li>`;
    main.innerHTML = `<div class="wrap narrow reader"><section><p><a class="back" href="#read">返回列表</a></p><h1>N1 之后考什么</h1><p class="muted" style="margin-top:8px">N1 是 JLPT 的最高级，但不是日语的终点。</p>
      <h2 style="margin-top:26px">推荐路线</h2><ol class="route">${step('N5 → N4', '基础日语')}${step('N3 → N2', '独立交流')}${step('N1', '高级理解能力')}${step('BJT J1+，J.TEST 特A级', '高级实用和商务日语')}${step('日本语检定 1 级，汉检 1 级', '挑战母语者级别的考试')}</ol><p class="fine">想考日本的大学，走 EJU 这条线，不必等到 N1。</p></section>
      <section class="flat"><h2>五种考试</h2>${p.exams.map(e => `<div class="exam"><h3>${esc(e.n)}</h3><p class="fine" lang="ja">${esc(e.ja)}</p><p style="margin-top:8px">${rich(e.d)}</p><dl><dt>最高</dt><dd>${esc(e.top)}</dd><dt>适合</dt><dd>${esc(e.who)}</dd><dt>考什么</dt><dd>${esc(e.parts.join('；'))}</dd></dl><p class="fine" style="margin-top:8px">在这里准备：</p><ul class="list">${e.use.map(i => line(p, i)).join('')}</ul><p style="margin-top:8px"><a href="${esc(e.url)}" target="_blank" rel="noopener">官方网站</a></p></div>`).join('')}<p class="fine" style="margin-top:14px">等级和分数是 2026 年 12 月查到的，报名前请以官方网站为准。这里的练习是按各考试的方向编写的，不是真题。</p></section>
      <section class="flat"><h2>N1 和真正精通之间</h2><p>JLPT 只考读和听。要流畅地和日本人交流，还要补这几样：</p><ul class="gaps">${SKILLS.slice(0, 6).map(([n, d]) => `<li><b>${n}</b>：${d}</li>`).join('')}</ul><p style="margin-top:12px"><a class="btn main" href="#read" data-act="rtab" data-v="pro">去练习</a></p></section></div>`;
  }
  const mark2 = t => rubyG(t).replace('（　）', '<span class="gap" role="img" aria-label="空格"></span>').replace(/【([^】]*)】/g, '<u>$1</u>');
  async function setPage(id, only) {
    const r = await pro(id); if (!r) return; const x = r[1], qs = only || x.quiz; doc.all = x.quiz;
    doc.qs = shuffle([...qs]).map(q => ({ src: q, q: q[0], o: shuffle(q[1].map((t, i) => [t, i === 0])), why: q[2], zh: q[3], pick: null })); doc.redo = !!only;
    main.innerHTML = `<div class="wrap narrow reader"><section><p><a class="back" href="#read">返回列表</a></p><h1>${rich(x.t)}</h1><p class="muted" style="margin-top:8px">${x.c}，对应 ${esc(x.e)}</p><p style="margin-top:10px">${rich(x.d)}</p><div id="zq"></div></section></div>`; scrollTo(0, 0); drawSet();
  }
  function drawSet() {
    const box = $('#zq'), qs = doc.qs, right = qs.filter(q => q.pick != null && q.o[q.pick][1]).length, left = qs.filter(q => q.pick == null).length;
    box.innerHTML = qs.map((q, n) => { const jq = /[ぁ-ヺ]/.test(q.q) && !/[？?]$/.test(q.q.replace(/[ぁ-ヺ].*は？$/, '')) || /（　）|【/.test(q.q), j = q.o.some(o => /[ぁ-ヺ]/.test(o[0])); return `<div class="rq"><p class="xq"><span class="fine">${n + 1}. </span>${jq ? `<span lang="ja">${mark2(q.q)}</span>` : rich(q.q)}</p>${q.zh && !q.q.includes(q.zh) ? `<p class="muted">${rich(q.zh)}</p>` : ''}<div class="opts one${q.o.every(o => bare(o[0]).length < 12) ? ' two2' : ''}${q.pick != null ? ' over' : ''}">${q.o.map((o, i) => `<button class="opt${j ? '' : ' zh'}${q.pick != null && o[1] ? ' yes' : q.pick === i ? ' no' : ''}" data-act="zpick" data-n="${n}" data-i="${i}"${j ? ' lang="ja"' : ''}${q.pick != null ? ' disabled' : ''}>${rubyG(o[0])}</button>`).join('')}</div>${q.pick != null ? `<p class="why">${rich(q.why)}</p>` : ''}</div>`; }).join('')
      + (left ? `<p class="fine" style="margin-top:14px">还有 ${left} 题</p>` : `<p class="verdict good" style="margin-top:18px;text-align:left" role="status">答对 ${right} / ${qs.length} 题</p><div class="row">${right < qs.length ? '<button class="btn main" data-act="zredo">只做错的</button>' : ''}<button class="btn" data-act="zagain">全部再做一遍</button></div>`);
  }
  function zpick(b) {
    const q = doc.qs[+b.dataset.n]; if (!q || q.pick != null) return; q.pick = +b.dataset.i;
    if (!doc.redo && doc.qs.every(v => v.pick != null)) D.put('read', doc.id, [1, doc.qs.filter(v => v.o[v.pick][1]).length, doc.qs.length, Date.now()]);
    drawSet();
  }
  const DR = 'jp-drafts-1', drafts = () => { try { const v = JSON.parse(localStorage.getItem(DR)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  async function writePage(id) {
    const r = await pro(id); if (!r) return; const x = r[1], mine = drafts();
    main.innerHTML = `<div class="wrap narrow reader${state.zh ? '' : ' nozh'}"><section><p><a class="back" href="#read">返回列表</a></p><h1>${rich(x.t)}</h1><p class="muted" style="margin-top:8px">${esc(x.e)}</p><p style="margin-top:10px">${rich(x.d)}</p>
      <h2 style="margin-top:24px">结构</h2><ol class="steps">${x.steps.map(s => `<li>${rich(s)}</li>`).join('')}</ol></section>
      <section class="flat"><h2>范文</h2><ul class="ex phr">${x.lines.map((l, i) => `<li><p lang="ja">${rubyG(l[0])}</p><button class="icon" data-act="wsay" data-i="${i}" aria-label="朗读">${small}</button><p class="zh">${rich(l[1])}</p></li>`).join('')}</ul></section>
      <section class="flat"><h2>好用的表达</h2>${x.notes.map(n => `<p class="note"><b lang="ja">${rubyG(n[0])}</b><br>${rich(n[1])}</p>`).join('')}</section>
      <section class="flat"><h2>动笔写</h2><p class="muted">先自己写，再对照。草稿只留在这个浏览器里。</p>${x.tasks.map((t, i) => { const v = mine[id + i] || ''; return `<div class="task"><p style="margin-top:20px"><b>题目 ${i + 1}</b><br>${rich(t[0])}</p><textarea data-draft="${id + i}" data-want="${t[4]}" rows="${t[4] > 200 ? 14 : 5}" lang="ja" spellcheck="false" maxlength="3000" aria-label="题目 ${i + 1} 的草稿">${esc(v)}</textarea><p class="fine"><span class="count">${count(v)}</span> 字，参考 ${t[4] > 200 ? '400 到 500' : t[4] + ' 字左右'}</p><button class="btn small" data-act="wshow" data-i="${i}" aria-expanded="false">对照参考答案</button><div class="answer" hidden></div></div>`; }).join('')}</section></div>`;
  }
  const count = t => [...t.replace(/\s/g, '')].length;
  main.addEventListener('input', e => { const k = e.target.dataset?.draft; if (!k) return; e.target.closest('.task').querySelector('.count').textContent = count(e.target.value); const d = drafts(); if (e.target.value) d[k] = e.target.value; else delete d[k]; try { localStorage.setItem(DR, JSON.stringify(d)); } catch { /* full or blocked: the text stays on the page */ } });
  function wshow(b) {
    const t = doc.x.tasks[+b.dataset.i], box = b.nextElementSibling, open = box.hidden; box.hidden = !open; b.setAttribute('aria-expanded', open); b.textContent = open ? '收起参考答案' : '对照参考答案';
    if (open) { box.innerHTML = `<p><b>检查这几点</b></p><ul>${t[1].map(c => `<li>${rich(c)}</li>`).join('')}</ul><p style="margin-top:12px"><b>参考答案</b></p><p class="model" lang="ja">${rubyG(t[2])}</p><p class="muted">${rich(t[3])}</p><p class="fine">写法不止一种，意思和语气对就可以。</p>`; if (!done(doc.id)) D.put('read', doc.id, [1, 0, 0, Date.now()]); }
  }

  /* ---------- the next thing to read, for the start page ---------- */
  async function suggest() {
    const [talks, texts] = await Promise.all([load('talks'), load('texts')]), lv = pref('level');
    const t = talks.find(e => !done(e.id)), order = texts.filter(v => v.g !== 'song').sort((a, b) => LEVELS.indexOf(a.lv) - LEVELS.indexOf(b.lv)), x = order.find(v => !done(v.id) && LEVELS.indexOf(v.lv) >= lv) || order.find(v => !done(v.id));
    return [t && row(t.id, '', `会话：${t.t}`, t.key.zh, t.lv), x && row(x.id, x.t, x.tz, x.by, x.lv)].filter(Boolean).join('');
  }
  function next() {
    const list = data.pro?.talks.includes(doc.x) ? data.pro.talks : data.pro?.texts.includes(doc.x) ? data.pro.texts : doc.talk ? data.talks : data.texts.filter(v => ['lit', 'song'].includes(doc.x.g) ? v.g === doc.x.g : !['lit', 'song'].includes(v.g)), i = list.findIndex(v => v.id === doc.id);
    const n = [...list.slice(i + 1), ...list.slice(0, i)].find(v => !done(v.id)); location.hash = n ? 'read-' + n.id : 'read';
  }
  main.addEventListener('change', e => { if (e.target.id === 'rrole' && doc?.lines) { if (doc.playing) { doc.playing = false; halt(); } doc.role = e.target.value; hint(doc.role ? '点“连续朗读”开始。轮到你的台词时，只显示中文。' : ''); } });

  return {
    view, open, leave, load, phrase, allPhrases, sayPhrase, suggest, doneCount, state,
    act: {
      ropen: b => { location.hash = 'read-' + b.dataset.id; }, rtab: b => { state.tab = b.dataset.v; if (location.hash !== '#read') location.hash = 'read'; else view(); }, rview: view, rretry: () => open(location.hash.slice(6)),
      rplay: playAll, rline: b => sayOne(+b.dataset.i), rsaid: () => resume?.(true), rkey: () => { if (doc.playing) { doc.playing = false; halt(); } speakLine(doc.lines.length).catch(bad); },
      rfuri: b => { const v = !pref('furi'); setPref('furi', v); document.body.classList.toggle('nofuri', !v); b.setAttribute('aria-pressed', v); },
      rzh: b => { state.zh = !state.zh; $('.reader').classList.toggle('nozh', !state.zh); main.querySelectorAll('.seen').forEach(e => e.classList.remove('seen')); b.setAttribute('aria-pressed', state.zh); },
      rheard: b => { D.put('read', doc.id, [1, 0, 0, Date.now()]); b.disabled = true; b.textContent = '已记为学过'; },
      lgo: () => { const t = $('#ltitle').value.trim() || '未命名', x = $('#ltext').value.trim(); if (!x) { toast('先贴上歌词'); return $('#ltext').focus(); } const all = lyrics().filter(v => v.t !== t); all.unshift({ t, x }); if (!keep(all.slice(0, 50))) toast('这个浏览器不允许保存，离开后要重新贴'); lyricPage(0); },
      lopen: b => lyricPage(+b.dataset.i), ldel: b => { const all = lyrics(), [v] = all.splice(+b.dataset.i, 1); if (v) { keep(all); toast(`已删除《${v.t}》`); } lyricPage(); },
      zpick, zagain: () => setPage(doc.id), zredo: () => setPage(doc.id, doc.qs.filter(q => !q.o[q.pick][1]).map(q => q.src)), wshow, wsay: b => A.sayLine(doc.id, +b.dataset.i).catch(bad),
      rpick: pick, rnext: next, rnone: () => toast('这个词不在分级词库里，先记住这里的意思就好。'),
      radd: b => { const ids = doc.ids.filter(i => !card(i)); for (const i of ids) { setCard(i, S.learn(Date.now())); addLog([1]); } b.disabled = true; b.textContent = `已加入 ${ids.length} 个，10 分钟后开始复习`; },
      paddall: b => { const n = +b.dataset.n; let k = 0; for (let i = 0; i < 10; i++) if (!card('p' + (n * 10 + i))) { setCard('p' + (n * 10 + i), S.learn(Date.now())); k++; } b.disabled = true; b.textContent = `已加入 ${k} 句，10 分钟后开始复习`; },
      pdrill: b => begin('free', shuffle([...Array(10)].map((_, i) => 'p' + (+b.dataset.n * 10 + i)))), psay: b => sayPhrase(b.dataset.id).catch(bad),
    },
  };
}
