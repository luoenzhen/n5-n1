"""Speak grammar example sentences. A sentence is kept only when the synthesiser reads it exactly as its furigana says.
usage: build_gaudio.py <from pack> <to pack>;  pack = 10 grammar points -> audio/s<N>.mp3, lengths in tools/slen/<N>.json"""
import sys,os,re,json,itertools
import numpy as np, lameenc, pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__));D=H+'/../'
R=[r for l in '54321' for r in json.load(open(f'{D}data/g{l}.json'))]
SEG=re.compile(r'([一-鿿々〆ヶヵ〇]+)\[([^\]]*)\]')
kata=lambda s:''.join(chr(ord(c)+96) if 'ぁ'<=c<='ゖ' else c for c in s)
def parts(s):
    out=[];i=0
    for m in SEG.finditer(s):
        if m.start()>i: out.append([s[i:m.start()],None])
        out.append([m[1],m[2]]); i=m.end()
    if i<len(s): out.append([s[i:],None])
    return out
norm=lambda s:kata(s).replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ')
PUN=r'[、。！？!?,.・「」『』〜～…―—\s：:“”"]'
def speak_text(s):
    s=re.sub(r'（[^）]*[一-鿿][^）]*）','',s) if '[' in s else s
    s=re.sub(r'(^|[。！？\s])[AB][：:]',r'\1',s)
    for n,k in {'4':'よじ','7':'しちじ','9':'くじ'}.items(): s=re.sub(rf'(?<![0-9]){n}時\[じ\]',k,s)
    s=re.sub(r'0分\[ぷん\]','0分',s) # the front end knows juppun
    s=s.replace('Thank you','サンキュー').replace('X','エックス')
    return s.replace('―','。').replace('……','。').replace('　','。')
def analyse(p):
    f=pyopenjtalk.run_frontend(''.join(a if not k else b for a,b,k in p)); return f,norm(''.join(x['read'] for x in f if x['pos']!='記号'))
def reading_ok(p,read):
    pat=''
    for a,b,_ in p:
        t=re.sub(PUN,'',norm(b or a))
        for c in t:
            if re.match('[0-9０-９A-Za-z一-鿿]',c): pat+='.{0,8}'
            else: pat+=re.escape(c)
    return re.fullmatch(pat,re.sub(PUN,'',read)) is not None
def prepare(s):
    if '→' in s or '×' in s or '／' in s: return None
    P=parts(speak_text(s)); rub=[i for i,(a,b) in enumerate(P) if b]
    tries=[()]+[(i,) for i in rub]+list(itertools.combinations(rub,2))[:60]+[tuple(rub)]
    for t in tries:
        p=[(a,b,i in t and b or None) for i,(a,b) in enumerate(P)]
        f,r=analyse([(a,b,b if i in t else None) for i,(a,b) in enumerate(P)])
        if reading_ok(p,r): return f
    return None
def mp3(f):
    x,sr=pyopenjtalk.synthesize(pyopenjtalk.make_label(f)); x=np.asarray(x,dtype=np.float64)
    ix=np.flatnonzero(np.abs(x)>350)
    if not len(ix): return b''
    x=x[max(0,ix[0]-1500):ix[-1]+4000]; x=x[:len(x)//2*2].reshape(-1,2).mean(1); x*=0.85*32767/np.abs(x).max()
    e=lameenc.Encoder(); e.set_bit_rate(24); e.set_in_sample_rate(24000); e.set_channels(1); e.set_quality(4); e.silence()
    return bytes(e.encode(x.astype(np.int16).tobytes())+e.flush())
if __name__=='__main__':
    os.makedirs(H+'/slen',exist_ok=True); skip=[]
    for n in range(int(sys.argv[1]),int(sys.argv[2])):
        b=b'';L=[]
        for r in R[n*10:n*10+10]:
            l=[]
            for e in r[5]:
                f=prepare(e[0]); m=mp3(f) if f else b''
                if not m: skip.append(e[0])
                l.append(len(m)); b+=m
            L.append(l)
        open(f'{D}audio/s{n}.mp3','wb').write(b); json.dump(L,open(f'{H}/slen/{n}.json','w'))
    print('skipped',len(skip)); print('\n'.join(skip))
