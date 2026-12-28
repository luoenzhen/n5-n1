// Dialogues, everyday phrases, school texts and literature.
import * as S from './srs.js';
import * as A from './audio.js';
import * as D from './store.js';

const TABS = { talk: '会话', phrase: '常用语', school: '课文', lit: '名著', song: '歌曲' };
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
    if (id[0] === 'q') return songPage(+id.slice(1));
    main.innerHTML = '<p class="loading">正在加载…</p>';
    const kind = id[0] === 'p' ? 'phrases' : id[0] === 'e' ? 'talks' : 'texts', me = ++run;
    let all; try { all = await load(kind); } catch { if (me === run) failed('rretry'); return; }
    if (me !== run) return;
    if (kind === 'phrases') return scene(+id.slice(1));
    const x = all.find(v => v.id === id); if (!x) { location.replace('#read'); return; }
    const talk = kind === 'talks';
    doc = { id, x, talk, role: '', lines: x.lines.map(l => talk ? { who: l[0], ja: l[1], zh: l[2] } : { ja: l[0], zh: l[1] }) };
    quiz = x.quiz.map(q => ({ q: q[0], o: shuffle(q[1].map((t, i) => [t, i === 0])), why: q[2], zh: q[3] || '', pick: null }));
    state.tab = talk ? 'talk' : x.g === 'lit' ? 'lit' : x.g === 'song' ? 'song' : 'school';
    const links = talk ? x.words.map(w => [w[3], w[0], w[1], w[2]]) : x.words.map(i => [i]);
    main.innerHTML = `<div class="wrap narrow reader${state.zh ? '' : ' nozh'}"><section>
      <p><a class="back" href="#read">返回列表</a></p>
      ${talk ? `<h1>${esc(x.t)}</h1><p class="muted" style="margin-top:8px">第 ${x.no} 集，${x.lv}</p><p style="margin-top:10px">${esc(x.scene)}</p>` : `<h1 lang="ja">${rubyG(x.t)}</h1><p class="muted" style="margin-top:8px">${esc(x.tz)}，${esc(x.by)}，约 ${x.lv}${x.src ? '（节选）' : ''}</p><p style="margin-top:10px">${rich(x.d)}</p>`}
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

  /* ---------- the next thing to read, for the start page ---------- */
  async function suggest() {
    const [talks, texts] = await Promise.all([load('talks'), load('texts')]), lv = pref('level');
    const t = talks.find(e => !done(e.id)), order = texts.filter(v => v.g !== 'song').sort((a, b) => LEVELS.indexOf(a.lv) - LEVELS.indexOf(b.lv)), x = order.find(v => !done(v.id) && LEVELS.indexOf(v.lv) >= lv) || order.find(v => !done(v.id));
    return [t && row(t.id, '', `会话：${t.t}`, t.key.zh, t.lv), x && row(x.id, x.t, x.tz, x.by, x.lv)].filter(Boolean).join('');
  }
  function next() {
    const list = doc.talk ? data.talks : data.texts.filter(v => ['lit', 'song'].includes(doc.x.g) ? v.g === doc.x.g : !['lit', 'song'].includes(v.g)), i = list.findIndex(v => v.id === doc.id);
    const n = [...list.slice(i + 1), ...list.slice(0, i)].find(v => !done(v.id)); location.hash = n ? 'read-' + n.id : 'read';
  }
  main.addEventListener('change', e => { if (e.target.id === 'rrole' && doc?.lines) { if (doc.playing) { doc.playing = false; halt(); } doc.role = e.target.value; hint(doc.role ? '点“连续朗读”开始。轮到你的台词时，只显示中文。' : ''); } });

  return {
    view, open, leave, load, phrase, allPhrases, sayPhrase, suggest, doneCount, state,
    act: {
      ropen: b => { location.hash = 'read-' + b.dataset.id; }, rtab: b => { state.tab = b.dataset.v; view(); }, rview: view, rretry: () => open(location.hash.slice(6)),
      rplay: playAll, rline: b => sayOne(+b.dataset.i), rsaid: () => resume?.(true), rkey: () => { if (doc.playing) { doc.playing = false; halt(); } speakLine(doc.lines.length).catch(bad); },
      rfuri: b => { const v = !pref('furi'); setPref('furi', v); document.body.classList.toggle('nofuri', !v); b.setAttribute('aria-pressed', v); },
      rzh: b => { state.zh = !state.zh; $('.reader').classList.toggle('nozh', !state.zh); main.querySelectorAll('.seen').forEach(e => e.classList.remove('seen')); b.setAttribute('aria-pressed', state.zh); },
      rheard: b => { D.put('read', doc.id, [1, 0, 0, Date.now()]); b.disabled = true; b.textContent = '已记为学过'; },
      lgo: () => { const t = $('#ltitle').value.trim() || '未命名', x = $('#ltext').value.trim(); if (!x) { toast('先贴上歌词'); return $('#ltext').focus(); } const all = lyrics().filter(v => v.t !== t); all.unshift({ t, x }); if (!keep(all.slice(0, 50))) toast('这个浏览器不允许保存，离开后要重新贴'); lyricPage(0); },
      lopen: b => lyricPage(+b.dataset.i), ldel: b => { const all = lyrics(), [v] = all.splice(+b.dataset.i, 1); if (v) { keep(all); toast(`已删除《${v.t}》`); } lyricPage(); },
      rpick: pick, rnext: next, rnone: () => toast('这个词不在分级词库里，先记住这里的意思就好。'),
      radd: b => { const ids = doc.ids.filter(i => !card(i)); for (const i of ids) { setCard(i, S.learn(Date.now())); addLog([1]); } b.disabled = true; b.textContent = `已加入 ${ids.length} 个，10 分钟后开始复习`; },
      paddall: b => { const n = +b.dataset.n; let k = 0; for (let i = 0; i < 10; i++) if (!card('p' + (n * 10 + i))) { setCard('p' + (n * 10 + i), S.learn(Date.now())); k++; } b.disabled = true; b.textContent = `已加入 ${k} 句，10 分钟后开始复习`; },
      pdrill: b => begin('free', shuffle([...Array(10)].map((_, i) => 'p' + (+b.dataset.n * 10 + i)))), psay: b => sayPhrase(b.dataset.id).catch(bad),
    },
  };
}
