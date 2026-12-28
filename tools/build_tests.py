"""Build site/data/t5..t1.json and site/audio/t5..t1.mp3. usage: build_tests.py <yume repo> [say|build]
t file = {"fixed": {vocab,grammar,reading,listening: [[question, [right, wrong...], why, passage or script, [from,len]?]]}, "pool": {vocab, grammar: [[q, opts, why, zh]]}}"""
import sys,json,re,collections,os
import numpy as np, lameenc, pyopenjtalk
from grammar_match import load,match,sure,bare,LV
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../'
Y=sys.argv[1]; mode=sys.argv[2]
s=open(Y+'/content/tests.js').read(); T=json.JSONDecoder().raw_decode(s[s.index('addTests(')+9:])[0]
FIX=json.load(open(H+'/test_readings.json')) if os.path.exists(H+'/test_readings.json') else {}
def spoken(t):
    for a,b in FIX.items(): t=t.replace(a,b)
    return t
def lines(script):
    """[(voice, text)]: 女 = natural pitch, 男 = lowered, narrator = natural and a little slower"""
    out=[]
    for l in script.split('\n'):
        m=re.match(r'(男の子|女の子|男|女|店員|先生|学生|アナウンス|司会|[AB])[^：]{0,6}：(.*)',l.strip())
        if m: out.append(('m' if m[1] in('男','男の子','A') else 'f',m[2]))
        elif l.strip(): out.append(('n',l.strip()))
    return out
def sentences(t): return [x for x in re.findall(r'[^。？！]+[。？！]*」?',t) if x.strip()]
def read(t): return ''.join(x['read'] if x['pos']!='記号' else ('、' if x['string'] in '、' else '。') for x in pyopenjtalk.run_frontend(spoken(t)))
if mode=='say':
    for l in LV:
        for n,i in enumerate(x for x in T[l]['items'] if x['sec']=='listening'):
            for v,t in lines(i['audio']): print(l,n,v,t,'\n        ',read(t))
    sys.exit()
def voice(script):
    parts=[]
    for v,t in lines(script):
        for u in sentences(t):
            f=pyopenjtalk.run_frontend(spoken(u))
            x,_=pyopenjtalk.synthesize(pyopenjtalk.make_label(f),speed=1.0 if v!='n' else .95,half_tone=-6.5 if v=='m' else 0)
            x=np.asarray(x,dtype=np.float64); ix=np.flatnonzero(np.abs(x)>300)
            if len(ix): x=x[max(0,ix[0]-1500):ix[-1]+3000]
            parts+= [x,np.zeros(48000*28//100)]
        parts.append(np.zeros(48000*35//100))
    x=np.concatenate(parts[:-1]); x=x[:len(x)//2*2].reshape(-1,2).mean(1); x*=.85*32767/np.abs(x).max()
    e=lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(24000); e.set_channels(1); e.set_quality(4); e.silence()
    return bytes(e.encode(x.astype(np.int16).tobytes())+e.flush())
G,Q=load(Y); lev={}
for g in G: lev.setdefault(g['lesson'],collections.Counter())[g['lv']]+=1
pool={l:{'vocab':[],'grammar':[]} for l in LV}
def is_vocab(o):
    b=[bare(x) for x in o]
    return all(re.search('[一-鿿ァ-ヺ]',x) for x in b) and len({x[0] for x in b})==4
for q,c,l in match(G,Q):
    if sure(c) and len(q[1])==4 and len(set(q[1]))==4: continue
    pool[lev[l].most_common(1)[0][0]]['vocab' if is_vocab(q[1]) else 'grammar'].append([q[0],q[1],q[3],q[2]])
for l in LV:
    fx=collections.defaultdict(list); b=b''
    for i in T[l]['items']:
        assert len(i['opts'])==4 and len(set(i['opts']))==4,i['q']
        r=[i['q'],i['opts'],i['zh'],i.get('passage') or i.get('audio') or '']
        if i['sec']=='listening': m=voice(i['audio']); r.append([len(b),len(m)]); b+=m
        fx[i['sec']].append(r)
    open(f'{D}audio/t{l[1]}.mp3','wb').write(b)
    json.dump({'fixed':fx,'pool':pool[l]},open(f'{D}data/t{l[1]}.json','w'),ensure_ascii=False,indent=0)
    print(l,{k:len(v) for k,v in fx.items()},{k:len(v) for k,v in pool[l].items()},len(b),os.path.getsize(f'{D}data/t{l[1]}.json'))
