"""Build data/reading.json (texts, dialogues, phrases) and audio/r*.mp3.
usage: build_reading.py <aozora txt dir> <yume repo> check|build [from] [to]"""
import sys,os,re,json,glob
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import pyopenjtalk, numpy as np, lameenc
from build_gaudio import prepare,parts
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../'; AZ,YU,MODE=sys.argv[1:4]
KAN='一-鿿々〆ヶヵ〇'; SEG=re.compile(rf'([{KAN}]+)\[([^\]]*)\]')
bare=lambda s:SEG.sub(r'\1',s); hira=lambda s:''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in s)
warn=[]
def align(surface,read):
    """split a token's reading over its kanji runs"""
    runs=re.findall(rf'[{KAN}]+|[^{KAN}]+',surface); pat=''.join('(.+?)' if re.match(f'[{KAN}]',r) else '('+re.escape(hira(r))+')' for r in runs)
    m=re.fullmatch(pat,hira(read).replace('ヲ','を'))
    return None if not m else ''.join(f'{r}[{m[i+1]}]' if re.match(f'[{KAN}]',r) else r for i,r in enumerate(runs))
def addruby(s):
    if not re.search(f'[{KAN}]',SEG.sub('',s)): return s # everything is annotated by hand
    t=bare(s); forced=[];pos=0;i=0
    for m in SEG.finditer(s):
        pos+=m.start()-i; forced.append((pos,pos+len(m[1]),m[0])); pos+=len(m[1]); i=m.end()
    n=pyopenjtalk.run_frontend(t)
    if ''.join(x['string'] for x in n)!=t:
        # the analyser rewrites half-width letters; only lengths matter
        if sum(len(x['string']) for x in n)!=len(t): warn.append('长度不符 '+t); return s
    out='';p=0
    for x in n:
        a,e=p,p+len(x['string']); p=e; tok=t[a:e]
        hit=[f for f in forced if f[0]<e and f[1]>a]
        if hit:
            if hit[0][0]<a: # continues a forced group already written
                rest=t[max(a,hit[-1][1]):e]
                if re.search(f'[{KAN}]',rest): warn.append(f'未注音 {rest} ← {t}')
                out+=rest; continue
            q=a
            for f in hit:
                gap=t[q:f[0]]
                if re.search(f'[{KAN}]',gap): warn.append(f'未注音 {gap} ← {t}')
                out+=gap+f[2]; q=f[1]
            if q<e:
                if re.search(f'[{KAN}]',t[q:e]): warn.append(f'未注音 {t[q:e]} ← {t}')
                out+=t[q:e]
        elif re.search(f'[{KAN}]',tok):
            r=align(tok,x['read'])
            if not r: warn.append(f'对不上 {tok} {x["read"]} ← {t}'); r=tok
            out+=r
        else: out+=tok
    if bare(out)!=t: warn.append('结果不一致 '+t+' / '+bare(out))
    return out
SRC={}
def src(n):
    if n not in SRC:
        t=open(f'{AZ}/{n}.txt').read(); SRC[n]=re.sub(r'\s|　|［＃[^］]*］|｜','',re.sub(r'《[^》]*》','',t)); SRC['r'+n]=t
    return SRC[n]
def texts():
    out=[];cur=None
    for l in open(H+'/reading/texts.txt'):
        l=l.rstrip('\n')
        if not l or l[0]=='#': continue
        if l[0]=='@':
            f=l[1:].split('|'); cur=dict(id=f[0],g=f[1],lv=f[2],t=f[3],tz=f[4],by=f[5],src=f[6],d=f[7],lines=[],quiz=[]); out.append(cur)
        elif l[0]=='?':
            f=l[1:].split('|'); assert len(f)==6 and len(set(map(bare,f[1:5])))==4,l; cur['quiz'].append([f[0],f[1:5],f[5]])
        else:
            f=l.split('|'); assert len(f) in(2,3),l
            if cur['src']!='-':
                b=re.sub(r'\s|　','',bare(f[0])); s=src(cur['src'])
                if b not in s and b not in s.replace('※','蔭').replace('朿','束'): warn.append(f'与原文不符 {cur["id"]}: {b}')
            cur['lines'].append(f+['']*(3-len(f)))
    return out
def phrases():
    out=[]
    for l in open(H+'/reading/phrases.txt'):
        l=l.rstrip('\n')
        if l.startswith('@'): out.append(dict(name=l[1:],items=[]))
        elif l and l[0]!='#': f=l.split('|'); assert len(f)==3,l; out[-1]['items'].append(f)
    return out
def dialogues():
    s=open(YU+'/content/easy.js').read(); return json.JSONDecoder().raw_decode(s[s.index('(')+1:])[0]
T=texts();P=phrases();E=dialogues()
def ruby_all():
    for t in T:
        for l in t['lines']:
            if not l[2] or t['g'] in('story','lit') : l[0]=addruby(l[0])
    for g in P:
        for f in g['items']: f[0]=addruby(f[0])
if __name__=='__main__' and MODE=='check':
    ruby_all(); print('\n'.join('!! '+w for w in warn)); print(len(T),'篇',sum(len(t['lines']) for t in T),'句',sum(len(t['quiz']) for t in T),'题；短语',sum(len(g['items']) for g in P))
    for t in T:
        free=[l[0] for l in t['lines'] if not l[2] or t['g']=='story']
        if free: print('\n#',t['id'],t['t']); print('\n'.join(free))
    for g in P: print('\n#',g['name']); print(' / '.join(f[0] for f in g['items']))
# ---------- recordings ----------
FIXSAY=json.load(open(H+'/test_readings.json'))
def synth(feats,tone=0,speed=1.0):
    x,_=pyopenjtalk.synthesize(pyopenjtalk.make_label(feats),speed=speed,half_tone=tone); x=np.asarray(x,dtype=np.float64)
    ix=np.flatnonzero(np.abs(x)>300)
    if not len(ix): return b''
    x=x[max(0,ix[0]-1500):ix[-1]+4000]; x=x[:len(x)//2*2].reshape(-1,2).mean(1); x*=.85*32767/np.abs(x).max()
    e=lameenc.Encoder(); e.set_bit_rate(24); e.set_in_sample_rate(24000); e.set_channels(1); e.set_quality(4); e.silence()
    return bytes(e.encode(x.astype(np.int16).tobytes())+e.flush())
missing=[]
def record(name,items):
    """items: [(ruby text, say or '', tone, speed)] -> byte lengths, 0 when the reading could not be confirmed"""
    b=b'';L=[]
    for ja,say,tone,speed in items:
        f=pyopenjtalk.run_frontend(say) if say else prepare(re.sub(r'……|――','、',ja).replace('Wi-Fi','ワイファイ'))
        m=synth(f,tone,speed) if f else b''
        if not m: missing.append(name+' '+bare(ja))
        L.append(len(m)); b+=m
    open(f'{D}audio/rd-{name}.mp3','wb').write(b); return L
VOICE={'K':(-6,1.0),'O':(-8,.92),'E':(-5,1.0)}
def jobs():
    J=[(t['id'],[(l[0],l[2],0,1.0) for l in t['lines']]) for t in T]
    J+=[(e['id'],[(l[1],'',*VOICE.get(l[0],(0,1.0))) for l in e['lines']]+[(e['key']['ja'],'',0,1.0)]) for e in E]
    J+=[(f'p{i}',[(f[0],'',0,1.0) for f in g['items']]) for i,g in enumerate(P)]
    return J
if __name__=='__main__' and MODE=='build':
    ruby_all(); assert not warn,warn
    J=jobs(); only=sys.argv[4].split(',') if ',' in sys.argv[4] else None; J=[j for j in J if j[0] in only] if only else J; a,z=(0,len(J)) if only else (int(sys.argv[4]),int(sys.argv[5])); os.makedirs(H+'/rlen',exist_ok=True)
    for n,it in J[a:z]: json.dump(record(n,it),open(f'{H}/rlen/{n}.json','w'))
    print(a,z,len(J),'缺录音',missing)
CAST={'L':['リン','林雨'],'K':['ケン','山田健'],'S':['佐藤先生','佐藤老师'],'O':['大家さん','房东'],'T':['店員','店员'],'E':['駅員など','其他人']}
if __name__=='__main__' and MODE=='json':
    ruby_all(); assert not warn,warn
    LEN=lambda n: json.load(open(f'{H}/rlen/{n}.json'))
    words={}
    for l in '54321':
        for r in json.load(open(f'{D}data/n{l}.json')): words.setdefault(r[1],[]).append((r[0],r[2],'N'+l,r[5],r[3]))
    for v in words.values(): v.sort(key=lambda w: w[4].startswith('……') or bool(re.match('接尾|接頭|造',w[3]))) # full words before affixes
    SKIP=set('する いる ある なる 言う これ それ あれ どれ この その あの ここ そこ どこ だれ 誰 わたし 私 ぼく 何 もう また いつも とても という よう こと もの ところ 時 日 人 中 上 下 前 方 家 事 一 二 三 四 五 六 七 八 九 十 年 とき くる 来る 行く 見る できる 出来る ない よい いい 今 目 手 の だけ まで'.split())
    def vocab(t):
        seen={}
        for l in t['lines']:
            for x in pyopenjtalk.run_frontend(bare(l[0]) if t['g'] in('story','lit') or not l[2] else ''):
                o=x['orig']
                if o in SKIP or o in seen or x['pos'] in('助詞','助動詞','記号','接頭詞') or not re.search(f'[{KAN}ァ-ヺ]',o): continue
                c=words.get(o)
                if not c: continue
                k=[w for w in c if hira(w[1])==hira(x['read']) or x['string']!=o]; w=(k or c)[0]; seen[o]=w
        lv='N5 N4 N3 N2 N1'.split(); want=lv.index(t['lv']); s=sorted((w for w in seen.values() if want-lv.index(w[2])<2),key=lambda w:(abs(lv.index(w[2])-want),w[0])); return [w[0] for w in s[:10]]
    out=[dict(id=t['id'],g=t['g'],lv=t['lv'],t=addruby(t['t']) if t['g'] not in('school2','lit','song') else t['t'],tz=t['tz'],by=t['by'],d=t['d'],src=t['src'] if t['src']!='-' else '',lines=[l[:2] for l in t['lines']],quiz=t['quiz'],words=vocab(t) if t['g'] in('story','lit') or t['src'] in('637','628','43754','46605','752','92','43016') else []) for t in T]
    dl=[]
    for e in E:
        w=[]
        for x in e['words']:
            a=x.split('|'); c=[q for q in words.get(a[0],[]) if q[1]==a[1]]; w.append([a[0],a[1],a[2],c[0][0] if c else -1])
        ro={k:[*CAST[k]] for k in {l[0] for l in e['lines']}}
        for k,v in e.get('roles',{}).items(): ro[k]=[v['name'],v['zh']]
        dl.append(dict(id=e['id'],no=e['no'],lv=e['lv'],t=e['t'],scene=e['scene'],roles=ro,lines=[l[:3] for l in e['lines']],key=e['key'],notes=[[n['p'],n['d']] for n in e['notes']],words=w,tip=e['tip'],quiz=[[q[0],q[1],q[3],q[2]] for q in e['quiz']]))
    ph=[dict(name=g['name'],items=g['items']) for g in P]
    gr=[r for l in '54321' for r in json.load(open(f'{D}data/g{l}.json'))]; so=[]
    for l in open(H+'/reading/songs.txt'):
        if l[0]=='#': continue
        f=l.rstrip('\n').split('|'); miss=[w for w in f[7].split(',') if w.split(':')[0] not in words]; assert not miss,(f[1],miss)
        g=[r[0] for r in gr if f[8] and bare(r[1]).startswith(f[8])]; assert g or not f[8],f[1]
        so.append(dict(d=f[0],t=f[1],k=f[2],by=f[3],y=int(f[4]),about=f[5],note=f[6],words=[next(c[0] for c in words[w.split(':')[0]] if ':' not in w or c[1]==w.split(':')[1]) for w in f[7].split(',')],g=g[0] if g else -1))
    for n,o in(('texts',out),('talks',dl),('phrases',ph),('songs',so)):
        open(f'{D}data/{n}.json','w').write('[\n'+',\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in o)+'\n]\n'); print(n,len(o),os.path.getsize(f'{D}data/{n}.json'))
    allw={w[0]:k for k,v in words.items() for w in v}
    for t in out: print(t['id'],[allw[i] for i in t['words']])
