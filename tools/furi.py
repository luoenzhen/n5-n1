"""Furigana for sentences written for this project: the front end's reading, corrected by a table; what may need a look is logged."""
import re,json,collections,os,unicodedata
import pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../data/'; KJ='一-鿿々〆ヶヵ'
hira=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s); isj=lambda s:bool(re.search('[ぁ-ヺ]',s))
FIX={}; log=[]
W=[r for l in '543210' for r in json.load(open(f'{D}n{l}.json'))]; G={r[0]:r for l in '54321' for r in json.load(open(f'{D}g{l}.json'))}
known=collections.defaultdict(set)
for r in W:
    known[r[1]].add(hira(r[2]))
    for e in r[8]:
        for a,b in re.findall(rf'([{KJ}]+)\[([^\]]*)\]',e[1]): known[a].add(hira(b))
def align(w,k):
    P=re.findall(f'[{KJ}]+|[^{KJ}]+',w); m=re.fullmatch(''.join('(.+?)' if re.match(f'[{KJ}]',p) else '('+re.escape(hira(p))+')' for p in P),hira(k))
    return m and [(p,m[i+1] if re.match(f'[{KJ}]',p) else None) for i,p in enumerate(P)]
def segments(s,where=''):
    seg=[];at=0
    for x in pyopenjtalk.run_frontend(s):
        t=s[at:at+len(x['string'])]; at+=len(t)
        if unicodedata.normalize('NFKC',t)!=unicodedata.normalize('NFKC',x['string']): raise SystemExit('the analyser rewrote part of: '+s) # digits, for one: write them in kanji
        seg+=(align(t,x['read'].replace('’','')) if re.search(f'[{KJ}]',t) else [(t,None)]) or [(t,'?')]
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
    return seg
show=lambda seg:''.join(t+(f'[{r}]' if r else '') for t,r in seg)
def ruby(s,where=''): return show(segments(s,where)) if re.search(f'[{KJ}]',s) else s
