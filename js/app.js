import * as S from './srs.js';
import * as K from './kana.js';
import * as A from './audio.js';
import * as D from './store.js';
import { FALSE_FRIENDS } from './notes.js';
import { READINGS } from './readings.js';
import { makeExam } from './exam.js';
import { makeReader } from './reader.js';
import { makeHard, isD } from './hard.js';
import { watch } from './update.js';

const $ = s => document.querySelector(s), main = $('#main');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// words and grammar have a sixth level above N1; tests stop at N1
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'], WORDS = [...LEVELS, '高级'], START = [0, 807, 1564, 3382, 6596, 10654, 11061];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const now = () => Date.now();
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM15.5 8.5a5 5 0 0 1 0 7l1.4 1.4a7 7 0 0 0 0-9.8z"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/></svg>',
};

/* ---------- words ---------- */
const word = [], loading = {};
const levelOf = id => START.findIndex((s, i) => id >= s && id < START[i + 1]);
function loadLevel(i) {
  return loading[i] ||= fetch(`data/n${5 - i}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(a => { for (const r of a) word[r[0]] = { id: r[0], w: r[1], k: r[2], m: r[3], a: r[4], p: r[5], n: r[6], g: r[7], ex: r[8], lv: WORDS[i], theme: r[9], tip: r[10] }; })
    .catch(e => { delete loading[i]; throw e; });
}
const ensure = async id => { if (!word[id]) await loadLevel(levelOf(id)); return word[id]; };
const hasKanji = w => /[一-鿿々]/.test(w), hasKata = w => /[ァ-ヺ]/.test(w);

/* ---------- grammar ---------- ids are "g12" */
const gram = [], gLoading = {}, GSTART = [0, 140, 295, 460, 586, 755, 809];
const isP = id => typeof id === 'string' && /^p\d/.test(id); // everyday phrases are "p12"
const isG = id => typeof id === 'string' && /^g\d/.test(id), gn = id => +id.slice(1);
const gLevelOf = n => GSTART.findIndex((x, i) => n >= x && n < GSTART[i + 1]);
function loadGram(i) {
  return gLoading[i] ||= Promise.all([fetch(`data/g${5 - i}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), A.loadVoice().catch(() => {})])
    .then(([a]) => { for (const r of a) gram[r[0]] = { id: 'g' + r[0], n: r[0], p: r[1], c: r[2], m: r[3], d: r[4], ex: r[5], note: r[6], cmp: r[7], qs: r[8], lv: WORDS[i], theme: r[9] }; })
    .catch(e => { delete gLoading[i]; throw e; });
}
const ensureG = async id => { const n = gn(id); if (!gram[n]) await loadGram(gLevelOf(n)); return gram[n]; };
const KJ = /([一-鿿々〆ヶヵ〇]+)\[([^\]]*)\]/g;
const bare = t => t.replace(KJ, '$1');
const rubyG = t => esc(t).replace(KJ, '<ruby>$1<rp>(</rp><rt>$2</rt><rp>)</rp></ruby>');
const rich = t => rubyG(t).replace(/「[^」]*」/g, m => `<span lang="ja">${m}</span>`); // quoted Japanese inside Chinese text
const shortP = t => t.replace(/（[^）]*[一-鿿][^）]*）/g, ''); // pattern without its Chinese gloss
const metaP = t => /[词动问场数谓语频约]/.test(bare(shortP(t))) || !/[ぁ-ヺ]/.test(shortP(t));

/* ---------- saved state ---------- */
const PREF = { npd: 20, kpd: 15, gpd: 'auto', level: 0, mode: 'auto', furi: true, auto: true, voice: 'f', speed: .8, kanaSkip: false, force: '', resetAt: 0 };
const pref = k => D.get('prefs', k)?.[0] ?? PREF[k];
const setPref = (k, v) => D.put('prefs', k, [v, now()]);
const alive = r => !!r && r[r.length - 1] >= pref('resetAt');
const docOf = id => typeof id === 'number' ? 's' + Math.floor(id / 100) : isG(id) ? 'g' + Math.floor(gn(id) / 100) : isP(id) ? 'phr' : isD(id) ? 'dif' : 'kana'; // difficult points are "d7"
const card = id => { const c = D.get(docOf(id), id); return alive(c) && c[0] >= 0 ? c : null; };
const setCard = (id, c) => D.put(docOf(id), id, c);
const blank = () => [-1, 0, 0, 0, 0, now()];
function cards() {
  const out = [];
  for (const d of D.docIds()) if (d === 'kana' || d === 'phr' || d === 'dif' || /^[sg]\d+$/.test(d)) {
    const all = D.all(d);
    for (const k in all) if (alive(all[k]) && all[k][0] >= 0) out.push([d[0] === 's' ? +k : k, all[k]]);
  }
  return out;
}
const marked = id => { const m = D.get('marks', id); return alive(m) && m[0] === 1; };
// log record per day and device: [new words, new kana, reviews, remembered, seconds, modified]; new grammar is kept beside it under g<day>
function logDay(key) {
  const t = [0, 0, 0, 0, 0, 0], all = D.all('log-' + key.slice(0, 4));
  for (const k in all) {
    if (!alive(all[k])) continue;
    if (k.startsWith(key + '_')) for (let i = 0; i < 5; i++) t[i] += all[k][i];
    else if (k.startsWith('g' + key + '_')) t[5] += all[k][0];
  }
  return t;
}
function addLog(delta) {
  const key = S.dayKey(now()), doc = 'log-' + key.slice(0, 4), k = key + '_' + D.device, old = D.get(doc, k);
  const r = alive(old) ? old.slice(0, 5) : [0, 0, 0, 0, 0];
  D.put(doc, k, [...r.map((v, i) => Math.max(0, v + (delta[i] || 0))), now()]);
  if (delta[5]) { const g = D.get(doc, 'g' + k); D.put(doc, 'g' + k, [Math.max(0, (alive(g) ? g[0] : 0) + delta[5]), now()]); }
}
const studied = l => l[0] + l[1] + l[2] + l[5];
const today = () => logDay(S.dayKey(now()));
function streak() {
  let n = 0;
  for (let i = 0; ; i++) {
    const l = logDay(S.dayAt(now(), -i));
    if (studied(l) > 0) n++; else if (i > 0) return n;
  }
}

/* ---------- what to study ---------- */
const kanaKnown = list => pref('kanaSkip') || list.every(k => card(k));
const hiraReady = () => kanaKnown(K.HIRA_BASE), kataReady = () => kanaKnown(K.KATA_BASE);
function dueIds(ms = now()) {
  return cards().filter(([, c]) => S.isDue(c, ms)).sort((a, b) => a[1][1] - b[1][1]).map(x => x[0]);
}
function newKana(n) {
  if (pref('kanaSkip') || n <= 0) return [];
  return K.KANA_ORDER.filter(k => !card(k)).slice(0, n);
}
async function newWords(n) {
  const out = [];
  if (n <= 0 || !hiraReady()) return out;
  const kata = kataReady();
  for (let i = pref('level'); i < 6 && out.length < n; i++) {
    let full = true;
    for (let id = START[i]; id < START[i + 1]; id++) if (!card(id)) { full = false; break; }
    if (full) continue;
    await loadLevel(i);
    for (let id = START[i]; id < START[i + 1] && out.length < n; id++) if (!card(id) && (kata || !hasKata(word[id].w))) out.push(id);
  }
  return out;
}
function newGrammar(n) {
  const out = [];
  for (let i = GSTART[pref('level')]; i < GSTART[6] && out.length < n; i++) if (!card('g' + i)) out.push('g' + i);
  return out;
}
// "auto" spreads each level's grammar over the days its words take
function grammarPerDay() {
  const g = pref('gpd'); if (g !== 'auto') return g;
  const next = newGrammar(1)[0]; if (!next) return 0;
  const i = gLevelOf(gn(next));
  return Math.min(5, Math.ceil((GSTART[i + 1] - GSTART[i]) * pref('npd') / (START[i + 1] - START[i])));
}
function plan() {
  const t = today(), due = dueIds(), load = due.length + t[2];
  const forced = pref('force') === S.dayKey(now());
  const quota = forced ? pref('npd') : S.newQuota(pref('npd'), load);
  const kanaLeft = pref('kanaSkip') ? 0 : K.KANA_ORDER.filter(k => !card(k)).length;
  const kn = Math.min(kanaLeft, Math.max(0, pref('kpd') - t[1]));
  const wn = hiraReady() ? Math.max(0, quota - t[0]) : 0;
  const gq = quota >= pref('npd') ? grammarPerDay() : quota ? Math.ceil(grammarPerDay() / 2) : 0;
  const gnew = hiraReady() ? newGrammar(Math.max(0, gq - t[5])).length : 0;
  const soon = cards().filter(([, c]) => c[0] === 0 && c[1] > now() / 1000);
  return { t, due, load, quota, paused: quota < pref('npd'), kn, wn, gnew, soon, kanaLeft };
}

/* ---------- small pieces ---------- */
function ruby(s) {
  return K.furigana(s).map(([b, r]) => r ? `<ruby>${esc(b)}<rp>(</rp><rt>${esc(r)}</rt><rp>)</rp></ruby>` : esc(b)).join('');
}
const plain = s => K.furigana(s).map(p => p[0]).join('');
// One arrow over each sound, showing where the voice goes: rising, level high, falling, level low.
const ARROW = { up: 'M5 19L31 6M22 5.500L31 6L27 14', high: 'M4 6H33M26 1.500L33 6L26 10.500', down: 'M5 6L31 19M27 11L31 19L22 19.500', low: 'M4 19H33M26 14.500L33 19L26 23.500' };
function contour(kana, accent, particle) {
  const m = K.pitch(kana, accent); if (!m) return null;
  const a = '⓪①②③④⑤⑥⑦⑧⑨⑩'.indexOf(accent[0]), n = m.length;
  const way = m.map((_, i) => i === a - 1 ? 'down' : a && i >= a ? 'low' : i === 0 ? (n === 1 ? 'low' : 'up') : 'high');
  if (particle) { m.push({ t: 'が', ghost: 1 }); way.push(a ? 'low' : 'high'); }
  return m.map((x, i) => `<span class="mora ${way[i]}${a === n && i === n - 1 ? ' later' : ''}${x.ghost ? ' ghost' : ''}"><svg viewBox="0 0 37 25" aria-hidden="true"><path d="${ARROW[way[i]]}"/></svg>${esc(x.t)}</span>`).join('');
}
const TONES = {
  flat: ['平板型', '先升上去，后面一直高，不降。', [[423, 'みず', '⓪', '水'], [1014, 'さくら', '⓪', '樱花'], [168, 'だいがく', '⓪', '大学']]],
  head: ['头高型', '第一个音就降，后面都低。', [[659, 'ねこ', '①', '猫'], [140, 'かぞく', '①', '家人'], [776, 'ほんだな', '①', '书柜']]],
  mid: ['中高型', '升上去，在词的中间降下来。', [null, [174, 'にほん', '②', '日本'], [802, 'ひこうき', '②', '飞机']]],
  tail: ['尾高型', '升上去，接「が」这类助词时才降，所以最后画成虚线箭头。', [[608, 'はな', '②', '花'], [156, 'おとこ', '③', '男人'], [137, 'いもうと', '④', '妹妹']]],
};
const TONE_PAIRS = [[[679, 'はし', '①', '箸，筷子'], [1261, 'はし', '②', '橋，桥']], [[644, 'あめ', '①', '雨'], [1145, 'あめ', '⓪', '飴，糖果']], [[5875, 'さけ', '①', '鮭，三文鱼'], [935, 'さけ', '⓪', '酒']]];
function toneOf(kana, accent) {
  const m = K.pitch(kana, accent); if (!m) return null;
  const a = '⓪①②③④⑤⑥⑦⑧⑨⑩'.indexOf(accent[0]), n = m.length;
  return { a, n, kind: a === 0 ? 'flat' : a === 1 ? 'head' : a === n ? 'tail' : 'mid', hl: m.map(x => x.high ? '高' : '低').join('') };
}
function kanaHTML(w) {
  const t = toneOf(w.k, w.a); if (!t) return esc(w.k);
  return `<button class="pitch" data-act="tone" data-id="${w.id}" aria-label="${esc(w.k)}，声调 ${t.a}，${t.hl}，点按看说明"><span class="contour">${contour(w.k, w.a)}</span><span class="tonecap" lang="zh-CN">${t.hl}<i>声调 ${t.a}</i></span></button>`;
}
function showTone(id) {
  const w = word[id], t = toneOf(w.k, w.a), d = $('#tone'), noun = /名|代/.test(w.p), alt = [...w.a].slice(1).filter(c => '⓪①②③④⑤⑥⑦⑧⑨⑩'.includes(c));
  const where = t.a === 0 ? (t.n === 1 ? '只有一个音，单独读听不出高低；接「が」时「が」读高。' : '第一个音低，从第二个音起一直高，不降下来。') : t.a === 1 ? (t.n === 1 ? '这个音读高，接「が」时「が」读低。' : '第一个音高，之后都低。') : `第一个音低，然后升高，读完第 ${t.a} 个音「${K.pitch(w.k, w.a)[t.a - 1].t}」降下来。`;
  const cell = (x, on) => x ? `<td${on ? ' class="on"' : ''}><button data-act="tsay" data-id="${x[0]}" data-k="${x[1]}" aria-label="播放 ${x[1]}"><span class="contour" lang="ja">${contour(x[1], x[2])}</span><span class="fine">${x[3]}</span></button></td>` : '<td><span class="fine">没有</span></td>';
  d.innerHTML = `<h2>声调：哪里读高，哪里读低</h2>
    <div class="tone-big"><span class="contour" lang="ja">${contour(w.k, w.a, noun)}</span><button class="play" data-act="tsay" data-id="${w.id}" data-k="${esc(w.k)}" aria-label="播放 ${esc(w.k)}">${ICON.play}</button></div>
    <p><b>${t.hl}，${TONES[t.kind][0]}。</b>${where}</p><p class="fine" style="margin-top:6px">箭头在上面读高，在下面读低，斜着的是升和降。${noun ? '灰色的「が」是接在后面的助词。' : ''}数字 ${t.a} 就是词典里的 ${w.a[0]}，${t.a ? `表示第 ${t.a} 个音之后下降` : '表示不下降'}。${alt.length ? `这个词也有人读 ${alt.join('、')}。` : ''}</p>
    <h3>声调组合表</h3><p class="fine">点格子听发音。${t.n > 1 && t.n < 5 ? '有底色的是这个词所在的位置。' : ''}</p>
    <table class="tt"><thead><tr><th></th><th scope="col">2 个音</th><th scope="col">3 个音</th><th scope="col">4 个音</th></tr></thead><tbody>${Object.entries(TONES).map(([k, x]) => `<tr${k === t.kind ? ' class="on"' : ''}><th scope="row">${x[0]}</th>${x[2].map((v, i) => cell(v, k === t.kind && t.n === i + 2)).join('')}</tr>`).join('')}</tbody></table>
    <ul class="tone-tips">${Object.values(TONES).map(x => `<li><b>${x[0]}</b>：${x[1]}</li>`).join('')}<li>和普通话不同，日语不是每个字都有自己的声调，而是整个词一起升、一起降，而且最多降一次。</li></ul>
    <h3>声调不同，意思就不同</h3><p class="fine">假名一样，点一点，听听差别。</p><div class="tone-pairs">${TONE_PAIRS.flat().map(x => `<button class="tone-pair" data-act="tsay" data-id="${x[0]}" data-k="${x[1]}"><span class="contour" lang="ja">${contour(x[1], x[2], true)}</span><span class="fine">${x[3]}</span></button>`).join('')}</div>
    <p class="fine">录音只读单词本身，不带「が」。东京标准音以外的地方，声调会有不同；初学时跟着模仿就好，不用死记。</p>
    <div class="row dact"><button class="btn small main" data-act="tshut" style="margin-left:auto">知道了</button></div>`;
  d.showModal(); d.scrollTop = 0;
}
const POS = { 名: '名词', 自動1: '自动词 一类', 自動2: '自动词 二类', 自動3: '自动词 する', 他動1: '他动词 一类', 他動2: '他动词 二类', 他動3: '他动词 する', 自他動1: '自他动词 一类', 自他動2: '自他动词 二类', 自他動3: '自他动词 する', 動1: '动词 一类', 動: '动词', イ形: 'い形容词', ナ形: 'な形容词', 副: '副词', 接: '接续词', 代: '代词', 感: '感叹词', 連体: '连体词', 接尾: '后缀', 接頭: '前缀', 造: '构词成分', 連語: '词组', 成句: '惯用句', 副助: '副助词', 接助: '接续助词', 終助: '终助词', 格助: '格助词', 助: '助词', 補動: '补助动词', 補形: '补助形容词', 形動トタル: '形容动词（たる）' };
const posText = p => p.split('・').map(x => { const b = x.replace(/[⓪①-⑩]/g, ''); return POS[b] || b; }).join('、');
const size = w => w.length > 7 ? ' long' : w.length > 4 ? ' mid' : '';
const playBtn = (big) => `<button class="play${big ? ' big' : ''}" data-act="say" aria-label="播放发音">${ICON.play}</button>`;
function band(c) {
  const at = c ? c[0] : -1;
  return `<div class="band"><ol aria-label="复习进度">${S.SHORT.map((s, i) => `<li class="${i < at ? 'past' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}>${s}</li>`).join('')}</ol></div>`;
}
function wordCard(w, c) {
  return `<div class="sign"><div class="face"><span class="lvl">${w.lv}</span>
    <div class="corner"><button class="icon" data-act="mark" data-id="${w.id}" aria-pressed="${marked(w.id)}" aria-label="收藏">${ICON.star}</button></div>
    <div class="kana" lang="ja">${kanaHTML(w)}</div><div class="word${size(w.w)}" lang="ja">${esc(w.w)}</div>
    <div class="mean">${esc(w.m)}</div><div class="pos">${esc(posText(w.p))}</div>
    <div style="margin-top:12px">${playBtn()}</div></div>${band(c)}</div>`;
}
function wordMore(w) {
  const notes = [];
  if (FALSE_FRIENDS[w.w]) notes.push(`<p class="note"><b>别被字面误导：</b>${esc(FALSE_FRIENDS[w.w])}</p>`);
  if (w.g) notes.push(`<p class="note"><b>字形不同：</b>${[...Array(w.g.length / 2)].map((_, i) => `日文 <span lang="ja">${esc(w.g[i * 2])}</span>，中文 ${esc(w.g[i * 2 + 1])}`).join('；')}</p>`);
  if (w.tip) notes.push(`<p class="note"><b>说明：</b>${rich(w.tip)}</p>`);
  if (w.n) notes.push(`<p class="note"><b>补充：</b><span lang="ja">${esc(w.n)}</span></p>`);
  const tag = { 関: '相关', 対: '反义' };
  const ex = w.ex.map((e, i) => `<li><p lang="ja">${e[0] ? `<span class="tag" lang="zh-CN">${tag[e[0]] || ''}</span>` : ''}${ruby(e[1])}</p>${A.hasVoice() ? `<button class="icon" data-act="sent" data-t="${esc(plain(e[1]))}" aria-label="朗读例句">${ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"')}</button>` : ''}<p class="zh">${esc(e[2])}</p></li>`).join('');
  return `<div class="more">${notes.join('')}<ul class="ex">${ex}</ul></div>`;
}
const psize = p => { const n = bare(p).length; return n > 13 ? ' long' : n > 7 ? ' mid' : ''; };
function gramCard(g, c) {
  return `<div class="sign"><div class="face"><span class="lvl">${g.lv}</span>
    <div class="corner"><button class="icon" data-act="mark" data-id="${g.id}" aria-pressed="${marked(g.id)}" aria-label="收藏">${ICON.star}</button></div>
    <div class="pos" style="margin-top:2px">语法</div><div class="word pat${psize(g.p)}" lang="ja">${rubyG(g.p)}</div><div class="mean">${rich(g.m)}</div></div>${band(c)}</div>`;
}
const small = ICON.play.replace('<svg', '<svg style="fill:currentColor;stroke:none"');
function gramMore(g) {
  const ex = g.ex.map((e, i) => `<li><p lang="ja">${rubyG(e[0])}</p>${A.hasSentence(g.n, i) || A.hasVoice() ? `<button class="icon" data-act="gex" data-g="${g.n}" data-i="${i}" aria-label="朗读例句">${small}</button>` : ''}<p class="zh">${rich(e[1])}</p></li>`).join('');
  return `<div class="more gram"><p class="note"><b>接续</b><br>${rich(g.c)}</p><p class="note">${rich(g.d)}</p><ul class="ex">${ex}</ul>
    ${g.note ? `<p class="note"><b>注意</b><br>${rich(g.note)}</p>` : ''}${g.cmp ? `<p class="note"><b>对比</b><br>${rich(g.cmp)}</p>` : ''}</div>`;
}
const cardOf = (id, c) => typeof id === 'number' ? wordCard(word[id], c) + wordMore(word[id]) : isG(id) ? gramCard(gram[gn(id)], c) + gramMore(gram[gn(id)]) : isP(id) ? phraseCard(reader.phrase(id), c) : isD(id) ? hard.cardHTML(id, band(c)) : kanaCard(id, c, true);
const phraseCard = (p, c) => `<div class="sign"><div class="face"><div class="pos" style="margin-top:2px">${esc(p.scene)}</div><p class="sent" lang="ja" style="padding-top:6px">${rubyG(p.ja)}</p><div class="mean" style="margin-top:4px">${esc(p.zh)}</div><div style="margin-top:10px">${playBtn()}</div></div>${band(c)}</div><p class="note" style="margin-top:10px">${rich(p.note)}</p>`;
const sayEx = (n, i) => A.saySentence(n, i, bare(gram[n].ex[i][0]));
function drawKana(k) {
  const cs = [...k];
  return cs.map((c, n) => { const p = strokes?.[c] || []; return `<svg class="draw" viewBox="0 0 109 109" role="img" aria-label="${esc(c)} 的笔顺"${cs.length > 1 ? ' style="width:130px;height:130px"' : ''}><path class="g" d="M54.500 0V109M0 54.500H109"/>${p.map(d => `<path class="s" pathLength="1" data-n="${n}" d="${d}"/>`).join('')}</svg>`; }).join('');
}
let strokes = null;
const loadStrokes = () => strokes ? Promise.resolve() : fetch('data/strokes.json').then(r => r.json()).then(s => { strokes = s; }).catch(() => {});
function animate(root) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  root.querySelectorAll('.draw .s').forEach((p, i) => {
    p.style.strokeDasharray = 1;
    p.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], { duration: 480, delay: i * 560, fill: 'both', easing: 'ease-in-out' });
  });
}
function kanaCard(k, c, full) {
  const o = K.ORIGIN[k];
  return `<div class="sign"><div class="face"><div class="kword">${drawKana(k)}</div><div class="mean" style="font-size:30px">${K.romajiOf(k)}</div>
    <div class="pos">${K.isKatakana(k) ? '片假名' : '平假名'}${o ? `，来自汉字「${o}」` : ''}</div>
    ${full ? `<div class="row" style="justify-content:center;margin-top:12px">${playBtn()}<button class="btn small" data-act="redraw">再看笔顺</button></div>` : ''}</div>${band(c)}</div>`;
}
const say = (id, still = A.cue()) => (typeof id === 'number' ? ensure(id).then(w => still() && A.sayWord(id, w.k)) : isG(id) ? ensureG(id).then(g => still() && sayEx(g.n, s?.q?.exi || 0)) : isP(id) ? reader.sayPhrase(id) : A.sayKana(K.fileOf(id))).catch(() => toast('发音没有加载出来，请检查网络。'));
let toastT = 0;
function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }

/* ---------- today ---------- */
const EBB = [[1 / 72, 58.2], [1 / 24, 44.2], [9 / 24, 35.8], [1, 33.7], [2, 27.8], [6, 25.4], [31, 21.1]]; // 1885 savings, days
function forgot(days) {
  if (days <= 0) return 100;
  const l = Math.log(days); let p = [Math.log(1 / 1440), 100];
  for (const [d, v] of EBB) { const q = [Math.log(d), v]; if (l <= q[0]) return l <= p[0] ? 100 : p[1] + (v - p[1]) * (l - p[0]) / (q[0] - p[0]); p = q; }
  return 21.1;
}
function drawCurve() {
  const svg = $('#curve'); if (!svg) return;
  const W = svg.clientWidth, H = svg.clientHeight, L = 0, T = 26, B = 8, n = 9, step = (W - L) / (n + .15), y = v => T + (H - T - B) * (1 - v / 100);
  const span = [1 / 144, 1, 2, 4, 7, 15, 30, 60, 120]; let keep = '', drop = 'M0 ' + y(100), t0 = 0;
  span.forEach((d, i) => {
    for (let s = 0; s <= 24; s++) {
      const f = s / 24, x = L + (i + f) * step;
      keep += `${s || i ? 'L' : 'M'}${x.toFixed(1)} ${y(100 * Math.pow(.9, Math.pow(f, .4))).toFixed(1)}`;
      if (t0 + d * f <= 31.01) drop += `L${x.toFixed(1)} ${y(forgot(t0 + d * f)).toFixed(1)}`;
    }
    t0 += d;
  });
  const dots = span.map((_, i) => `<circle cx="${(L + (i + 1) * step).toFixed(1)}" cy="${y(90).toFixed(1)}" r="5" fill="var(--hot)" stroke="var(--field)" stroke-width="2"/>`).join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<path d="M0 ${y(0)}H${W}" stroke="currentColor" opacity=".4"/><path d="${keep}L${(L + n * step).toFixed(1)} ${y(0)}L0 ${y(0)}Z" fill="currentColor" opacity=".1"/>
    <path d="${drop}" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 5"/><path d="${keep}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>${dots}
    <text x="0" y="14">按时复习：每次都在快忘时拉回来</text><text x="${(step * 1.6).toFixed(0)}" y="${y(44).toFixed(0)}">不复习：一天后只剩约三分之一</text>`;
}
const curveRO = new ResizeObserver(drawCurve);
function forecast(days) {
  const out = Array(days).fill(0), t = now();
  for (const [, c] of cards()) if (S.isActive(c)) {
    let i = 0; while (i < days && c[1] >= S.dayStart(t, i + 1)) i++;
    if (i < days) out[i]++;
  }
  return out;
}
const dayName = i => i === 0 ? '今天' : i === 1 ? '明天' : S.dayAt(now(), i).split('-').slice(1).map(Number).join('/');
function forecastHTML(days) {
  const f = forecast(days), max = Math.max(...f, 1), top = f.indexOf(Math.max(...f));
  if (!f.some(Boolean)) return '<p class="muted">还没有安排。学过第一批之后，这里会显示每天要复习多少。</p>';
  const every = days > 7 ? 3 : 1;
  return `<div class="cols">${f.map((v, i) => `<button data-tip="${dayName(i)}：${v} 个" aria-label="${dayName(i)}，${v} 个">${(i === 0 || i === top) && v ? v : ''}<i style="height:${v ? Math.max(3, v / max * 82) : 0}%"></i></button>`).join('')}</div>
    <div class="colx" aria-hidden="true">${f.map((_, i) => `<span>${i % every ? '' : dayName(i)}</span>`).join('')}</div>
    <details><summary>用表格看</summary><table><tr><th>日期</th><th class="n">复习</th></tr>${f.map((v, i) => `<tr><td>${dayName(i)}</td><td class="n">${v}</td></tr>`).join('')}</table></details>`;
}
function levelBars() {
  const n = [0, 1].map(() => WORDS.map(() => [0, 0]));
  for (const [id, c] of cards()) if (typeof id === 'number' || isG(id)) n[isG(id) ? 1 : 0][isG(id) ? gLevelOf(gn(id)) : levelOf(id)][c[0] === S.DONE ? 0 : 1]++;
  const bar = (l, name, [done, act], all) => { const p = v => v ? `max(3px,${v / all * 100}%)` : 0; return `<span class="fine kind">${name}</span><div class="bar" role="img" aria-label="${l} ${name}：已掌握 ${done}，学习中 ${act}，共 ${all}"><i class="done" style="width:${p(done)}"></i><i style="width:${p(act)}"></i></div><span class="fine">${done + act} / ${all.toLocaleString()}</span>`; };
  return `<div class="key"><span><i class="done"></i>已掌握</span><span><i></i>学习中</span><span><i class="none"></i>未学</span></div>` + WORDS.map((l, i) =>
    `<div class="lv"><b>${l}</b>${bar(l, '单词', n[0][i], START[i + 1] - START[i])}${bar(l, '语法', n[1][i], GSTART[i + 1] - GSTART[i])}</div>`).join('');
}
function viewToday() {
  const p = plan(), all = cards(), fresh = !all.length;
  const stop = Array(10).fill(0); for (const [, c] of all) stop[c[0]]++;
  const secs = p.due.length * 9 + (p.wn + p.kn) * 40 + p.gnew * 120, min = Math.max(1, Math.round(secs / 60)), fresh2 = p.wn + p.kn + p.gnew, work = p.due.length + fresh2;
  const up = fresh ? -1 : exam.ready();
  let head, text, btn;
  if (fresh && !pref('kanaSkip')) {
    head = '从五十音开始'; text = `每天 ${pref('kpd')} 个假名，大约 ${Math.ceil(71 / pref('kpd'))} 天学完平假名，然后开始学 N5 单词和语法。学过的内容会按遗忘曲线自动安排复习。`;
    btn = `<button class="btn main" data-act="start">学今天的假名</button><button class="link" data-act="skipKana">我已经会五十音了</button><button class="link" data-act="goTests">学过一些，先测水平</button>`;
  } else if (work) {
    head = p.due.length ? `今天要复习 ${p.due.length} 个` : '今天的新内容'; text = p.due.length ? '先复习快要忘记的，再学新的。每答一个都会自动保存，可以随时停下。' : '没有到期的复习，可以直接学新的。';
    btn = `<button class="btn main" data-act="start">开始学习</button>${p.due.length && fresh2 ? '<button class="link" data-act="startReview">只复习</button>' : ''}`;
  } else {
    const wait = p.soon.length ? Math.min(...p.soon.map(x => x[1][1])) * 1000 - now() : 0;
    head = '今天的任务完成了'; text = p.soon.length ? `还有 ${p.soon.length} 个刚学的，${Math.max(1, Math.ceil(wait / 60000))} 分钟后再看一遍，记得更牢。` : '明天的复习已经排好。想多学一点，可以再加一组。';
    btn = p.soon.length ? '<button class="btn main" data-act="early">现在就复习</button>' : '<button class="btn main" data-act="extra">再学 10 个新词</button><button class="link" data-act="extraG">再学 2 个语法</button>';
  }
  main.innerHTML = `<div class="hero"><div class="wrap grid"><div class="say"><h1>${head}</h1><p>${text}</p>
    <div class="counts"><div><b>${p.due.length}</b><span>待复习</span></div>${p.kn ? `<div><b>${p.kn}</b><span>新假名</span></div>` : ''}${p.wn || !p.kn ? `<div><b>${p.wn}</b><span>新单词</span></div>` : ''}${p.gnew ? `<div><b>${p.gnew}</b><span>新语法</span></div>` : ''}${work ? `<div><b>${min}</b><span>分钟左右</span></div>` : ''}</div>
    <div class="row">${btn}</div>${up >= 0 ? `<div class="notice">${LEVELS[up]} 的单词和语法都学过一遍了。<button class="link" data-act="goTests">做升级测试</button></div>` : ''}${p.paused && pref('npd') ? `<div class="notice">今天的复习量偏大（${p.load} 个），新内容${p.quota ? '减半' : '暂停一天'}。<button class="link" data-act="force">仍照常学新的</button></div>` : ''}</div>
    <figure class="curve"><svg id="curve" role="img" aria-label="遗忘曲线：按时复习能让记忆保持在九成左右，不复习一天后只剩约三分之一"></svg></figure></div></div>
  <div class="strip"><div class="wrap stops" aria-label="各复习间隔上的数量">${stop.map((n, i) => `<div><b>${n}</b>${S.LABEL[i]}</div>`).join('')}</div></div>
  <div class="wrap"><section class="two"><div><h2>未来七天的复习量</h2>${forecastHTML(7)}</div><div><h2>各级进度</h2>${levelBars()}</div></section>
  <section style="padding-top:0" id="tread" hidden><h2>今天读点什么</h2><ul class="list"></ul></section>
  <p class="fine" style="padding-bottom:36px">上图横轴按复习次序排列，每站之间是下一次复习的间隔；站点上的数字是你现在停在那里的假名、单词、语法、难点和常用语数。虚线是艾宾浩斯 1885 年的实测数据，实线是估算。</p></div>`;
  curveRO.disconnect(); curveRO.observe($('#curve')); drawCurve();
  if (!fresh || pref('kanaSkip')) Promise.all([reader.suggest(), hard.suggest().catch(() => '')]).then(([a, b]) => a + b).then(h => { const e = $('#tread'); if (e && h) { e.querySelector('ul').innerHTML = h; e.hidden = false; } }).catch(() => {});
}

/* ---------- study session ---------- */
let s = null;
const MODES = { auto: '智能混合', flip: '翻卡片', choice: '选择题', type: '拼写' };
function begin(mode, list) {
  A.unlock();
  s = { mode, list, group: null, q: null, done: 0, rev: 0, ok: 0, fresh: 0, extra: 0, extraG: 0, hist: [], early: new Set(mode === 'early' ? plan().soon.map(x => x[0]) : []), t: now() };
  document.body.classList.add('study'); enter(); scrollTo(0, 0); next();
  // fetch every level that today's reviews need now, so there is no pause between questions
  for (const id of list || dueIds()) (typeof id === 'number' ? loadLevel(levelOf(id)) : isG(id) ? loadGram(gLevelOf(gn(id))) : isP(id) ? reader.load('phrases') : isD(id) ? hard.load() : loadStrokes()).catch(() => {});
}
let cameFrom = 'today';
const enter = () => { if (location.hash !== '#lesson') { cameFrom = here(); location.hash = 'lesson'; } };
const exit = () => { if (location.hash === '#lesson') location.replace('#' + cameFrom); else route(); };
function quit() { clearInterval(waitT); s = null; document.body.classList.remove('study'); exit(); }
let waitT = 0;
async function next() {
  const me = s;
  if (!me || me.stepping) return;
  clearInterval(waitT); me.stepping = true; A.drop();
  try { await step(); } catch (e) {
    me.stepping = false;
    if (s !== me) return; // the lesson was left while this was loading
    console.error(e);
    main.innerHTML = `<div class="lesson"><div class="end"><h1>内容没有加载出来</h1><p class="muted">进度已经保存。请检查网络后重试。</p><div class="row"><button class="btn main" data-act="retry">重试</button><button class="btn" data-act="quit">返回</button></div></div></div>`;
  }
  me.stepping = false; if (s === me) scrollTo(0, 0);
}
// wait for content, but stop there if the lesson has been closed or replaced meanwhile
async function during(loading) {
  const me = s, v = await loading;
  if (s !== me) throw new Error('lesson closed');
  return v;
}
// take the next item; put it back if its content does not load, so a retry shows it again
async function take(list, show) {
  const id = list.shift();
  try { return await show(id); } catch (e) { list.unshift(id); throw e; }
}
async function step() {
  if (s.mode === 'free') return s.list.length ? take(s.list, id => ask(id, 'free')) : finish();
  if (s.mode === 'pick' && !s.group) { // new words chosen in the word list, five at a time
    const ids = s.list.splice(0, 5); if (!ids.length) return finish(); s.group = { intro: [...ids], check: shuffle([...ids]) };
  }
  const g = s.group;
  if (g) {
    if (g.intro.length) return take(g.intro, intro);
    if (g.check.length) return take(g.check, id => ask(id, 'check'));
    s.group = null; if (s.mode === 'pick') return step();
  }
  const p = plan();
  if (p.due.length) return ask(p.due[0], 'review');
  if (s.mode !== 'review' && s.mode !== 'early') {
    let ids = newKana(Math.min(5, p.kn));
    if (!ids.length) ids = await during(newWords(Math.min(5, p.wn + s.extra)));
    if (!ids.length) { ids = newGrammar(Math.min(2, p.gnew || s.extraG)); if (!p.gnew) s.extraG -= ids.length; }
    if (ids.length) { s.group = { intro: [...ids], check: shuffle([...ids]) }; if (p.wn <= 0 && typeof ids[0] === 'number') s.extra -= ids.length; return step(); }
  }
  if (p.soon.length) { const a = p.soon.sort((x, y) => x[1][1] - y[1][1]); const e = a.find(x => s.early.has(x[0])); if (e) { s.early.delete(e[0]); return ask(e[0], 'review'); } return waiting(a); }
  finish();
}
function remaining() {
  if (s.mode === 'free') return s.list.length;
  if (s.mode === 'pick') return s.list.length * 2 + (s.group ? s.group.intro.length + s.group.check.length : 0);
  const p = plan(), fresh = s.mode === 'all' ? p.kn + p.wn + p.gnew + s.extra + s.extraG : 0;
  return p.due.length + (s.mode === 'review' ? 0 : p.soon.length) + fresh * 2;
}
function frame(html, act) {
  clearInterval(waitT);
  const left = remaining();
  main.innerHTML = `<div class="lesson"><div class="study-top"><button class="icon" data-act="quit" aria-label="结束学习">${ICON.close}</button>
    <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(s.done / (s.done + left || 1) * 100)}"><i style="width:${s.done / (s.done + left || 1) * 100}%"></i></div>
    <span class="fine">还剩 ${left}</span><button class="icon" data-act="undo" aria-label="撤销上一个" ${s.hist.length ? '' : 'disabled style="opacity:.3"'}>${ICON.undo}</button></div>
    <div class="stage">${html}</div><div class="act">${act}</div></div>`;
}
async function intro(id) {
  s.q = { id, kind: 'intro' }; s.t = now();
  if (typeof id === 'number') { const w = await during(ensure(id)); A.preload(id); frame(`<p class="hint">新单词。红箭头画的是声调，点一下看说明</p>${wordCard(w, null)}${wordMore(w)}`, '<button class="btn main" data-act="next">记住了，下一个</button>'); }
  else if (isG(id)) { await during(ensureG(id)); frame(`<p class="hint">新语法</p>${cardOf(id, null)}`, '<button class="btn main" data-act="next">看懂了，做一题</button>'); }
  else { await during(loadStrokes()); frame(`<p class="hint">新假名</p>${kanaCard(id, null, true)}`, '<button class="btn main" data-act="next">记住了，下一个</button>'); animate(main); }
  if (pref('auto')) say(id);
}

/* questions */
const segs = m => m.replace(/（[^）]*）|［[^］]*］/g, '').split(/[；，、;,]/).map(x => x.trim()).filter(Boolean);
const clash = (a, b) => { const x = segs(a.m), y = segs(b.m); return !x.length || !y.length || x.some(p => y.some(q => p === q || (p.length > 1 && q.length > 1 && (p.includes(q) || q.includes(p))))); };
function others(w, n, bad) {
  const li = WORDS.indexOf(w.lv), pool = [], key = w.p.split('・')[0], out = [w];
  for (let i = START[li]; i < START[li + 1]; i++) { const x = word[i]; if (x && x.id !== w.id && x.w !== w.w && x.k !== w.k) pool.push(x); }
  shuffle(pool); pool.sort((a, b) => (b.p.startsWith(key) - a.p.startsWith(key)));
  const near = pool.filter(x => Math.abs(x.id - w.id) < 400); // same stretch of the course first
  for (const x of [...near, ...pool]) { if (out.length > n) break; if (!out.some(o => o === x || o.k === x.k || o.w === x.w || clash(o, x) || bad?.(o, x))) out.push(x); }
  return out.slice(1);
}
// the right reading first, then three wrong ones
function readingSet(w) {
  const ok = new Set(word.filter(x => x && x.w === w.w).map(x => x.k).concat((READINGS[w.w.replace(/〜/g, '')] || '').split(' '))), set = [...new Set(K.wrongReadings(w.w, w.k))].filter(x => !ok.has(x)).slice(0, 3);
  for (const x of others(w, 60)) { if (set.length > 2) break; if (hasKanji(x.w) && Math.abs(x.k.length - w.k.length) < 2 && !ok.has(x.k) && !set.includes(x.k) && x.k.slice(-1) === w.k.slice(-1)) set.push(x.k); }
  for (const x of others(w, 60)) { if (set.length > 2) break; if (!ok.has(x.k) && !set.includes(x.k)) set.push(x.k); }
  return [w.k, ...set];
}
function pickType(id, c, where) {
  if (typeof id !== 'number') {
    const odd = 'ぢづをじずお'.includes(K.toHira(id)) || /^[ぢヂ]/.test(id);
    if (where === 'check' || !c || c[0] < 1) return 'kRead';
    if (c[0] >= 3 && c[0] % 2) return 'kType';
    return odd || c[0] % 2 ? 'kRead' : 'kHear';
  }
  const w = word[id], kj = hasKanji(w.w);
  if (where === 'check') return kj ? 'read' : 'mean';
  const long = w.k.length > 10; // proverbs are not for typing
  const m = pref('mode'), st = c ? c[0] : (id + s.done) % 5;
  if (m === 'flip') return 'flip';
  if (m === 'type' && !long) return 'type';
  const cyc = kj ? ['mean', 'read', 'rev', 'hear', 'read'] : ['mean', 'rev', 'hear', 'rev', 'mean'];
  if (m === 'choice') return cyc[(st + (c ? c[4] : 0)) % 5];
  return st >= 4 && st % 2 === 0 && !long ? 'type' : cyc[(st + (c ? c[4] : 0)) % 5];
}
async function ask(id, where) {
  if (isG(id)) return askGram(id, where);
  if (isP(id)) return askPhrase(id, where);
  if (isD(id)) return askHard(id, where);
  const num = typeof id === 'number'; if (num) { await during(ensure(id)); A.preload(id); } else await during(loadStrokes());
  const c = card(id), type = pickType(id, c, where), q = s.q = { id, where, type, kind: 'ask' }; s.t = now();
  const w = num ? word[id] : null;
  const face = inner => `<div class="sign"><div class="face">${num ? `<span class="lvl">${w.lv}</span>` : ''}${inner}</div>${band(c)}</div>`;
  const big = w && `<div class="word${size(w.w)}" lang="ja" data-ask>${esc(w.w)}</div>`;
  let hint, body, ja = false;
  if (type === 'flip') {
    frame(`<p class="hint">想一想读音和意思</p>${face(big)}`, '<button class="btn main" data-act="reveal">看答案</button>');
    return;
  }
  if (type === 'type' || type === 'kType') {
    hint = num ? (hasKanji(w.w) ? '写出读音' : '用假名写出这个词') : '写出罗马音';
    body = num ? (hasKanji(w.w) ? face(big + `<div class="pos">${esc(w.m)}</div>`) : face(`<div class="ask">${esc(w.m)}</div><div class="pos">${esc(posText(w.p))}</div>`)) : face(`<div class="word" lang="ja" data-ask>${id}</div>`);
    frame(`<p class="hint">${hint}</p>${body}<form class="type" id="tform"><input id="answer" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="${hint}" placeholder="${num ? '假名或罗马音' : '例如 ka'}"><button class="go" type="submit">确定</button></form><p class="live" lang="ja" id="live" aria-hidden="true"></p>`,
      '<button class="btn" data-act="giveup">想不起来</button>');
    $('#answer').focus({ preventScroll: true });
    return;
  }
  if (num) {
    if (type === 'mean') { hint = '是什么意思？'; body = face(big); const o = others(w, 3); q.opts = shuffle([[w.m, 1], ...o.map(x => [x.m, 0, x.w])]); }
    if (type === 'read') {
      hint = '怎么读？'; body = face(big); ja = true;
      const [, ...set] = readingSet(w);
      q.opts = shuffle([[w.k, 1], ...set.map(x => [x, 0])]);
    }
    if (type === 'rev') { hint = '用日语怎么说？'; body = face(`<div class="ask">${esc(w.m)}</div><div class="pos">${esc(posText(w.p))}</div>`); ja = true; q.opts = shuffle([[w.k, 1], ...others(w, 3).map(x => [x.k, 0, x.m])]); }
    if (type === 'hear') { hint = '听到的是哪个意思？'; body = face(playBtn(true)); q.opts = shuffle([[w.m, 1], ...others(w, 3).map(x => [x.m, 0, x.w])]); }
  } else {
    const same = (K.isKatakana(id) ? K.KANA_ORDER.filter(K.isKatakana) : K.KANA_ORDER.filter(k => !K.isKatakana(k))).filter(k => k.length === id.length);
    const seen = new Set([K.romajiOf(id)]), pick = shuffle([...same]).filter(k => { const r = K.romajiOf(k); if (seen.has(r)) return false; seen.add(r); return true; }).slice(0, 3);
    if (type === 'kRead') { hint = '怎么读？'; body = face(`<div class="word" lang="ja" data-ask>${id}</div>`); q.opts = shuffle([[K.romajiOf(id), 1], ...pick.map(k => [K.romajiOf(k), 0])]); }
    else { hint = '听到的是哪个假名？'; body = face(playBtn(true)); ja = true; q.opts = shuffle([[id, 1], ...pick.map(k => [k, 0])]); }
  }
  frame(`<p class="hint">${where === 'check' ? '马上确认一下：' : ''}${hint}</p>${body}<div class="opts">${q.opts.map((o, i) => `<button class="opt" data-act="opt" data-i="${i}"${ja ? ' lang="ja"' : ''}>${esc(o[0])}</button>`).join('')}</div>`, '<p class="fine keys">按 1 到 4 选择</p>');
  if (type === 'hear' || type === 'kHear') say(id);
}
/* everyday phrases */
async function askPhrase(id, where) {
  await during(reader.load('phrases'));
  const p = reader.phrase(id), c = card(id), m = pref('mode'), all = reader.allPhrases(), at = c ? c[0] + c[4] : Math.floor(Math.random() * 3);
  const type = m === 'flip' ? 'flip' : ['use', 'hear', 'mean'][at % 3], q = s.q = { id, where, type, kind: 'ask' }; s.t = now();
  const near = shuffle(all.filter(x => x.id !== id && x.scene === p.scene)), far = shuffle(all.filter(x => x.scene !== p.scene)), rest = [...near.slice(0, 2), ...far].slice(0, 3);
  const face = inner => `<div class="sign"><div class="face">${inner}</div>${band(c)}</div>`, ja = type === 'use';
  if (type === 'flip') return frame(`<p class="hint">想一想意思</p>${face(`<p class="sent" lang="ja">${rubyG(p.ja)}</p>`)}`, '<button class="btn main" data-act="reveal">看答案</button>');
  q.opts = shuffle([p, ...rest].map(x => [ja ? x.ja : x.zh, x === p ? 1 : 0, ja ? x.zh : bare(x.ja)]));
  const [hint, body] = ja ? [`${p.scene}：用日语怎么说？`, `<div class="ask" style="font-size:24px">${esc(p.zh)}</div>`] : type === 'hear' ? ['听到的是什么意思？', playBtn(true)] : ['是什么意思？', `<p class="sent" lang="ja">${rubyG(p.ja)}</p>`];
  frame(`<p class="hint">${hint}</p>${face(body)}<div class="opts one">${q.opts.map((o, i) => `<button class="opt${ja ? '' : ' zh'}" data-act="opt" data-i="${i}"${ja ? ' lang="ja"' : ''}>${ja ? rubyG(o[0]) : esc(o[0])}</button>`).join('')}</div>`, '<p class="fine keys">按 1 到 4 选择</p>');
  if (type === 'hear') say(id);
}
/* difficult points */
async function askHard(id, where) {
  await during(hard.load());
  const c = card(id), v = hard.question(id, c ? c[3] : 0), q = s.q = { id, where, type: pref('mode') === 'flip' ? 'flip' : 'hard', kind: 'ask', silent: true }; s.t = now();
  const face = inner => `<div class="sign"><div class="face"><span class="lvl">${v.x.lv}</span><div class="pos" style="margin-top:2px">难点</div>${inner}</div>${band(c)}</div>`;
  if (q.type === 'flip') return frame(`<p class="hint">想一想区别在哪里</p>${face(`<p class="mean" style="font-size:23px;margin-top:8px">${rich(v.x.t)}</p>`)}`, '<button class="btn main" data-act="reveal">看答案</button>');
  q.opts = v.opts; q.why = v.why; if (v.gap) q.full = [v.q.replace('（　）', () => `\u0001${v.opts.find(o => o[1])[0]}\u0002`), v.zh];
  frame(`<p class="hint">${rich(v.x.t)}</p>${face(v.gap ? `<p class="sent" lang="ja" style="padding-top:8px">${hard.gapped(v.q)}</p><p class="mean" style="font-size:17px">${rich(v.zh)}</p>` : `<p class="mean" style="font-size:20px;margin-top:8px">${rich(v.q)}</p>`)}<div class="opts one${q.opts.every(o => bare(o[0]).length < 12) ? ' two2' : ''}">${q.opts.map((o, i) => `<button class="opt${v.ja ? '' : ' zh'}" data-act="opt" data-i="${i}"${v.ja ? ' lang="ja"' : ''}>${rubyG(o[0])}</button>`).join('')}</div>`, '<p class="fine keys">按 1 到 4 选择</p>');
}
/* grammar questions */
const GTYPES = ['mean', 'order', 'cloze', 'rev', 'order', 'cloze', 'mean', 'order', 'cloze'];
const gsegs = m => bare(m).split(/[；、，。…\/（）()“”？?！\s]+/).filter(x => x.length > 1);
function otherGram(g, n, key) {
  const li = WORDS.indexOf(g.lv), mine = gsegs(g.m), out = [], used = new Set([key(g)]), cmp = bare(g.cmp + g.note + g.d);
  const pool = shuffle(gram.slice(GSTART[li], GSTART[li + 1]).filter(x => x !== g && !metaP(x.p) && !/[ぁ-ヺ]/.test(x.m)));
  for (const x of pool) {
    if (out.length === n) break;
    const lit = bare(shortP(x.p)).split(/[〜～／・]/).filter(t => t.length > 1);
    if (used.has(key(x)) || lit.some(t => cmp.includes(t)) || gsegs(x.m).some(a => mine.some(b => a.includes(b) || b.includes(a)))) continue;
    used.add(key(x)); out.push(x);
  }
  return out;
}
async function askGram(id, where) {
  const g = await during(ensureG(id)), c = card(id), m = pref('mode'), at = c ? c[0] + c[4] : s.done, orders = g.ex.map((e, i) => e[2] ? i : -1).filter(i => i >= 0);
  let type = where === 'check' ? 'cloze' : m === 'flip' ? 'flip' : m === 'type' ? 'order' : GTYPES[at % 9];
  if (type === 'order' && (!orders.length || m === 'choice')) type = 'cloze';
  if ((type === 'mean' || type === 'rev') && (metaP(g.p) || /[ぁ-ヺ]/.test(g.m))) type = 'cloze'; // the meaning would name the pattern
  const q = s.q = { id, where, type, kind: 'ask' }; s.t = now();
  const face = inner => `<div class="sign"><div class="face"><span class="lvl">${g.lv}</span>${inner}</div>${band(c)}</div>`;
  const pat = `<div class="word pat${psize(shortP(g.p))}" lang="ja" data-ask>${rubyG(shortP(g.p))}</div>`;
  const opts = (hint, body, ja) => frame(`<p class="hint">${where === 'check' ? '马上确认一下：' : ''}${hint}</p>${face(body)}<div class="opts">${q.opts.map((o, i) => `<button class="opt${ja ? '' : ' zh'}" data-act="opt" data-i="${i}"${ja ? ' lang="ja"' : ''}>${ja ? rubyG(o[0]) : rich(o[0])}</button>`).join('')}</div>`, '<p class="fine keys">按 1 到 4 选择</p>');
  if (type === 'flip') return frame(`<p class="hint">想一想意思和接续</p>${face(pat)}`, '<button class="btn main" data-act="reveal">看答案</button>');
  if (type === 'cloze') {
    const x = g.qs[(c ? c[3] : 0) % g.qs.length];
    q.opts = shuffle(x[1].map((t, i) => [t, i ? 0 : 1])); q.why = x[3]; q.full = [x[0].replace('（　）', () => `\u0001${x[1][0]}\u0002`), x[2]];
    q.exi = Math.max(0, g.ex.findIndex(e => bare(e[0]) === bare(x[0].replace('（　）', () => x[1][0])))); q.silent = q.exi === 0 && bare(g.ex[0][0]) !== bare(x[0].replace('（　）', () => x[1][0]));
    return opts('选出空格里的词', `<p class="sent" lang="ja">${rubyG(x[0]).replace('（　）', '<span class="gap" role="img" aria-label="空格"></span>')}</p><p class="mean" style="font-size:17px">${rich(x[2])}</p>`, true);
  }
  if (type === 'mean') { q.silent = true; q.opts = shuffle([[g.m, 1], ...otherGram(g, 3, x => x.m).map(x => [x.m, 0, bare(shortP(x.p))])]); return opts('这个句型是什么意思？', pat, false); }
  if (type === 'rev') { q.silent = true; q.opts = shuffle([[shortP(g.p), 1], ...otherGram(g, 3, x => shortP(x.p)).map(x => [shortP(x.p), 0, bare(x.m)])]); return opts('哪个句型表示这个意思？', `<div class="ask" style="font-size:22px">${rich(g.m)}</div>`, true); }
  q.exi = orders[(c ? c[3] : 0) % orders.length];
  const e = g.ex[q.exi]; q.parts = e[2]; q.line = [];
  do q.pool = shuffle(e[2].map((_, i) => i)); while (q.pool.every((v, i) => v === i));
  frame(`<p class="hint">按顺序点，组成句子</p>${face(`<div class="ask" style="font-size:21px">${rich(e[1])}</div><p class="pos">用上「<span lang="ja">${rubyG(shortP(g.p))}</span>」</p>`)}<div class="line" id="line" aria-live="polite"></div><div class="tiles2" id="pool"></div>`,
    '<div class="rates" style="grid-template-columns:minmax(6.4em,1fr) 2fr"><button data-act="giveup">想不起来</button><button class="o" data-act="submit" id="ok" disabled>确定</button></div>');
  drawOrder();
}
function drawOrder() {
  const q = s.q, tile = (i, where) => `<button class="tile" lang="ja" data-act="tile" data-i="${i}" data-from="${where}">${rubyG(q.parts[i].replace(/。$/, ''))}</button>`;
  $('#line').innerHTML = q.line.map(i => tile(i, 'line')).join('') || '<span class="muted">点下面的词块</span>';
  $('#pool').innerHTML = q.pool.map(i => q.line.includes(i) ? `<span class="tile used" lang="ja" aria-hidden="true">${rubyG(q.parts[i].replace(/。$/, ''))}</span>` : tile(i, 'pool')).join('');
  $('#ok').disabled = q.line.length < q.parts.length;
}
function moveTile(b) {
  const q = s.q, i = +b.dataset.i; if (!q?.parts || q.res != null) return;
  if (b.dataset.from === 'line') q.line = q.line.filter(x => x !== i); else q.line.push(i);
  drawOrder();
}
function choose(i) {
  const q = s.q; if (!q?.opts || q.res != null) return;
  const ok = !!q.opts[i][1], box = $('.opts'); box.classList.add('over');
  [...box.children].forEach((b, j) => { b.disabled = true; if (q.opts[j][1]) b.classList.add('yes'); else if (j === i) b.classList.add('no'); });
  resolve(ok, box.outerHTML);
}
function submit(give) {
  const q = s.q; if (!q || q.res != null) return;
  if (q.parts) {
    if (!give && q.line.length < q.parts.length) return;
    const ok = !give && q.line.every((v, i) => v === i);
    return resolve(ok, give || ok ? '' : `<p class="hint">你排的是 <span lang="ja">${rubyG(q.line.map(i => q.parts[i].replace(/。$/, '')).join(' '))}</span></p>`, !give && !ok && '我的语序也说得通，算我记得');
  }
  const v = $('#answer').value.trim(); if (!v && !give) return $('#answer').focus();
  const ok = !give && (typeof q.id === 'number' ? K.acceptsKana(word[q.id].k, v) : K.acceptsRomaji(q.id, v));
  resolve(ok, give || ok ? '' : `<p class="hint">你写的是 <span lang="ja">${esc(typeof q.id === 'number' ? K.normKana(v) : v)}</span></p>`, !give && !ok && '只是打错了，算我记得');
}
function resolve(ok, extra = '', typo = false) {
  const q = s.q, c = card(q.id), num = typeof q.id === 'number'; q.res = ok;
  if (q.where === 'check') {
    if (ok) { learnIt(q.id); if (pref('auto') && !q.silent) say(q.id); if (q.why) $('.stage').insertAdjacentHTML('beforeend', `<p class="note" style="margin-top:14px">${rich(q.why)}</p>`); $('.act').innerHTML = '<p class="verdict good">对了，10 分钟后再确认一次</p><button class="btn main" data-act="next">继续</button>'; return; }
    s.group.check.push(q.id);
  } else if (q.where === 'free') { s.done++; s.rev++; if (ok) s.ok++; }
  const wrongInfo = !ok && q.opts ? q.opts.filter(o => o[2]).map(o => `${esc(o[2])} ${esc(bare(o[0]))}`).join('；') : '';
  const top = $('.stage'), st = c ? c[0] : 0, n = g => S.nextStage(st, g);
  const filled = q.full ? `<div class="filled"><p class="sent" lang="ja">${rubyG(q.full[0]).replace('\u0001', '<mark>').replace('\u0002', '</mark>')}</p><p class="muted">${rich(q.full[1])}</p>${q.why ? `<p style="margin-top:8px">${rich(q.why)}</p>` : ''}</div>` : q.parts ? `<div class="filled"><p class="sent" lang="ja">${rubyG(q.parts.join(''))}</p><p class="muted">${rich(gram[gn(q.id)].ex[q.exi][1])}</p></div>` : '';
  const reason = isD(q.id) && q.why && !q.full ? `<div class="filled"><p style="padding-top:10px">${rich(q.why)}</p></div>` : '';
  const claim = typo && q.where === 'review' ? `<p class="hint"><button class="link" data-act="rate" data-g="ok">${typo}</button></p>` : '';
  top.innerHTML = `${extra}${claim}${filled}${reason}<div style="margin-top:14px">${cardOf(q.id, c)}</div>${wrongInfo ? `<p class="note fine">其他选项：${wrongInfo}</p>` : ''}`;
  const btn = (g, name, cls = '') => `<button class="${cls}" data-act="rate" data-g="${g}">${name}<span>${n(g) === S.DONE ? '已掌握' : S.LABEL[n(g)] + '后'}</span></button>`;
  let act;
  if (q.where !== 'review') act = `<p class="verdict ${ok ? 'good' : 'bad'}">${ok ? '答对了' : '再记一下'}</p><button class="btn main" data-act="next">继续</button>`;
  else if (q.type === 'flip') act = `<div class="rates">${btn('forget', '忘记', 'f')}${btn('vague', '模糊')}${btn('ok', '记得', 'o')}${btn('easy', '简单')}</div>`;
  else if (ok) act = `<p class="verdict good">答对了，感觉怎么样？</p><div class="rates three">${btn('vague', '模糊')}${btn('ok', '记得', 'o')}${btn('easy', '简单')}</div>`;
  else act = `<p class="verdict bad">没记住，10 分钟后再来</p><button class="btn main" data-act="rate" data-g="forget">继续</button>`;
  $('.act').innerHTML = act;
  if (pref('auto') && !q.silent && !isD(q.id)) say(q.id);
  if (!num && !isG(q.id) && !isD(q.id)) animate(top);
  scrollTo(0, 0);
}
const spent = () => Math.min(60, Math.round((now() - s.t) / 1000));
function learnIt(id) {
  const old = card(id); if (old) return;
  setCard(id, S.learn(now()));
  const d = typeof id === 'number' ? [1, 0, 0, 0, spent()] : isG(id) ? [0, 0, 0, 0, spent(), 1] : [0, 1, 0, 0, spent()];
  addLog(d); s.done++; s.fresh++; s.hist.push({ id, old: null, d, fresh: 1 });
}
function rateIt(g) {
  const q = s.q; if (!q || q.res == null || q.rated || q.where !== 'review') return;
  q.rated = true;
  const old = card(q.id); if (!old) return next();
  setCard(q.id, S.rate(old, g, now()));
  const d = [0, 0, 1, g === 'forget' ? 0 : 1, spent()];
  addLog(d); s.done++; s.rev++; if (g !== 'forget') s.ok++;
  s.hist.push({ id: q.id, old, d }); next();
}
function undo() {
  const h = s?.hist.pop(), me = s; if (!h) return;
  const again = () => { if (s === me) next(); };
  setCard(h.id, h.old ? [...h.old.slice(0, 5), now()] : blank());
  addLog(h.d.map(v => -v)); s.done--;
  if (h.fresh) s.fresh--; else { s.rev--; if (h.d[3]) s.ok--; }
  if (!h.fresh) return ask(h.id, 'review').catch(again);
  s.group ||= { intro: [], check: [] };
  if (s.q?.kind === 'intro') s.group.intro.unshift(s.q.id); // keep the item now on screen
  else if (s.q?.where === 'check' && s.q.res == null) s.group.check.unshift(s.q.id);
  ask(h.id, 'check').catch(again);
}
function waiting(a) {
  s.q = { kind: 'wait' };
  const at = a[0][1][1] * 1000, left = () => Math.max(0, Math.ceil((at - now()) / 1000));
  const fmt = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  frame(`<div class="end"><h1>歇一会儿</h1><p>刚学的 ${a.length} 个还没到 10 分钟。隔一段时间再回想，才能真正记住。</p><p class="big-num" id="cd">${fmt(left())}</p><p class="muted">到时间会自动开始，也可以先离开，下次打开接着来。</p></div>`,
    '<div class="rates" style="grid-template-columns:1fr 1fr"><button data-act="quit">先离开</button><button class="o" data-act="now">现在就复习</button></div>');
  waitT = setInterval(() => { const n = left(), el = $('#cd'); if (!el) return clearInterval(waitT); el.textContent = fmt(n); if (!n) { clearInterval(waitT); next(); } }, 500);
}
function finish() {
  s.q = { kind: 'end' };
  const acc = s.rev ? Math.round(s.ok / s.rev * 100) : null, tomorrow = forecast(2)[1], free = s.mode === 'free';
  main.innerHTML = `<div class="lesson"><div class="end"><h1>${s.done ? '这一轮学完了' : '现在没有要学的'}</h1><div class="tiles" style="justify-content:center">
    ${s.fresh ? `<div><b>${s.fresh}</b><span>新学</span></div>` : ''}${s.rev ? `<div><b>${s.rev}</b><span>${free ? '练习' : '复习'}</span></div><div><b>${acc}%</b><span>记得</span></div>` : ''}<div><b>${streak()}</b><span>连续天数</span></div></div>
    <p class="muted">${free ? '自由练习不影响复习安排。' : tomorrow ? `明天有 ${tomorrow} 个要复习。` : ''}</p><div class="row"><button class="btn main" data-act="quit">返回</button></div></div></div>`;
}

/* ---------- kana page ---------- */
let kv = { kata: false, sel: 'あ' };
function viewKana(keep) {
  if (keep !== true) kv.open = false;
  const cell = k => k === '　' ? '<span></span>' : `<button class="kcell${card(k) || pref('kanaSkip') ? ' known' : ''}" data-act="kana" data-k="${k}" aria-current="${kv.sel === k}"><b lang="ja">${k}</b><span>${K.romajiOf(k)}</span></button>`;
  const t = k => kv.kata ? K.toKata(k) : k;
  main.innerHTML = `<div class="wrap"><section><h1>五十音</h1><p class="muted" style="margin:10px 0 18px">点一个假名，听发音、看笔顺。底部有蓝线的是学过的。</p>
    <div class="row" style="margin-bottom:22px"><div class="seg" role="group" aria-label="假名种类"><button data-act="kset" data-v="0" aria-pressed="${!kv.kata}">平假名</button><button data-act="kset" data-v="1" aria-pressed="${kv.kata}">片假名</button></div>
    ${Object.entries(K.GROUPS).map(([g, x]) => `<button class="btn small" data-act="kfree" data-g="${g}">练习${x.name}</button>`).join('')}</div>
    <div class="kana-page"><div class="stackv">${Object.values(K.GROUPS).map(x => `<h2 style="margin-top:22px">${x.name}</h2><div class="kgrid" style="grid-template-columns:repeat(${x.cols},minmax(0,1fr))">${x.rows.map(r => (r.length === 1 ? [r[0], '　', '　', '　', '　'] : r).map(k => cell(k === '　' ? k : t(k))).join('')).join('')}</div>`).join('')}</div>
    <div class="kside" id="kside"></div></div></section></div>`;
  loadStrokes().then(showKana);
}
function showKana(play) {
  const el = $('#kside'); if (!el) return;
  el.innerHTML = kanaCard(kv.sel, card(kv.sel), true) + '<button class="kshut" data-act="kshut" aria-label="关闭">✕</button>'; if (play === true) animate(el);
  el.parentElement.classList.toggle('open', !!kv.open); // on a phone the card is a panel at the bottom, where the finger already is
  if (!kv.open || getComputedStyle(el).position !== 'fixed') return;
  const c = main.querySelector('.kcell[aria-current=true]'), over = c ? c.getBoundingClientRect().bottom + 10 - el.getBoundingClientRect().top : 0;
  if (over > 0) scrollBy({ top: over, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

/* ---------- words page ---------- */
let wv = { lv: null, q: '', f: 'all', n: 60, th: '' }, gv = { lv: null, q: '', f: 'all', n: 60, th: '' };
const onG = () => here() === 'grammar', cur = () => onG() ? gv : wv;
const FILTER = { all: '全部', new: '未学', act: '学习中', done: '已掌握', star: '收藏', hard: '易忘' };
const stText = c => !c ? '未学' : c[0] === S.DONE ? '已掌握' : S.LABEL[c[0]];
const THEMES = ['四季与自然', '心绪与思念', '姿态与气质', '美与修养', '敬语与书信', '评论与书面语', '四字熟语', '惯用句与谚语', '文语副词与连接', '文学动词', '书面形容词'], GTHEMES = ['文语与古典', '论述与书面', '含蓄与语气', '郑重敬语与书信'];
function viewWords() {
  const v = cur(), g = onG(); v.lv ??= pref('level');
  main.innerHTML = `<div class="wrap"><section><div class="headline"><h1>${g ? '语法' : '词库'}</h1><a class="btn small" href="#hard">难点对比</a></div><div class="tools"><div class="seg" role="group" aria-label="级别">${[...WORDS, '全部'].map((l, i) => `<button data-act="wlv" data-v="${i}" aria-pressed="${v.lv === i}">${l}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="筛选" style="justify-self:start">${Object.entries(FILTER).map(([k, t]) => `<button data-act="wf" data-v="${k}" aria-pressed="${v.f === k}">${t}</button>`).join('')}</div>
    <input id="search" type="search" placeholder="${g ? '搜索句型、罗马音或中文意思' : '搜索汉字、假名、罗马音或中文'}" aria-label="搜索" value="${esc(v.q)}">${v.lv === 5 ? `<label class="theme">主题 <select id="theme"><option value="">全部主题</option>${(g ? GTHEMES : THEMES).map(t => `<option${v.th === t ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}</div>${v.lv === 5 ? `<p class="muted" style="margin-bottom:14px">${g ? 'N1 考试之外的语法：读名著、论文和正式书信时会遇到。学完 N1 会自动排到，也可以现在就挑一类来学。文语部分看懂就好，不必会用。' : 'N1 之上的文雅词、书面语、敬语、四字熟语和惯用句。学完 N1 会自动排到，也可以现在就挑一个主题来学。'}</p>` : ''}
    <div id="wlist"><p class="loading">正在加载…</p></div></section></div>`;
  listWords();
}
const itemRow = (id, st) => { const w = isG(id) ? gram[gn(id)] : word[id]; return `<li><button class="it" data-act="open" data-id="${id}"><span><span class="w" lang="ja">${isG(id) ? esc(bare(w.p)) : esc(w.w)}</span>${isG(id) ? '' : `<span class="k" lang="ja">${esc(w.k)}</span>`}</span><span class="m">${esc(bare(w.m))}</span><span class="st">${st}</span></button></li>`; };
let hits = [];
async function listWords() {
  const v = cur(), g = onG(), lv = v.lv, top = 6, wide = lv === top, ST = g ? GSTART : START;
  try { await Promise.all((wide ? [...Array(top).keys()] : [lv]).map(g ? loadGram : loadLevel)); } catch { const e = $('#wlist'); if (e) e.innerHTML = '<p>内容没有加载出来。<button class="link" data-act="wretry">重试</button></p>'; return; }
  const el = $('#wlist'); if (!el || v !== cur() || lv !== v.lv) return;
  const q = v.q.trim().toLowerCase(), kana = q ? K.normKana(q) : '', latin = /^[a-z' -]+$/.test(q);
  hits = [];
  for (let i = wide ? 0 : ST[lv]; i < (wide ? ST[top] : ST[lv + 1]); i++) {
    const id = g ? 'g' + i : i, w = g ? gram[i] : word[i], c = card(id);
    if (lv === 5 && v.th && w.theme !== v.th) continue;
    if (v.f === 'new' && c || v.f === 'act' && !S.isActive(c) || v.f === 'done' && c?.[0] !== S.DONE || v.f === 'star' && !marked(id) || v.f === 'hard' && !(c && c[4] > 1)) continue;
    if (q) {
      const text = g ? bare(w.p) : w.w, read = g ? K.toHira(w.p.replace(KJ, '$2')).replace(/[〜～\s]/g, '') : K.toHira(w.k);
      if (!((!latin && (text.includes(q) || bare(w.m).includes(q))) || (kana && (g ? read.includes(kana) : read.startsWith(kana))))) continue;
    }
    hits.push(id);
  }
  if (v.f === 'hard') hits.sort((a, b) => card(b)[4] - card(a)[4]);
  if (kana && !g) hits.sort((a, b) => (K.toHira(word[a].k) !== kana && word[a].w !== q) - (K.toHira(word[b].k) !== kana && word[b].w !== q));
  const fresh = !hiraReady() ? 0 : Math.min(g ? 5 : 10, hits.filter(id => !card(id)).length);
  const empty = { star: '还没有收藏。点卡片右上角的星标就会出现在这里。', hard: '这里会列出忘记过两次以上的内容。', done: '还没有掌握的。走完 120 天的复习就算掌握。', act: '还没有正在学的。' }[v.f] || '没有找到。换个写法试试。';
  el.innerHTML = hits.length ? `<div class="row" style="margin-bottom:12px"><span class="muted">${hits.length.toLocaleString()} 个</span><button class="btn small" data-act="wfree">随机练习 ${Math.min(20, hits.length)} 个</button>${fresh ? `<button class="btn small main" data-act="wlearn">学 ${fresh} 个新${g ? '语法' : '词'}</button>` : ''}</div><ul class="list${g ? ' glist' : ''}">${hits.slice(0, v.n).map(id => itemRow(id, stText(card(id)))).join('')}</ul>${hits.length > v.n ? '<p style="margin-top:16px"><button class="btn" data-act="wmore">再显示 60 个</button></p>' : ''}` : `<p class="muted">${empty}</p>`;
}
let openId = null;
async function openWord(id) {
  openId = id; const g = isG(id), at = location.hash; if (g) await ensureG(id); else { await ensure(id); A.preload(id); }
  if (openId !== id || at !== location.hash) return; const c = card(id), d = $('#dlg');
  const info = c ? c[0] === S.DONE ? '已掌握，不再安排复习。' : `下次复习：${c[1] <= now() / 1000 ? '现在' : c[0] === 0 ? '10 分钟内' : (() => { const x = new Date(c[1] * 1000); return `${x.getMonth() + 1} 月 ${x.getDate()} 日`; })()}。现在还记得的可能性约 ${Math.round(S.recall(c, now()) * 100)}%（估算），忘记过 ${c[4]} 次。` : '还没有学。';
  d.innerHTML = `${g ? gramCard(gram[gn(id)], c) : wordCard(word[id], c)}<p style="margin:14px 0 6px">${info}</p>${g ? gramMore(gram[gn(id)]) : wordMore(word[id])}<div class="row dact">${g ? '<button class="btn small" data-act="drill">做练习</button>' : ''}
    ${c ? '<button class="btn small" data-act="again">重新学</button>' : ''}${c?.[0] === S.DONE ? '' : '<button class="btn small" data-act="known">我已掌握</button>'}<button class="btn small main" data-act="shut" style="margin-left:auto">关闭</button></div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0;
  hard.related(id).then(list => { if (openId !== id || !d.open || !list.length) return; d.querySelector('.dact').insertAdjacentHTML('beforebegin', `<div class="note"><b>相关难点</b><br>${list.map(x => `<button class="link" data-act="hopen" data-id="${x.id}">${rich(x.t)}</button>`).join('<br>')}</div>`); }).catch(() => {});
}

/* ---------- progress ---------- */
function viewProgress() {
  const all = cards(), gs = all.filter(x => isG(x[0])).length, w = all.filter(x => typeof x[0] === 'number'), wg = all.filter(x => typeof x[0] === 'number' || isG(x[0])), done = wg.filter(x => x[1][0] === S.DONE).length;
  let rev = 0, ok = 0, secs = 0; const cal = [], t = new Date(now() - 4 * 36e5), back = (t.getDay() + 6) % 7 + 7 * 14;
  for (let i = back; i >= 0; i--) { const key = S.dayAt(now(), -i), l = logDay(key), n = studied(l); if (i < 30) { rev += l[2]; ok += l[3]; secs += l[4]; } cal.push([key, n]); }
  const hard = wg.filter(x => x[1][4] > 1).sort((a, b) => b[1][4] - a[1][4]).slice(0, 8);
  const l = n => n === 0 ? '' : n < 30 ? 'l1' : n < 100 ? 'l2' : 'l3', days = cal.filter(c => c[1]).length;
  main.innerHTML = `<div class="hero" style="padding-bottom:30px"><div class="wrap"><h1>${wg.length ? `学过 ${w.length.toLocaleString()} 个单词${gs ? `，${gs} 个语法` : ''}` : '进度会记在这里'}</h1><div class="tiles">
    <div><b>${done.toLocaleString()}</b><span>已掌握</span></div><div><b>${streak()}</b><span>连续天数</span></div>${rev ? `<div><b>${Math.round(ok / rev * 100)}%</b><span>近 30 天记得率</span></div>` : ''}<div><b>${Math.round(secs / 60)}</b><span>近 30 天分钟数</span></div>${reader.doneCount() ? `<div><b>${reader.doneCount()}</b><span>读过的课文</span></div>` : ''}</div></div></div>
  <div class="wrap"><section style="padding-bottom:0"><h2>测试</h2><p class="muted">定级测试帮你找到起点，升级测试检查一级学得怎么样。</p><p style="margin-top:12px"><button class="btn" data-act="goTests">去测试</button> <a class="btn" href="#read-after">N1 之后考什么</a></p></section><section class="two"><div><h2>未来两周的复习量</h2>${forecastHTML(14)}</div><div><h2>各级进度</h2>${levelBars()}</div></section>
  <section class="two" style="padding-top:0"><div><h2>最近 15 周</h2><div class="cal" role="group" aria-label="每日学习量">${cal.map(([k, n]) => `<button class="${l(n)}" tabindex="-1" data-tip="${k}：${n} 个" aria-label="${k}，${n} 个"></button>`).join('')}</div><p class="fine" style="margin-top:10px">颜色越深，当天学习和复习的越多。这段时间共学习 ${days} 天。</p></div>
  <div><h2>最容易忘的</h2><div id="hard">${hard.length ? '' : '<p class="muted">忘记过两次以上的会列在这里。</p>'}</div></div></section></div>`;
  if (hard.length) Promise.all(hard.map(h => isG(h[0]) ? ensureG(h[0]) : ensure(h[0]))).then(() => { const e = $('#hard'); if (e) e.innerHTML = `<ul class="list">${hard.map(h => itemRow(h[0], `忘记 ${h[1][4]} 次`)).join('')}</ul>`; }).catch(() => {});
}

/* ---------- settings ---------- */
function viewPrefs() {
  const sel = (id, label, note, opts) => `<div class="field"><label for="p-${id}">${label}</label>${note ? `<p>${note}</p>` : ''}<select id="p-${id}" data-pref="${id}">${opts.map(([v, t]) => `<option value="${esc(JSON.stringify(v))}"${pref(id) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
  main.innerHTML = `<div class="wrap narrow"><section><h1 style="margin-bottom:14px">设置</h1>
  ${sel('npd', '每天新单词', '20 个大约一年半学完全部级别。复习量约为新词的 8 倍。', [5, 10, 15, 20, 30, 50].map(n => [n, n + ' 个']).concat([[0, '只复习']]))}
  ${sel('gpd', '每天新语法', '自动：让每一级的语法和单词差不多同时学完。', [['auto', '自动'], [0, '不学新的'], [1, '1 个'], [2, '2 个'], [3, '3 个'], [5, '5 个']])}
  ${sel('kpd', '每天新假名', '', [10, 15, 25, 50].map(n => [n, n + ' 个']))}
  ${sel('kanaSkip', '五十音课程', '学完平假名后才开始学单词和语法；带片假名的词等学完片假名再出现。', [[false, '按顺序学'], [true, '跳过，我已经会了']])}
  ${sel('level', '从哪一级开始', '更低级别的单词和语法不会安排。N1 之后会接着学高级词汇和语法。拿不准可以做<a href="#tests">定级测试</a>。', LEVELS.map((l, i) => [i, l]))}
  ${sel('mode', '复习方式', '智能混合会随熟悉程度变化：先认意思和读音，再听音、排句子，最后拼写。', Object.entries(MODES))}
  ${sel('furi', '例句假名标注', '', [[true, '显示'], [false, '隐藏']])}
  ${sel('auto', '自动播放发音', '', [[true, '开'], [false, '关']])}
  ${sel('voice', '单词的声音', A.hasVoice() ? '语法例句和常用语男女声交替，会话里每个角色声音不同。单词例句用设备的日语语音。' : '单词例句要用设备的日语语音，这台设备没有，所以不能朗读；其他内容不受影响。', [['f', '女声'], ['m', '男声'], ['mix', '男女交替'], ['device', '设备语音']])}
  ${sel('speed', '发音速度', '单词、例句、五十音和听力都按这个速度播放，音调不变。<button class="link" data-act="tryVoice">试听句子</button> <button class="link" data-act="tryWord">试听单词</button><br>手机听不到时，请调高媒体音量；在微信里打开的，请改用系统浏览器。', [[.65, '很慢'], [.8, '慢一点'], [1, '正常']])}</section>
  <section style="padding-top:0" class="stackv"><h2>备份</h2><p class="muted">${{ local: '进度目前只保存在这个浏览器里，建议偶尔备份。', connecting: '正在连接云端。', error: '暂时连不上云端，进度先保存在这个浏览器里，连上后自动同步。' }[D.sync.state] || '进度会同步到你的 Claude 账号，换设备打开这个页面就能接着学。'}</p>
  <div class="row"><button class="btn small" data-act="save" id="dl" hidden>下载备份文件</button><button class="btn small" data-act="copy">复制备份</button></div>
  <label for="restore" style="display:block">恢复：粘贴备份内容，或选择备份文件</label><textarea id="restore" spellcheck="false"></textarea>
  <div class="row"><input type="file" id="file" accept=".json,application/json" aria-label="选择备份文件"><button class="btn small" data-act="restore">恢复</button></div></section>
  <section style="padding-top:0" class="stackv"><h2>重新开始</h2><p class="muted">清除所有学习记录和收藏。各项设置会保留。</p><button class="btn small danger" data-act="reset">清除学习记录</button></section>
  <section style="padding-top:0" class="stackv fine"><h2 style="color:var(--ink)">关于内容</h2>
  <p>JLPT 官方不公布词汇表，这里的分级来自学习者整理的词表，仅供参考。</p>
  <p>单词、释义和例句：《【egg rolls】JLPT N1～N5 一万词》（<a href="https://github.com/5mdld/anki-jlpt-decks">egg rolls</a>，<a href="https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans">CC BY-NC 4.0</a>），经 NihonList 整理，本页改了排序和格式。只能用于个人学习，不可商用。</p>
  <p>语法讲解、例句和大部分选择题：<a href="https://github.com/mikechengx/yume-nihongo">yume 愚昧酱日语</a>，Copyright (c) 2026 mikecheng，MIT 许可。本页改了排序，补写了 195 道题，并加了排句子练习。升级测试的阅读、听力和部分词汇语法题也来自这里。语法级别同样是参考。</p>
  <p>高级词汇（407 个）、高级语法（54 条）、难点（48 个）和“进阶”内容的讲解、例句和题目为本页编写，声调参考 Open JTalk 词典，个别词可能与你的词典不同。</p>
  <p>会话短剧「林雨的东京留学一年」同样来自 yume 愚昧酱日语（MIT）。</p>
  <p>名著和课文选段的原文来自<a href="https://www.aozora.gr.jp/">青空文库</a>的志愿者录入文本，作者的著作权都已到期；古文、和歌、俳句和歌词为公有领域作品。译文、题目、分级短文和常用语为本页编写。</p>
  <p>五十音录音：FUN! JAPAN Learning，经 Kana Sounds 数据集整理（<a href="https://creativecommons.org/licenses/by/4.0/deed.zh-hans">CC BY 4.0</a>），已转码。笔顺：<a href="https://kanjivg.tagaini.net">KanjiVG</a>，Ulrich Apel（<a href="https://creativecommons.org/licenses/by-sa/3.0/deed.zh-hans">CC BY-SA 3.0</a>）。字形对照：OpenCC（Apache 2.0）。汉字读音：KANJIDIC2，EDRDG（<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans">CC BY-SA 4.0</a>），经 kanji-data 整理。</p>
  <p>单词、例句、会话和课文的声音由 VOICEVOX 合成，读音和声调按词典标注设定。声音：VOICEVOX:九州そら（女声）、VOICEVOX:玄野武宏（男声）、VOICEVOX:四国めたん、VOICEVOX:春日部つむぎ、VOICEVOX:剣崎雌雄、VOICEVOX:雀松朱司（会话角色）。</p>
  <details><summary>MIT 许可全文</summary><p lang="en">Copyright (c) 2026 mikecheng (yume-nihongo); Copyright (c) 2019 David Gouveia (kanji-data). Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</p></details></section></div>`;
  downloads.then(d => { const b = $('#dl'); if (b && d) b.hidden = false; });
}
const nativeSave = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };
const downloads = (async () => { if (!window.claude) return nativeSave; try { return await window.claude?.use?.('downloads') || null; } catch { return null; } })();
function confirmBox(title, text, yes, act) {
  const d = $('#dlg');
  d.innerHTML = `<div class="stackv"><h2>${title}</h2><p>${text}</p><div class="row"><button class="btn small danger" data-act="${act}">${yes}</button><button class="btn small" data-act="shut">取消</button></div></div>`;
  d.showModal();
}
function applyPrefs() { A.opts.speed = pref('speed'); A.opts.voice = pref('voice') === 'pack' ? 'f' : pref('voice'); document.body.classList.toggle('nofuri', !pref('furi')); }

/* ---------- actions ---------- */
const act = {
  start: () => begin('all'), startReview: () => begin('review'), early: () => begin('early'),
  extra: () => { begin('all'); s.extra = 10; }, extraG: () => { begin('all'); s.extraG = 2; }, tile: moveTile,
  gex: b => sayEx(+b.dataset.g, +b.dataset.i).catch(() => toast('发音没有加载出来，请检查网络。')), drill: () => { const id = openId; $('#dlg').close(); begin('free', [id, id, id]); }, retry: () => next(), quit, next: () => next(), now: () => { s.early = new Set(plan().soon.map(x => x[0])); next(); },
  skipKana: () => { setPref('kanaSkip', true); route(); }, force: () => { setPref('force', S.dayKey(now())); route(); },
  opt: b => choose(+b.dataset.i), submit: () => submit(false), giveup: () => submit(true), reveal: () => resolve(true), rate: b => rateIt(b.dataset.g), undo,
  say: () => say($('#dlg').open ? openId : s?.q ? s.q.id : kv.sel), sent: b => A.sayText(b.dataset.t), redraw: () => animate(main), tryWord: () => A.sayWord(1014, 'さくら').catch(() => toast('发音没有加载出来，请检查网络。')), tryVoice: () => A.saySentence(12, 0, '').catch(() => toast('发音没有加载出来，请检查网络。')),
  mark: b => { const id = isG(b.dataset.id) ? b.dataset.id : +b.dataset.id, on = !marked(id); D.put('marks', id, [on ? 1 : 0, now()]); b.setAttribute('aria-pressed', on); toast(on ? '已收藏' : '已取消收藏'); },
  kana: b => { kv.sel = b.dataset.k; main.querySelectorAll('.kcell').forEach(x => x.setAttribute('aria-current', x === b)); kv.open = true; showKana(true); say(kv.sel); }, kshut: () => { kv.open = false; $('#kside').parentElement.classList.remove('open'); main.querySelector('.kcell[aria-current=true]')?.focus({ preventScroll: true }); },
  kset: b => { kv.kata = b.dataset.v === '1'; kv.sel = kv.kata ? K.toKata(kv.sel) : K.toHira(kv.sel); viewKana(true); },
  kfree: b => begin('free', shuffle(K.groupKana(b.dataset.g, kv.kata)).slice(0, 25)),
  wlv: b => { cur().lv = +b.dataset.v; cur().n = 60; viewWords(); }, wf: b => { cur().f = b.dataset.v; cur().n = 60; viewWords(); }, wmore: () => { cur().n += 60; listWords(); }, wretry: () => listWords(),
  wlearn: () => begin('pick', hits.filter(id => !card(id)).slice(0, onG() ? 5 : 10)),
  wfree: () => begin('free', shuffle([...hits]).slice(0, 20)), open: b => openWord(isG(b.dataset.id) ? b.dataset.id : +b.dataset.id).catch(() => toast('没有加载出来，请检查网络。')),
  shut: () => $('#dlg').close(), tone: b => showTone(+b.dataset.id), tshut: () => $('#tone').close(),
  tsay: b => A.sayWord(+b.dataset.id, b.dataset.k).catch(() => toast('发音没有加载出来，请检查网络。')),
  known: () => { const c = card(openId) || [0, 0, 0, 0, 0, 0]; setCard(openId, [S.DONE, 0, Math.floor(now() / 1000), c[3], c[4], now()]); $('#dlg').close(); toast('已标为掌握，不再安排复习'); refresh(); },
  again: () => { setCard(openId, blank()); $('#dlg').close(); toast('已放回未学'); refresh(); },
  copy: () => (navigator.clipboard?.writeText(D.exportAll()) || Promise.reject()).then(() => toast('备份已复制'), () => toast('没有复制成功，请改用下载备份文件')),
  save: async () => { const d = await downloads; try { await d.save({ filename: `日语进度-${S.dayKey(now())}.json`, data: new Blob([D.exportAll()], { type: 'application/json' }) }); } catch { toast('没有保存文件'); } },
  restore: async () => { const f = $('#file').files[0]; try { const n = D.importAll(f ? await f.text() : $('#restore').value); applyPrefs(); viewPrefs(); toast(`已恢复 ${n} 条记录`); } catch { toast('这不是有效的备份内容'); } },
  reset: () => confirmBox('清除所有学习记录？', '单词进度、五十音进度、收藏和学习日历都会清空，所有设备同步生效。清除后不能撤销，可以先复制一份备份。', '清除', 'resetYes'),
  resetYes: () => { setPref('resetAt', now()); $('#dlg').close(); toast('学习记录已清除'); location.hash = 'today'; route(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { A.unlock(); act[b.dataset.act]?.(b); } else if (e.target.matches?.('dialog')) e.target.close(); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'tform') submit(false); });
let typeT = 0;
// with the on-screen keyboard up, bars step aside and the search field moves to the top
const field = e => e.target.matches?.('#answer,#search') && matchMedia('(pointer:coarse)').matches;
document.addEventListener('focusin', e => { if (field(e)) { document.body.classList.add('typing'); setTimeout(() => e.target.id === 'search' ? e.target.scrollIntoView({ block: 'start' }) : showLive(), e.target.id === 'search' ? 60 : 350); } });
const showLive = () => $('#live')?.scrollIntoView({ block: 'nearest' }); // keep the kana preview above the keyboard
document.addEventListener('focusout', e => { if (field(e)) document.body.classList.remove('typing'); });
document.addEventListener('input', e => {
  if (e.target.id === 'answer') { const v = e.target.value; $('#live').textContent = typeof s?.q?.id === 'number' && /[a-z]/i.test(v) ? K.romajiToKana(v) : ''; if (document.body.classList.contains('typing')) showLive(); }
  if (e.target.id === 'theme') { cur().th = e.target.value; cur().n = 60; listWords(); }
  if (e.target.id === 'search') { cur().q = e.target.value; cur().n = 60; clearTimeout(typeT); typeT = setTimeout(listWords, 180); }
});
document.addEventListener('change', e => { const k = e.target.dataset?.pref; if (k) { setPref(k, JSON.parse(e.target.value)); if (k === 'level') wv.lv = gv.lv = null; applyPrefs(); toast('已保存'); } });
document.addEventListener('keydown', e => {
  if (exam.active() && !e.ctrlKey && !e.metaKey && !e.altKey) return exam.key(e);
  if (e.key === 'Escape' && !$('#dlg').open && !$('#tone').open && $('.kana-page.open')) return act.kshut();
  if (!s || $('#dlg').open || $('#tone').open || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const typing = e.target.id === 'answer' && s.q?.res == null;
  if (e.key === 'Escape') return quit();
  if (typing) return;
  const rates = [...document.querySelectorAll('.act [data-act=rate]')];
  if (/^[1-4]$/.test(e.key)) { if (s.q?.res == null && s.q?.opts) choose(e.key - 1); else rates[e.key - 1]?.click(); }
  else if (e.key === 'p' || e.key === 'P') act.say();
  else if (e.key === 'Enter' || e.key === ' ') { if (e.target.closest('button') && e.target.matches(':focus-visible')) return; e.preventDefault(); ($('.act .o') || $('.act .main'))?.click(); }
});
const tip = $('#tip');
const showTip = e => { const b = e.target.closest?.('[data-tip]'); if (!b) { tip.hidden = true; return; } const r = b.getBoundingClientRect(); tip.textContent = b.dataset.tip; tip.hidden = false; const half = tip.offsetWidth / 2 + 6; tip.style.left = Math.min(innerWidth - half, Math.max(half, r.left + r.width / 2)) + 'px'; tip.style.top = Math.max(r.top + (b.querySelector('i') ? r.height * .12 : 0), 46) + 'px'; };
document.addEventListener('pointerover', showTip); document.addEventListener('focusin', showTip);

/* ---------- routing and start ---------- */
const exam = makeExam({ $, main, esc, rubyG, rich, bare, word, gram, loadLevel, loadGram, card, setCard, pref, setPref, alive, readingSet, others, hasKanji, LEVELS, START, GSTART, shuffle, toast, route: () => exit(), enter: () => enter(), ICON });
Object.assign(act, exam.act, { goTests: () => { location.hash = 'tests'; } });
const reader = makeReader({ $, main, esc, rubyG, rich, bare, word, ensure, card, setCard, addLog, setPref, pref, alive, shuffle, toast, LEVELS, ICON, begin, posText, loadLevel, hasKanji, ensureG, gram });
Object.assign(act, reader.act);
const hard = makeHard({ $, main, esc, rubyG, rich, bare, word, gram, ensure, ensureG, card, setCard, pref, alive, shuffle, toast, LEVELS, ICON });
Object.assign(act, hard.act);
const busy = () => !!s || exam.active();
const VIEWS = { read: reader.view, hard: hard.view, tests: exam.view, today: viewToday, kana: viewKana, words: viewWords, grammar: viewWords, progress: viewProgress, prefs: viewPrefs };
const here = () => { const h = location.hash.slice(1); return VIEWS[h] || /^(read-\w+|hard-\d+)$/.test(h) ? h : 'today'; };
function route() {
  if (location.hash === '#lesson') history.replaceState(null, '', '#' + cameFrom);
  if (s) { s = null; clearInterval(waitT); document.body.classList.remove('study'); }
  exam.close(); reader.leave(); hard.leave();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  tip.hidden = true;
  document.querySelectorAll('#nav a').forEach(a => a.hash === '#' + (here() === 'tests' ? 'progress' : here().startsWith('hard') ? 'grammar' : here().replace(/-.*/, '')) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const h = here(); if (h.startsWith('read-')) reader.open(h.slice(5)); else if (h.startsWith('hard-')) hard.open(+h.slice(5)); else VIEWS[h]();
}
function refresh() { if (busy()) return; const v = here(); if (/^(read|hard)-/.test(v)) return; if (v === 'words' || v === 'grammar') listWords(); else if (v !== 'prefs') { const y = scrollY; VIEWS[v](); scrollTo(0, y); } }
addEventListener('hashchange', () => { if (location.hash === '#lesson' && busy()) return; route(); scrollTo(0, 0); });
addEventListener('voice', () => { if (here() === 'prefs' && !busy() && !$('#restore')?.value) viewPrefs(); });
D.onChange(why => {
  if (why === 'remote') { applyPrefs(); if (!busy() && !$('#dlg').open) { refresh(); if (here() === 'prefs' && !$('#restore')?.value && document.activeElement?.tagName !== 'SELECT') viewPrefs(); } }
  if (why === 'blocked') toast('这个浏览器现在存不了进度。请关闭无痕模式或清理空间。');
  $('#sync').textContent = D.sync.blocked && D.sync.state === 'local' ? '无法保存' : { local: '保存在本机', connecting: '连接中', saving: '同步中', synced: '已同步', error: D.sync.note || '未同步，已存本机' }[D.sync.state];
});
// come back after midnight or after a break: refresh what is due
document.addEventListener('visibilitychange', () => { if (!document.hidden && here() === 'today') refresh(); });
setInterval(() => { if (here() === 'today' && !busy() && !document.hidden && !$('#dlg').open && !$('details[open]')) refresh(); }, 60000);

const hot = window.claude?.hot;
function boot(d) {
  if (d?.wv) wv = { ...wv, ...d.wv };
  if (d?.gv) gv = { ...gv, ...d.gv };
  applyPrefs(); $('#sync').textContent = '保存在本机'; route();
  if (d?.restore && $('#restore')) $('#restore').value = d.restore;
  if (!window.claude) watch(busy);
  D.connect().catch(() => { D.sync.state = 'local'; $('#sync').textContent = '保存在本机'; });
  if (!cards().length || pref('level') === 0) loadLevel(0).catch(() => {});
}
hot?.snapshot?.(() => ({ wv, gv, restore: $('#restore')?.value || '' }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
