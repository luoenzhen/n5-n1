// Kana tables, origin characters, and romaji input.
const rows = {
  sei: ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や　ゆ　よ', 'らりるれろ', 'わ　　　を', 'ん'],
  daku: ['がぎぐげご', 'ざじずぜぞ', 'だぢづでど', 'ばびぶべぼ', 'ぱぴぷぺぽ'],
};
const youHead = 'きしちにひみりぎじびぴ';
export const toKata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
export const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
const V = 'aiueo';
const cons = { 'あ': '', 'か': 'k', 'さ': 's', 'た': 't', 'な': 'n', 'は': 'h', 'ま': 'm', 'や': 'y', 'ら': 'r', 'わ': 'w', 'が': 'g', 'ざ': 'z', 'だ': 'd', 'ば': 'b', 'ぱ': 'p' };
const irregular = { 'し': 'shi', 'ち': 'chi', 'つ': 'tsu', 'ふ': 'fu', 'じ': 'ji', 'ぢ': 'ji', 'づ': 'zu', 'を': 'o', 'ん': 'n' };
export const ROMAJI = {}; // display spelling
const FILE = {};          // recording name
const alt = {};           // spellings accepted when typing
for (const r of [...rows.sei, ...rows.daku]) [...r].forEach((k, i) => {
  if (k === '　') return;
  const plain = k === 'ん' ? 'n' : cons[r[0]] + V[i];
  ROMAJI[k] = irregular[k] || plain;
  FILE[k] = k === 'を' ? 'wo' : k === 'ぢ' ? 'di' : k === 'づ' ? 'du' : ROMAJI[k];
  alt[k] = [...new Set([ROMAJI[k], plain])];
});
alt['ん'] = ['n', 'nn'];
const youRows = [...youHead].map(h => ['ゃ', 'ゅ', 'ょ'].map((y, i) => {
  const k = h + y, v = 'auo'[i], c = alt[h][alt[h].length - 1][0];
  const heb = { 'し': 'sh', 'ち': 'ch', 'じ': 'j' }[h];
  ROMAJI[k] = (heb || c + 'y') + v;
  alt[k] = [ROMAJI[k], c + 'y' + v];
  if (h === 'ち') alt[k].push('cy' + v);
  if (h === 'じ') alt[k].push('jy' + v);
  FILE[k] = ({ 'し': 'sy', 'ち': 'cy', 'じ': 'zy' }[h] || c + 'y') + v;
  return k;
}));
export const GROUPS = {
  sei: { name: '清音', cols: 5, rows: rows.sei.map(r => [...r]) },
  daku: { name: '浊音与半浊音', cols: 5, rows: rows.daku.map(r => [...r]) },
  you: { name: '拗音', cols: 3, rows: youRows },
};
const flat = g => GROUPS[g].rows.flat().filter(k => k !== '　');
export const HIRA_BASE = [...flat('sei'), ...flat('daku')];
export const KATA_BASE = HIRA_BASE.map(toKata);
export const KANA_ORDER = [...HIRA_BASE, ...KATA_BASE, ...flat('you'), ...flat('you').map(toKata)];
export const groupKana = (g, kata) => kata ? flat(g).map(toKata) : flat(g);
export const isKana = id => id in ROMAJI || toHira(id) in ROMAJI;
export const romajiOf = k => ROMAJI[toHira(k)];
export const fileOf = k => FILE[toHira(k)];
export const acceptsRomaji = (k, s) => alt[toHira(k)].includes(s.trim().toLowerCase());
export const isKatakana = k => /^[ァ-ヶ]/.test(k);

const H = 'あ安い以う宇え衣お於か加き幾く久け計こ己さ左し之す寸せ世そ曽た太ち知つ川て天と止な奈に仁ぬ奴ね祢の乃は波ひ比ふ不へ部ほ保ま末み美む武め女も毛や也ゆ由よ与ら良り利る留れ礼ろ呂わ和を遠ん无';
const K = 'ア阿イ伊ウ宇エ江オ於カ加キ幾ク久ケ介コ己サ散シ之ス須セ世ソ曽タ多チ千ツ川テ天ト止ナ奈ニ二ヌ奴ネ祢ノ乃ハ八ヒ比フ不ヘ部ホ保マ末ミ三ム牟メ女モ毛ヤ也ユ由ヨ與ラ良リ利ル流レ礼ロ呂ワ和ヲ乎ン尔';
export const ORIGIN = {};
for (const s of [H, K]) for (let i = 0; i < s.length; i += 2) ORIGIN[s[i]] = s[i + 1];

// Romaji to hiragana, so no Japanese keyboard is needed.
const map = { '-': 'ー', xtu: 'っ', ltu: 'っ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  she: 'しぇ', je: 'じぇ', che: 'ちぇ', thi: 'てぃ', dhi: 'でぃ', ti: 'ち', wi: 'うぃ', we: 'うぇ', who: 'うぉ', dhu: 'でゅ', twu: 'とぅ', tsa: 'つぁ', tso: 'つぉ', la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ' };
for (const v of 'aiueo') map['x' + v] = 'ぁぃぅぇぉ'[V.indexOf(v)];
for (const k in alt) if (k !== 'ん') for (const s of alt[k]) if (!(s in map)) map[s] = k;
map.wo = 'を'; map.o = 'お'; map.di = 'ぢ'; map.du = 'づ'; map.ji = 'じ'; map.zu = 'ず';
for (const [v, y] of [['a', 'ゃ'], ['u', 'ゅ'], ['o', 'ょ']]) map['dy' + v] ||= 'ぢ' + y;
export function romajiToKana(input) {
  const s = input.toLowerCase().replace(/[āīūēō]/g, c => ({ 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ei', 'ō': 'ou' })[c]);
  let out = '';
  for (let i = 0; i < s.length;) {
    const c = s[i], n = s[i + 1];
    if (c === 'n' && !(n && /[aiueoy]/.test(n))) {
      out += 'ん';
      i += n === "'" || (n === 'n' && !/[aiueoy]/.test(s[i + 2] || '')) ? 2 : 1;
      continue;
    }
    if (c === n && /[bcdfghjkmpqrstvwz]/.test(c) || (c === 't' && n === 'c')) { out += 'っ'; i++; continue; }
    let hit = 0;
    for (let L = 4; L > 0; L--) {
      const t = s.substr(i, L);
      if (t.length === L && map[t]) { out += map[t]; i += L; hit = 1; break; }
    }
    if (!hit) { out += c; i++; }
  }
  return out;
}
export const normKana = s => toHira(romajiToKana(s.normalize('NFKC'))).replace(/[~〜～\s・、。]/g, '');

// A typed answer: kana, or romaji in any common style (kinyoubi, kin'youbi, kinnyoubi; konnichiwa as it is spoken)
const SPOKEN_WA = new Set('こんにちは こんばんは では それでは じつは なかには または ようは ついては あるいは もしくは ひいては ならでは'.split(' '));
export function acceptsKana(kana, typed) {
  const want = normKana(kana), v = typed.normalize('NFKC').trim().toLowerCase();
  if (normKana(v) === want) return true;
  if (!/^[a-z' -]+$/.test(v)) return false;
  const ways = [v, v.replace(/nn(?=[aiueoy])/g, "n'"), v.replace(/nn?(?=y)/g, "n'")];
  const ear = s => s.replace(/づ/g, 'ず').replace(/ぢ/g, 'じ').replace(/を/g, 'お'); // zu and ji are also how づ and ぢ are written in romaji
  return ways.some(x => normKana(x) === want || ear(normKana(x)) === ear(want) || (SPOKEN_WA.has(kana) && /wa$/.test(x) && normKana(x.replace(/wa$/, 'ha')) === want));
}
// Pitch accent: split into morae and say which are high.
export function pitch(kana, accent) {
  kana = kana.replace(/〜/g, ''); // the dash of a prefix or suffix is not a sound
  const m = kana.match(/.[ゃゅょぁぃぅぇぉャュョァィゥェォヮ]*/g) || [];
  const a = '⓪①②③④⑤⑥⑦⑧⑨⑩'.indexOf((accent || '')[0]);
  if (!accent || a < 0 || /[-+]/.test(accent.split(',')[0]) || a > m.length) return null; // said as two groups: no single line to draw
  return m.map((t, i) => ({ t, high: a === 1 ? i === 0 : i > 0 && (a === 0 || i < a), drop: a > 0 && i === a - 1 }));
}
// Plausible wrong readings, the way JLPT kanji-reading questions are built.
const voiced = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'じ', つ: 'ず', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const unvoiced = Object.fromEntries(Object.entries(voiced).reverse().map(([a, b]) => [b, a]));
export function wrongReadings(word, kana, rnd = Math.random) {
  let tail = 0;
  while (tail < word.length - 1 && word[word.length - 1 - tail] === kana[kana.length - 1 - tail]) tail++;
  const stem = kana.slice(0, kana.length - tail), end = kana.slice(kana.length - tail), out = new Set();
  const add = s => { if (s && s !== stem) out.add(s + end); };
  [...stem].forEach((c, i) => {
    const a = stem.slice(0, i), b = stem.slice(i + 1), prev = stem[i - 1] || '', next = stem[i + 1] || '';
    if (voiced[c] && prev !== 'っ') add(a + voiced[c] + b);
    if (unvoiced[c]) add(a + unvoiced[c] + b);
    if (c === 'う' && /[おこそとのほもよろごぞどぼぽょゅくすつぬふむゆる]/.test(prev)) add(a + b);
    if (c === 'っ') add(a + 'つ' + b);
    if (c === 'ょ') add(a + 'ゅ' + b);
    if (c === 'ゅ') add(a + 'ょ' + b);
    if (/[こそとのほもよろごぞどぼょゅ]/.test(c) && next !== 'う' && next !== 'っ') add(a + c + 'う' + b);
    if (c === 'ん' && i < stem.length - 1) add(a + b);
    if (c === 'い' && /[えけせてねへめれげぜでべ]/.test(prev)) add(a + b);
  });
  return [...out].sort(() => rnd() - 0.5);
}
// "食[た]べる" with spaces between groups -> [[base, ruby|null], ...]
export function furigana(s) {
  const out = [];
  let i = 0;
  const re = / ?([^ \[\]]+)\[([^\]]*)\]/g;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push([s.slice(i, m.index).replace(/ /g, ''), null]);
    out.push([m[1], m[2]]);
    i = re.lastIndex;
  }
  if (i < s.length) out.push([s.slice(i).replace(/ /g, ''), null]);
  return out.filter(p => p[0]);
}
