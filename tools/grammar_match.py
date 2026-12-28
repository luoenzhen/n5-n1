"""Load the course, order grammar by level, and match each written question to the grammar point it tests."""
import json,glob,re,sys,collections
LV=['N5','N4','N3','N2','N1']
def load(R):
    G=[];Q=[]
    for f in sorted(glob.glob(R+'/content/b[1-6].js')):
        s=open(f).read(); d=json.JSONDecoder().raw_decode(s[s.index('addBook(')+8:])[0]
        for l in d['lessons']:
            for g in l['grammar']: G.append(dict(g,lesson=l['id']))
            for q in l['quiz']: Q.append((l['id'],q))
    G.sort(key=lambda g:LV.index(g['lv']))   # stable: course order inside a level
    for i,g in enumerate(G): g['id']=i
    return G,Q
bare=lambda s:re.sub(r'\[[^\]]*\]','',s)
KA='ぁ-ゖァ-ヺー'
def pieces(g):
    """literal Japanese parts of a pattern name, longest first"""
    p=bare(g['p']); p=re.sub(r'（[^）]*）',lambda m:m[0] if re.fullmatch(rf'（[{KA}]+）',m[0]) else ' ',p)
    out=set()
    for x in re.split(r'[〜～／・＋+（）()、…\s：:→＝＆]+',p):
        x=re.sub(r'^.*?(动词|形容词|名词|疑问词|数字|场所|交通工具|工具|普通形|辞书形|可能形|ない形|使役形|被动形|命令形|意向形|接续词|口语|谦让语|数量词|量词)','',x)
        x=re.sub(r'^[形]','',x)
        if re.search(f'[{KA}]',x): out.add(x)
    return sorted(out,key=len,reverse=True)
def lcs(a,b):
    best=0
    for i in range(len(a)):
        while i+best<len(a) and a[i:i+best+1] in b: best+=1
    return best
TERMS=['被动','使役','可能形','意向形','禁止','命令','尊敬','谦让','传闻','样态','强调','间接疑问']
def score(g,q):
    """The blank must hold the pattern (or a good part of it); the explanation only adds to that."""
    ans,exp=bare(q[1][0]),bare(q[3]); before,_,after=bare(q[0]).partition('（　）'); full=before+ans+after
    lo,hi=len(before),len(before)+len(ans); best=0
    for x in pieces(g):
        stems=[x]+([x[:-1]] if len(x)>2 else [])+([x[:-2]] if len(x)>4 else [])
        for k,y in enumerate(stems):
            n=len(y); s=0; at=full.find(y)
            while at>=0:
                ov=min(hi,at+n)-max(lo,at)
                if ov>0: s=max(s, 12*ov/max(n,1)*min(1,ov/len(ans)+.35) + min(n,6)*1.2 - k*1.5)
                at=full.find(y,at+1)
            if s:
                m=re.search('「[〜～]?'+re.escape(y),exp)
                if m: s+=6 if m.start()<12 else 3
            if n==1 and y!=ans: s=0
            best=max(best,s)
    for t in TERMS:
        if t in g['p'] and t in exp: best+=5
    return best
def match(G,Q):
    by=collections.defaultdict(list)
    for g in G: by[g['lesson']].append(g)
    res=[]
    for l,q in Q:
        c=sorted(((score(g,q),g['id']) for g in by[l]),reverse=True)
        res.append((q,c,l))
    return res
def sure(c): return c[0][0]>=11 and (len(c)<2 or c[0][0]>c[1][0]+1)
if __name__=='__main__':
    G,Q=load(sys.argv[1]); M=match(G,Q)
    cov=collections.Counter()
    weak=0
    for q,c,l in M:
        if sure(c): cov[c[0][1]]+=1
        else: weak+=1
    print('confident',sum(cov.values()),'unclear',weak,'points covered',len(cov),'of',len(G))
    print(collections.Counter(G[i]['lv'] for i in range(755) if i not in cov))
