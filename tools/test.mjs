import assert from 'node:assert';import fs from 'node:fs';
import * as S from '../js/srs.js';import * as K from '../js/kana.js';import {FALSE_FRIENDS} from '../js/notes.js';
let t=new Date(2027,0,10,9,30).getTime(), c=S.learn(t); assert.equal(c[1],Math.floor(t/1000)+600);
const got=[];t=c[1]*1000;
for(let i=0;i<9;i++){assert(S.isDue(c,t));const d0=S.dayStart(t);c=S.rate(c,'ok',t);got.push(c[0]===9?'done':Math.round((c[1]-d0)/86400));if(c[1])t=c[1]*1000+5*3600e3}
assert.deepEqual(got,[1,2,4,7,15,30,60,120,'done']);assert(!S.isDue(c,t+1e12));
const m=[4,0,0,3,0,0];assert.equal(S.rate(m,'forget',t)[0],0);assert.equal(S.rate(m,'forget',t)[4],1);assert.equal(S.rate(m,'vague',t)[0],4);assert.equal(S.rate(m,'easy',t)[0],6);assert.equal(S.rate([8,0,0,0,0,0],'easy',t)[0],9);
// learned at 23:50 and at 02:00 -> next review is the next study day at 04:00
for(const [h,mi,dd] of [[23,50,11],[26,0,11],[4,1,11+0]]){const x=new Date(2027,0,10,h,mi).getTime();assert.equal(S.dueFor(1,x),new Date(2027,0,dd,4).getTime()/1000,h+':'+mi)}
assert.equal(S.dayKey(new Date(2027,0,1,3,59).getTime()),'2026-12-31');
const r=[2,0,1000,0,0,0];assert(Math.abs(S.recall(r,(1000+2*86400)*1000)-.9)<1e-9);assert(S.recall(r,1000*1000)===1);
assert.equal(S.newQuota(20,160),20);assert.equal(S.newQuota(20,210),10);assert.equal(S.newQuota(20,300),0);assert.equal(S.newQuota(0,0),0);
assert.equal(K.KANA_ORDER.length,208);assert.equal(new Set(K.KANA_ORDER).size,208);
const au=JSON.parse(fs.readFileSync(new URL('../data/voice.json',import.meta.url))),st=JSON.parse(fs.readFileSync(new URL('../data/strokes.json',import.meta.url)));
for(const k of K.KANA_ORDER){assert(au.kana[K.fileOf(k)],'no sound '+k);for(const x of k)assert(st[x],'no strokes '+x);assert(K.acceptsRomaji(k,K.romajiOf(k)));if(!'ぢヂづヅをヲ'.includes(k))assert.equal(K.romajiToKana(K.romajiOf(k)),K.toHira(k),k)}
for(const [a,b] of Object.entries({shigoto:'しごと',gakkou:'がっこう',konnichiha:'こんにちは',konna:'こんな',"shin'you":'しんよう',kinen:'きねん',hon:'ほん',honn:'ほん',matcha:'まっちゃ',zasshi:'ざっし','ko-hi-':'こーひー',tenki:'てんき',jisho:'じしょ',ryokou:'りょこう',onna:'おんな',"kin'en":'きんえん',fainaru:'ふぁいなる',sannin:'さんにん'}))assert.equal(K.romajiToKana(a),b,a);
assert.equal(K.normKana('コーヒー'),'こーひー');assert.equal(K.normKana('〜かい'),'かい');
assert.equal(K.pitch('しごと','⓪').map(x=>+x.high).join(''),'011');assert.equal(K.pitch('かたむく','③').map(x=>+x.high).join(''),'0110');assert.equal(K.pitch('いふく','①').map(x=>+x.high).join(''),'100');
assert.equal(K.pitch('〜かい','①').map(x=>x.t+(+x.high)).join(''),'か1い0');assert.equal(K.pitch('どういたしまして','①+④'),null);assert.equal(K.pitch('ことたりる','⓪④,②+⓪').length,5);for (const [k,v,ok] of [['きんようび','kinyoubi',1],['きんようび','kinnyoubi',1],['きんようび',"kin'youbi",1],['こんにちは','konnichiwa',1],['こんにちは','こんにちわ',0],['はは','hawa',0],['こんな','konna',1],['こんな','kona',0],['たんい','tanni',1],['たんい','tani',0],['ほんや','honya',1],['コーヒー','ko-hi-',1],['ざっし','zasshi',1],['つづく','tsuzuku',1],['つづく','tuduku',1],['つづく','つずく',0],['ちぢむ','chijimu',1],['いっぽんぢょうし','ippondyoushi',1],['いっぽんぢょうし','ipponjoushi',1]]) assert.equal(K.acceptsKana(k,v),!!ok,k+' '+v);assert.deepEqual(K.furigana('右[みぎ]に 傾[かたむ]く'),[['右','みぎ'],['に',null],['傾','かたむ'],['く',null]]);
const all=['n5','n4','n3','n2','n1','n0'].flatMap(l=>JSON.parse(fs.readFileSync(new URL(`../data/${l}.json`,import.meta.url))));
assert(all.every((r,i)=>r[0]===i));assert.equal(all.length,11061);
let few=0,nk=0,typed=0;for(const r of all){if(/[一-鿿々]/.test(r[1])){nk++;const w=K.wrongReadings(r[1],r[2]);assert(!w.includes(r[2]));if(w.length<3)few++}}
console.log('kanji words',nk,'with <3 generated distractors',few);
const wset=new Set(all.map(r=>r[1]));console.log('false friends missing',Object.keys(FALSE_FRIENDS).filter(w=>!wset.has(w)));
console.log(['仕事','手紙','学校','旅行','食べる'].map(w=>{const r=all.find(r=>r[1]===w);return w+':'+K.wrongReadings(w,r[2]).join(',')}).join(' | '));
(await import('node:child_process')).execFileSync('python3',[new URL('release.py',import.meta.url).pathname,'check'],{stdio:['ignore','ignore','inherit']});console.log('ALL OK');
