"""Build data/hard.json (points that Chinese learners mix up) from tools/difficult/*.txt, written for this project.
Furigana comes from the text front end, corrected by difficult/furigana.json. usage: build_difficult.py [review]"""
import sys,os,re,json,glob,collections
import pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../data/'; KJ='一-鿿々〆ヶヵ'
hira=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s); isj=lambda s:bool(re.search('[ぁ-ヺ]',s))
FIX=json.load(open(H+'/difficult/furigana.json')); log=[]
W=[r for l in '543210' for r in json.load(open(f'{D}n{l}.json'))]; G={r[0]:r for l in '54321' for r in json.load(open(f'{D}g{l}.json'))}
known=collections.defaultdict(set)
for r in W:
    known[r[1]].add(hira(r[2]))
    for e in r[8]:
        for a,b in re.findall(rf'([{KJ}]+)\[([^\]]*)\]',e[1]): known[a].add(hira(b))
def align(w,k):
    P=re.findall(f'[{KJ}]+|[^{KJ}]+',w); m=re.fullmatch(''.join('(.+?)' if re.match(f'[{KJ}]',p) else '('+re.escape(hira(p))+')' for p in P),hira(k))
    return m and [(p,m[i+1] if re.match(f'[{KJ}]',p) else None) for i,p in enumerate(P)]
def ruby(s,where=''):
    if not re.search(f'[{KJ}]',s): return s
    seg=[];at=0
    for x in pyopenjtalk.run_frontend(s):
        t=s[at:at+len(x['string'])]; at+=len(t); seg+=(align(t,x['read'].replace('’','')) if re.search(f'[{KJ}]',t) else [(t,None)]) or [(t,'?')]
    if ''.join(a for a,_ in seg)!=s: raise SystemExit('cannot follow '+s)
    for a,b in sorted(FIX.items(),key=lambda x:len(x[0])):
        i=s.find(a)
        while i>=0:
            j=i+len(a);out=[];q=0;done=False
            for t,r in seg:
                b0,e0=q,q+len(t); q=e0
                if e0<=i or b0>=j: out.append((t,r)); continue
                if b0<i: out.append((t[:i-b0],r and '?'))
                if not done: out+=align(a,b) or [(a,b)]; done=True
                if e0>j: out.append((t[j-b0:],'?' if r and re.search(f'[{KJ}]',t[j-b0:]) else None))
            seg=out; i=s.find(a,j)
    for t,r in seg:
        if r and (r=='?' or known[t]!={r}): log.append((where,t,r,s))
    return ''.join(t+(f'[{r}]' if r else '') for t,r in seg)
def cell(s,where): # Japanese in a table cell; leaves the Chinese gloss in brackets, or before a colon, alone
    a,c,b=s.rpartition('：'); out=''
    for p in re.split('(（[^）]*）)',b): out+=p if p[:1]=='（' or not isj(p) else '、'.join(ruby(x,where) if isj(x) else x for x in p.split('、'))
    return a+c+out
def aside(s): # a remark in Chinese at the end of a Japanese sentence
    m=re.fullmatch(r'(.*?)（([^（）　]+)）',s); return (m[1],m[2]) if m and isj(m[1]) else (s,'')
out=[]
for f in sorted(glob.glob(H+'/difficult/*.txt')):
    for l in open(f):
        l=l.rstrip('\n')
        if not l or l[0]=='#': continue
        k,b=l[0],l[1:].lstrip(' '); p=b.split('|')
        if k=='@':
            lv,cat,t,why,g,w=p; x=dict(id=f'd{len(out)}',lv=lv,c=cat,t=t,why=why,g=[int(i) for i in g.split(',') if i],w=[],body=[],table=[],ex=[],err=[],quiz=[],key=''); out.append(x); T=t
            for i in x['g']: assert i in G,i
            for y in filter(None,w.split(',')):
                hit=[r[0] for r in W if r[1]==y]
                if hit: x['w'].append(hit[0])
                else: log.append((t,'词库里没有',y,''))
        elif k=='>': x['body'].append(b)
        elif k=='T': x['table'].append(p if not x['table'] else [cell(c,T) for c in p])
        elif k=='+': assert len(p)==2,l; x['ex'].append([ruby(p[0],T),p[1]])
        elif k=='-':
            assert len(p)==3,l; lead=''; a=p[0]; m=re.match('（([^）]*)）',a)
            if m: lead,a=m[1],a[m.end():]
            a,n=aside(a); x['err'].append([ruby(a,T),ruby(p[1],T),p[2],lead or n])
        elif k=='?':
            assert len(p)==7,(len(p),l); q,zh,*o,why=p; ja='（　）' in q
            if ja:
                m=re.search('（([^（）　]+)）$',q)
                if m: q,zh=q[:m.start()],zh+'（'+m[1]+'）'
                if re.fullmatch('「[^「」]*」',q): q=q[1:-1]
                a,b2=q.split('（　）'); 
                q=ruby(a+'〇'+b2,T).replace('〇','（　）')
            assert len(set(o))==4,l; x['quiz'].append([q,[ruby(y,T) if ja or isj(y) else y for y in o],why,zh])
        elif k=='=': x['key']=b
        else: raise SystemExit(l)
for x in out:
    n=max(map(len,x['table'])); assert x['body'] and x['ex'] and x['key'] and len(x['quiz'])==3,x['t']
    for r in x['table']: assert len(r)<=n; r+=['']*(n-len(r))
if 'all' in sys.argv:
    A=re.compile('(開|入|着|来|話|出|行|教|上|下|方|分|人|間|物|何|日|後|月|本|一|十|家|空|中|外|見|生|降|通|止|怒|今日|明日|昨日|怖|汚|抱|角|所|間|市場|人気|大人|上手)\\[')
    for x in out:
        for s in [e[0] for e in x['ex']]+[y for e in x['err'] for y in e[:2]]+[q[0] for q in x['quiz']]+[o for q in x['quiz'] for o in q[1]]+[c for r in x['table'][1:] for c in r]:
            if A.search(s): print(s)
elif 'review' in sys.argv:
    seen=set()
    for w,t,r,s in log:
        if (t,r) in seen and r!='?': continue
        seen.add((t,r)); print(f'{t}={r} ▸ {s[:46]}')
else:
    json.dump(out,open(D+'hard.json','w'),ensure_ascii=False,separators=(',',':')); print(len(out),'points',sum(len(x['ex']) for x in out),'examples',sum(len(x['err']) for x in out),'mistakes',sum(len(x['quiz']) for x in out),'questions',os.path.getsize(D+'hard.json'))
