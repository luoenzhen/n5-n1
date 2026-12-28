// Drives the page in Chromium against a fake page database. usage: node e2e.mjs <flow|sync|looks> <shot dir>
import {createRequire} from 'node:module';const {chromium}=createRequire('/')('playwright');import assert from 'node:assert';
const [,,which,dir]=process.argv, URL_='http://localhost:8123/index.html';
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[];
let last;process.on('uncaughtException',async e=>{console.log(String(e.stack).slice(0,900));await last?.screenshot({path:dir+'/fail.png'}).catch(()=>{});process.exit(1)});
const store={};// server side
async function page(opt={},init){const c=await b.newContext({locale:'zh-CN',viewport:{width:1100,height:820},...opt});const p=await c.newPage();p.setDefaultTimeout(6000);last=p;
  p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error'&&!/fonts|ERR_|Failed to load/.test(m.text()))errs.push(m.text())});
  p.on('response',r=>{if(r.status()>=400&&r.url().includes('8123')&&!r.url().includes('favicon'))errs.push(r.status()+r.url())});
  if(init)await init(p);return p}
const fakeDb=async p=>{
  await p.exposeFunction('_get',()=>store);
  await p.exposeFunction('_set',(id,d)=>{store[id]=d});
  await p.exposeFunction('_upd',(id,d)=>{if(!store[id])throw new Error('missing');Object.assign(store[id].c,d.c)});
  await p.addInitScript(()=>{const col={doc:id=>({set:d=>_set(id,d),update:d=>_upd(id,d)}),onSnapshot(n){const f=async()=>{const s=await _get();n({docs:Object.keys(s).map(id=>({id,data:()=>s[id]})),metadata:{fromCache:false}})};f();window._poll=f;return()=>{}}};
    window.claude={use:async n=>n==='db'?{collection:()=>col}:n==='user'?{id:async()=>'u1'}:null}})};
const seed=(cards,prefs={},t=Date.now())=>`(()=>{const docs={prefs:{}};for(const [id,c] of ${JSON.stringify(cards)}){const d=typeof id==='number'?'s'+Math.floor(id/100):'kana';(docs[d]||={})[id]=c}
  for(const [k,v] of Object.entries(${JSON.stringify(prefs)}))docs.prefs[k]=[v,1];if(!localStorage.getItem('jp-progress-1'))localStorage.setItem('jp-progress-1',JSON.stringify({docs,dirty:{}}))})()`;
const get=p=>p.evaluate(()=>{dispatchEvent(new Event('pagehide'));return JSON.parse(localStorage.getItem('jp-progress-1'))});
if(which==='flow'){
  const p=await page();await p.goto(URL_);await p.waitForSelector('text=从五十音开始');
  await p.click('text=学今天的假名');for(let i=0;i<5;i++){await p.waitForSelector('text=新假名');if(!i)await p.screenshot({path:dir+'/kana-intro.png'});await p.click('.act .main')}
  // kana check: answer from the table
  for(let i=0;i<5;i++){await p.waitForSelector('.opt');const k=(await p.textContent('.sign .word')).trim();const want=await p.evaluate(async k=>(await import('./js/kana.js')).romajiOf(k),k);
    const n=await p.$$eval('.opt',(o,w)=>o.findIndex(x=>x.textContent===w),want);assert(n>=0);await p.keyboard.press(String(n+1));await p.waitForSelector('.verdict.good');await p.keyboard.press('Enter')}
  await p.waitForSelector('text=新假名');let d=await get(p);assert.equal(Object.keys(d.docs.kana).length,5);assert(Object.values(d.docs.kana).every(c=>c[0]===0));
  await p.click('[data-act=undo]');await p.waitForSelector('.opt');d=await get(p);assert.equal(Object.values(d.docs.kana).filter(c=>c[0]===0).length,4);
  await p.keyboard.press('Escape');await p.waitForSelector('.hero');assert.match(await p.textContent('.counts'),/11.*新假名/s);
  await p.click('text=我已经会五十音了').catch(()=>{});
  // words with kana skipped
  const q=await page();await q.addInitScript(seed([],{kanaSkip:true,npd:5,gpd:0}));await q.goto(URL_);await q.click('text=开始学习');
  for(let i=0;i<5;i++){await q.waitForSelector('text=新单词');if(i===2)await q.screenshot({path:dir+'/word-intro.png'});await q.click('.act .main')}
  const ans=async(p,right=true)=>{await p.waitForSelector('.opt');return p.evaluate(async([right])=>{const w=document.querySelector('.sign .word')?.textContent,ask=document.querySelector('.sign .ask')?.textContent;const all=[];for(const l of['n5','n4'])all.push(...await(await fetch('data/'+l+'.json')).json());
     const o=[...document.querySelectorAll('.opt')];const ok=all.filter(r=>w?r[1]===w:ask?r[3]===ask:false).flatMap(r=>[r[2],r[3]]);const i=o.findIndex(x=>ok.includes(x.textContent)===right);o[i].click();return [w||ask,o.map(x=>x.textContent)]},[right])};
  let wrong=await ans(q,false);await q.waitForSelector('.verdict.bad');await q.click('.act .main');
  for(let i=0;i<5;i++){console.log(JSON.stringify(await ans(q)));await q.waitForSelector('.verdict.good');await q.click('.act .main')}
  await q.waitForSelector('text=歇一会儿');await q.screenshot({path:dir+'/wait.png'});let e=await get(q);assert.equal(Object.keys(e.docs.s0).length,5);
  await q.click('text=现在就复习');let n=0;while(await q.waitForSelector('.opt, .end',{timeout:5000}).then(h=>h.evaluate(x=>x.classList.contains('opt')))){await ans(q);await q.waitForSelector('.rates');if(!n++)await q.screenshot({path:dir+'/rated.png',fullPage:true});await q.keyboard.press(n===1?'3':'2')
    await q.waitForTimeout(80)}
  e=await get(q);console.log('after early review',Object.values(e.docs.s0).map(c=>c[0]).join());assert.equal(Object.values(e.docs.s0).filter(c=>c[0]===2).length,1);assert.equal(Object.values(e.docs.s0).filter(c=>c[0]===1).length,4);
  const log=Object.values(e.docs['log-'+new Date(Date.now()-144e5).getFullYear()])[0];assert.deepEqual(log.slice(0,4),[5,0,5,5]);
  await q.screenshot({path:dir+'/end.png'});await q.click('text=返回');await q.waitForSelector('text=今天的任务完成了');
  // audio really decodes and plays
  const played=await q.evaluate(async()=>{const o=AudioBufferSourceNode.prototype.start;let d=[];AudioBufferSourceNode.prototype.start=function(){d.push(this.buffer.duration);return o.call(this)};const A=await import('./js/audio.js');for(const i of[0,99,100,5555,10653])await A.sayWord(i,'x');await A.sayKana('a');await A.sayKana('zyu');return d});
  console.log('audio seconds',played.map(x=>x.toFixed(2)).join());assert(played.length===7&&played.every(x=>x>.15&&x<4));
}
if(which==='types'){
  const now=Math.floor(Date.now()/1000),cs=[];for(let i=0;i<9;i++)for(const w of[60+i*7,400+i*9])cs.push([w,[i,now-50-i,now-9e4,3,i%3,1]]);cs.push(['あ',[3,now-900,now-9e5,3,0,1]],['ぬ',[2,now-901,now-9e5,3,0,1]]);
  const p=await page();await p.addInitScript(seed(cs,{kanaSkip:true,npd:0}));await p.goto(URL_);await p.click('text=开始学习');const seen={};
  for(let i=0;i<20;i++){await p.waitForSelector('.opt,#answer');const hint=await p.textContent('.hint');seen[hint]=(seen[hint]||0)+1;if(seen[hint]===1)await p.screenshot({path:`${dir}/q${Object.keys(seen).length}.png`});
    if(await p.$('#answer')){const kana=await p.$('text=写出罗马音');if(kana){await p.fill('#answer',await p.evaluate(async k=>(await import('./js/kana.js')).romajiOf(k),(await p.textContent('.sign .word')).trim()));await p.keyboard.press('Enter');await p.waitForSelector('.verdict.good')}else{await p.fill('#answer','machigai');await p.keyboard.press('Enter');await p.waitForSelector('text=只是打错了');}}
    else{const o=await p.$$eval('.opt',x=>x.map(y=>y.textContent));assert.equal(o.length,4);assert.equal(new Set(o).size,4,o.join());await p.keyboard.press('1');}
    await p.waitForSelector('.act [data-act=rate]');await p.keyboard.press('Enter');await p.waitForTimeout(60)}
  console.log(seen);
}
if(which==='sync'){
  const now=Math.floor(Date.now()/1000);
  const a=await page({},fakeDb);await a.addInitScript(seed([[0,[2,now-9,now-9e4,2,0,5]],[1,[1,now-9,now-9e4,2,0,5]]],{kanaSkip:true,npd:0}));await a.goto(URL_);await a.waitForSelector('text=已同步');
  await a.click('text=开始学习');await a.waitForSelector('.opt');await a.keyboard.press('1');await a.waitForSelector('.act [data-act=rate]');await a.keyboard.press('Enter');await a.waitForTimeout(3200);assert(store.s0,'saved');console.log('device A saved',JSON.stringify(store.s0.c));
  const c=await page({},fakeDb);await c.goto(URL_);await c.waitForSelector('text=已同步');await c.waitForTimeout(200);let d=await get(c);assert.deepEqual(d.docs.s0,JSON.parse(JSON.stringify(store.s0.c)));
  // reset on B reaches A
  await c.goto(URL_+'#prefs');await c.click('text=清除学习记录');await c.click('[data-act=resetYes]');await c.waitForTimeout(3000);assert(store.prefs.c.resetAt);
  await a.evaluate(()=>_poll());await a.keyboard.press('Escape');await a.waitForTimeout(200);assert.match(await a.textContent('.stops'),/^(0[^0-9]*\d*[^0-9]*)/);const zero=await a.$$eval('.stops b',x=>x.every(b=>b.textContent==='0'));assert(zero,'reset propagated');
  // backup round trip
  const e=await page();await e.addInitScript(seed([[5,[4,now+9e5,now,4,1,Date.now()]]],{kanaSkip:true}));await e.goto(URL_+'#prefs');const txt=await e.evaluate(async()=>(await import('./js/store.js')).exportAll());
  const f=await page();await f.goto(URL_+'#prefs');await f.fill('#restore',txt);await f.click('[data-act=restore]');await f.waitForSelector('text=已恢复');assert.equal((await get(f)).docs.s0[5][0],4);await f.fill('#restore','{bad');await f.click('[data-act=restore]');await f.waitForSelector('text=不是有效');
}
if(which==='looks'){
  const now=Math.floor(Date.now()/1000),cs=[];let r=7;const rnd=()=>(r=r*16807%2147483647)/2147483647;const st=Math.floor(Date.now()/1000);
  for(let i=0;i<620;i++){const g=Math.min(9,Math.floor((1-i/620)*10*Math.pow(rnd(),.4)));const D=[0,1,2,4,7,15,30,60,120][g]||0;cs.push([i,[g,g===9?0:Math.floor(now-3e4+rnd()*D*86400),now-86400,g+1,Math.floor(rnd()*3.4),1]])}
  for(const [n,o] of Object.entries({desk:{},phone:{viewport:{width:375,height:760},isMobile:true,hasTouch:true},dark:{colorScheme:'dark',viewport:{width:720,height:820}}})){
    const p=await page(o);await p.addInitScript(seed(cs,{kanaSkip:true}));
    for(const v of['today','kana','words','progress','prefs']){await p.goto(URL_+'#'+v);await p.reload();await p.waitForTimeout(900);const w=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(w>0)errs.push(`${n} ${v} overflows ${w}`);await p.screenshot({path:`${dir}/${n}-${v}.png`,fullPage:v!=='words'&&n!=='x'})}
    await p.goto(URL_+'#words');await p.waitForSelector('.it');await p.fill('#search','tegami');await p.waitForTimeout(400);await p.click('.it');await p.waitForSelector('dialog[open]');await p.screenshot({path:`${dir}/${n}-dialog.png`});
  }
  const s=await page({viewport:{width:320,height:640}});for(const v of['today','kana','words','progress','prefs']){await s.goto(URL_+'#'+v);await s.waitForTimeout(400);const w=await s.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(w>0)errs.push(`320 ${v} overflows ${w}`)}
}
await b.close();console.log(which,errs.length?errs:'no errors');process.exit(errs.length?1:0);
