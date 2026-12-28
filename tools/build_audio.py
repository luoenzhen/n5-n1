"""Synthesise every word offline with Open JTalk, using the dataset's own reading and pitch accent.
Writes site/audio/w<N>.mp3 (100 words each, concatenated standalone mp3s) + data/audio.json (byte lengths).
usage: build_audio.py <pack-from> <pack-to>  (writes lengths to tools/len/<pack>.json)"""
import json,sys,os,re,glob
import numpy as np, lameenc, pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../'
rows={}
for f in glob.glob(D+'data/n?.json'):
    for r in json.load(open(f)): rows[r[0]]=r
kata=lambda s:''.join(chr(ord(c)+96) if 'ぁ'<=c<='ゖ' else c for c in s)
O='オコソトノホモヨロゴゾドボポョォ'; E_='エケセテネヘメレゲゼデベペェ'
SMALL='ャュョァィゥェォヮ'
def heur(k,verb):
    out=''
    for i,c in enumerate(k):
        p=k[i-1] if i else ''
        if c=='ウ' and p in O+'ウクスツヌフムユルグズブプュ' and p and not(verb and i==len(k)-1): out+='ー'
        elif c=='イ' and p and p in E_: out+='ー'
        else: out+=c
    return out.replace('ヲ','オ').replace('ヂ','ジ').replace('ヅ','ズ')
mora=lambda s:sum(c not in SMALL for c in s)
stat=dict(dict=0,heur=0,natural=0)
def synth(r):
    w=re.sub('〜','',r[1]); k=kata(re.sub('〜','',r[2])); acc=r[4]
    n=pyopenjtalk.run_frontend(w); read=''.join(x['read'] for x in n if x['pos']!='記号')
    ok=read.replace('ヲ','オ')==k.replace('ヲ','オ')
    m=re.match('[⓪①②③④⑤⑥⑦⑧⑨⑩]',acc); a='⓪①②③④⑤⑥⑦⑧⑨⑩'.index(m[0]) if m else None
    phrase='-' in acc or '－' in acc or 'ヲ' in k or mora(k)>9
    if ok and (a is None or phrase): stat['natural']+=1; feats=n
    else:
        if ok: pron=''.join(x['pron'] for x in n if x['pos']!='記号').replace('’',''); stat['dict']+=1
        else: pron=heur(k,'動1' in r[5]); stat['heur']+=1; print('H',r[0],r[1],k,pron,read)
        if not ok and a is None: a=0
        base=dict(pyopenjtalk.run_frontend('水')[0]); base.update(string=w or k,orig=w or k,read=k,pron=pron,mora_size=mora(pron),acc=min(a,mora(pron)),chain_flag=-1)
        feats=[base]
    x,sr=pyopenjtalk.synthesize(pyopenjtalk.make_label(feats))
    x=np.asarray(x,dtype=np.float64); lvl=np.abs(x)>350; ix=np.flatnonzero(lvl)
    if len(ix): x=x[max(0,ix[0]-1500):ix[-1]+3500]
    x=x[:len(x)//2*2].reshape(-1,2).mean(1); x*=0.85*32767/max(1,np.abs(x).max())
    e=lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(24000); e.set_channels(1); e.set_quality(4); e.silence()
    return bytes(e.encode(x.astype(np.int16).tobytes())+e.flush()), len(x)/24000
if __name__=='__main__':
    os.makedirs(H+'/len',exist_ok=True)
    for p in range(int(sys.argv[1]),int(sys.argv[2])):
        if os.path.exists(f'{H}/len/{p}.json'): continue
        L=[];b=b''
        for i in range(p*100,min(p*100+100,len(rows))):
            m,_=synth(rows[i]); L.append(len(m)); b+=m
        open(f'{D}audio/w{p}.mp3','wb').write(b); json.dump(L,open(f'{H}/len/{p}.json','w'))
    print(sys.argv[1:],stat)
