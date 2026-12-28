"""Build data/n0.json, the level above N1, from tools/advanced/*.txt (written for this project).
Furigana and pitch accent come from the text front end; readings of the headword are ours. Ids are frozen in advanced/ids.json.
usage: build_advanced.py <NihonList Resources dir> [review]"""
import sys,os,re,json,glob,collections
import pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../data/'; R=sys.argv[1]; FIRST=10654
KJ='一-鿿々〆ヶヵ'; hira=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s)
OLD=[r for l in '54321' for r in json.load(open(f'{D}n{l}.json'))]; have={(r[1],r[2]) for r in OLD}
FIX=json.load(open(H+'/advanced/fixes.json')) # {"furi":{text piece:reading}, "accent":{word:accent}}
def align(w,k):
    """split a word and its reading into (text, reading or None)"""
    P=re.findall(f'[{KJ}]+|[^{KJ}]+',w); rx=''.join('(.+?)' if re.match(f'[{KJ}]',p) else '('+re.escape(hira(p))+')' for p in P); m=re.fullmatch(rx,hira(k))
    if not m: return None
    return [(p,m[i+1] if re.match(f'[{KJ}]',p) else None) for i,p in enumerate(P)]
def furigana(s,w,k):
    f=pyopenjtalk.run_frontend(s); segs=[];at=0
    for x in f:
        t=s[at:at+len(x['string'])]; at+=len(t); a=align(t,x['read'].replace('’','')) if re.search(f'[{KJ}]',t) else [(t,None)]
        segs+=a or [(t,'??'+hira(x['read']))]
    assert ''.join(a for a,_ in segs)==s,(s,segs)
    force={}
    al=align(w,k); last=max((i for i,(a,b) in enumerate(al) if b),default=-1) if al else -1
    if last>=0: force[''.join(a for a,_ in al[:last+1])]=al[:last+1]
    for a,b in FIX['furi'].items():
        if a in s: force[a]=align(a,b) if align(a,b) else [(a,b)]
    for a,al in sorted(force.items(),key=lambda x:-len(x[0])):
        i=s.find(a)
        while i>=0: # replace whatever covers these characters
            j=i+len(a); out=[];q=0;done=False
            for t,r in segs:
                b,e=q,q+len(t); q=e
                if e<=i or b>=j: out.append((t,r)); continue
                if b<i: out.append((t[:i-b],r and '??'))
                if not done: out+=al; done=True
                if e>j: out.append((t[j-b:],r and '??' if re.search(f'[{KJ}]',t[j-b:]) else None))
            segs=out; i=s.find(a,j)
    out=''
    for t,r in segs: out+=(' ' if out and r else '')+t+(f'[{r}]' if r else '')
    return out,[(t,r) for t,r in segs if r],{a for a in force}
A='⓪①②③④⑤⑥⑦⑧⑨⑩'
def accent(w,k):
    if w in FIX['accent']: return FIX['accent'][w],True
    f=pyopenjtalk.run_frontend(w); ok=hira(''.join(x['read'] for x in f)).replace('を','お')==hira(k).replace('を','お')
    if not ok: f=pyopenjtalk.run_frontend(k); ok=False
    seen=[] # one accent for each phrase, held by its first word; labels cannot tell a flat word from one accented on its last sound
    for x in f:
        if x['chain_flag']!=1 or not seen: seen.append(x['acc'] if x['acc']<=10 else 0)
    return '+'.join(A[a] for a in seen),ok
src=open(H+'/build_data.py').read(); ns={'json':json,'re':re,'R':R} # the same comparison of Japanese and Chinese character forms
exec(src[src.index('shin=json'):src.index('\nLV=')],ns); exec(src[src.index('JP_ONLY='):src.index('files=collections')],ns)
idf=H+'/advanced/ids.json'; ids=json.load(open(idf)) if os.path.exists(idf) else {}
say={}
def halves(w,k):
    x=[y for y in (hira(''.join(t['read'] for t in pyopenjtalk.run_frontend(w[:2]))),) if k.startswith(y)]+[k[:n] for n in range(2,len(k)-1) if k[n:]==hira(''.join(t['read'] for t in pyopenjtalk.run_frontend(w[2:])))]
    if w in FIX.get('half',{}): x=[FIX['half'][w]]
    if not x: raise SystemExit('where does it divide? '+w+' '+k)
    long=lambda s:re.sub('([えけせてねへめれげぜでべぺ])い',r'\1ー',re.sub('([うくすつぬふむゆるぐずづぶぷゅ])う',r'\1ー',re.sub('([おこそとのほもよろごぞどぼぽょ])う',r'\1ー',s)))
    return [long(x[0]),long(k[len(x[0]):])]
rows=[];theme='';skip=[];odd=[];chk=collections.Counter()
known=collections.defaultdict(set)
for r in OLD:
    known[r[1]].add(hira(r[2]))
    for e in r[8]:
        for a,b in re.findall(rf'([{KJ}]+)\[([^\]]*)\]',e[1]): known[a].add(hira(b))
for p in sorted(glob.glob(H+'/advanced/words*.txt')):
    for l in open(p):
        l=l.rstrip('\n')
        if not l or l[0]=='#': continue
        if l[0]=='@': theme=l[1:]; continue
        w,k,pos,m,ex,zh,*tip=l.split('|')
        if (w,k) in have: skip.append(w); continue
        if (w,k) not in {(a[1],a[2]) for a in rows}: pass
        else: raise SystemExit('twice: '+w)
        key=w+'|'+k; ids.setdefault(key,FIRST+len(ids))
        fu,seg,forced=furigana(ex,w,k); a,ok=accent(w,k)
        if len(w)==4 and re.fullmatch(f'[{KJ}]{{4}}',w): # four-character words are said two and two; the dictionary gives one number for some of them
            if a=='①' and theme=='四字熟语': a='①+⓪'
            if '+' in a: say[ids[key]]=[[h,A.index(n)] for h,n in zip(halves(w,k),a.split('+'))]
        if w in FIX['say']: say[ids[key]]=FIX['say'][w]
        stem=re.sub(f'[^{KJ}]+$','',w) if re.search(f'[{KJ}]',w) else w.rstrip('いるうくすつむぶぐぬ')
        if stem not in ex: odd.append(('例句里没有这个词',w,ex))
        for t,r in seg:
            if '??' in r or (known[t]!={r} and not any(t in x for x in forced)): odd.append(('读音',w,t,r,sorted(known[t]),ex))
        if not ok: odd.append(('声调',w,k,a))
        rows.append([ids[key],w,k,m,a,pos,'',''.join(ns['glyph'](w)),[['',fu,zh]],theme,tip[0] if tip else ''])
rows.sort(key=lambda r:r[0]); assert [r[0] for r in rows]==list(range(FIRST,FIRST+len(rows))),'ids must stay consecutive'
if 'review' in sys.argv:
    print('已有，跳过',len(skip),' '.join(skip)); print(len(rows))
    for o in odd: print(*o,sep=' | ')
else:
    json.dump(ids,open(idf,'w'),ensure_ascii=False,indent=0); json.dump(say,open(H+'/advanced/say.json','w'),ensure_ascii=False,indent=0)
    open(D+'n0.json','w').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in rows)+'\n]\n'); print('n0',len(rows),rows[0][0],rows[-1][0],collections.Counter(r[9] for r in rows))
