"""Record everything with VOICEVOX, using the reading and pitch accent already verified for each item.
usage: build_voice.py <dir with ort/ and *.vvm> <pack list file> <part> <parts>   -> audio/v/<name>.mp3 + tools/vlen/<name>.json
       build_voice.py index                                                        -> data/voice.json
Voices (credit required): VOICEVOX:九州そら, 玄野武宏, 四国めたん, 春日部つむぎ, 剣崎雌雄, 雀松朱司"""
import sys,os,re,json,glob,io,wave
H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../'; sys.path.insert(0,H)
F,M,F2,F3,M2,M3=16,11,2,8,21,52      # sora, takehiro, metan, tsumugi, mesuo, akashi
O=json.load
def rows(p): return [r for l in '543210' for r in O(open(f'{D}data/{p}{l}.json'))]
SPOKEN={ # lines the front end gets wrong however they are spelled: the exact sounds, by the start of the text
 '人はいさ':"ヒトワ'/イ'サ、ココロ'モ/シラ'ズ、フル'サトワ、ハナ'ゾ/ムカシノ'、カ'ニ/ニオイケ'ル",
 '烏の寝どころへ':"カ'ラスノ、ネドコロエ'/イ_クトテ'、ミツヨツ'、_フタツミツ'ナド、トビイソグ'サエ、ア'ワレナリ",
 'すみません。代わりに入れる人':"スミマセ'ン、カワリニ'/ハイレ'ル/ヒトガ'/イル'カ/ド'オカ、ホカノ'/_ヒトニ'/キイテ'/ミマ'_ス",
 'それから、次の週の日曜日は、一日入れます':"ソレカラ'、ツギ'ノ/シュ'ウノ/ニチヨ'オビワ、イチニチ'/ハイレマ'_ス"}
def spoken(text):
    t=re.sub(r'\[[^\]]*\]|　','',text); return next((v for k,v in SPOKEN.items() if t.startswith(k)),None)
def packs():
    """name -> [(kind, text, extra, voice)]"""
    W=rows('n'); G=rows('g'); out={}
    for v,sid in (('f',F),('m',M)):
        for p in range(0,len(W),100): out[f'{v}{p//100}']=[('word',r,None,sid) for r in W[p:p+100]]
    for p in range(0,len(G),10): out[f's{p//10}']=[('sent',e[0],None,(F,M)[(r[0]+i)%2]) for r in G[p:p+10] for i,e in enumerate(r[5])]
    say={}
    for l in open(H+'/reading/texts.txt'):
        f=l.rstrip('\n').split('|')
        if l[0]=='@': cur=f[0][1:]; say[cur]=[]
        elif l[0] not in '#?\n': say[cur].append(f[2] if len(f)>2 else '')
    for t in O(open(D+'data/texts.json')):
        v=M if t['g']=='lit' or t['id'] in('m3','m5','m7','m9','s9','r2') else F
        out['rd-'+t['id']]=[('kana',spoken(l[0]),None,v) if spoken(l[0]) else ('say' if s else 'sent',s or l[0],None,v) for l,s in zip(t['lines'],say[t['id']])]
    cast={'L':F2,'K':M,'S':F,'O':M2,'T':F3,'E':M3}
    for e in O(open(D+'data/talks.json')): out['rd-'+e['id']]=[('kana',spoken(l[1]),None,cast[l[0]]) if spoken(l[1]) else ('sent',l[1],None,cast[l[0]]) for l in e['lines']]+[('sent',e['key']['ja'],None,F2)]
    for i,g in enumerate(O(open(D+'data/phrases.json'))): out[f'rd-p{i}']=[('sent',f[0],None,(F,M)[k%2]) for k,f in enumerate(g['items'])]
    for i,x in enumerate(O(open(D+'data/hard.json'))): out['rd-'+x['id']]=[('sent',e[0],None,(F,M)[k%2]) for k,e in enumerate(x['ex'])]
    pro=O(open(D+'data/pro.json'))
    for e in pro['talks']: out['rd-'+e['id']]=[('sent',l[1],None,cast[l[0]]) for l in e['lines']]+[('sent',e['key']['ja'],None,F2)]
    for i,x in enumerate(pro['texts']+pro['write']): out['rd-'+x['id']]=[('sent',l[0],None,(M,F)[i%2]) for l in x['lines']]
    for l in '54321': out['t'+l]=[('script',q[3],None,None) for q in O(open(f'{D}data/t{l}.json'))['fixed']['listening']]
    return out
if sys.argv[1]=='index':
    L=lambda n:O(open(f'{H}/vlen/{n}.json')); P=packs(); miss=[n for n in P if not os.path.exists(f'{H}/vlen/{n}.json')]
    if 'draft' in sys.argv: real=L; L=lambda n: real(n) if n not in miss else [0]*len(P[n])   # for testing while recording is under way
    else: assert not miss,(len(miss),miss[:5])
    zero=[(n,i) for n in P for i,v in enumerate(L(n)) if not v]; print('without a recording:',len(zero),zero[:20])
    for n in P:
        if n not in miss: assert os.path.getsize(f'{D}audio/v/{n}.mp3')==sum(L(n)),n
    G=rows('g'); s=[]
    for p in range(0,len(G),10):
        a=L(f's{p//10}');k=0;q=[]
        for r in G[p:p+10]: q.append(a[k:k+len(r[5])]); k+=len(r[5])
        s.append(q)
    json.dump({'kana':O(open(H+'/kana_lengths.json')),'f':[L(n) for n in P if re.fullmatch(r'f\d+',n)],'m':[L(n) for n in P if re.fullmatch(r'm\d+',n)],'s':s,'rd':{n[3:]:L(n) for n in P if n[:3]=='rd-'},'t':{n[1]:L(n) for n in P if re.fullmatch('t[1-5]',n)}},open(D+'data/voice.json','w'),separators=(',',':'))
    print('ok',len(P),'packs',os.path.getsize(D+'data/voice.json')); sys.exit()
import numpy as np, lameenc, pyopenjtalk
from build_gaudio import prepare
VO={'ア':'ア','イ':'イ','ウ':'ウ','エ':'エ','オ':'オ'}
for v,cs in {'ア':'カサタナハマヤラワガザダバパァャヮ','イ':'キシチニヒミリギジヂビピィ','ウ':'クスツヌフムユルグズヅブプゥュヴ','エ':'ケセテネヘメレゲゼデベペェ','オ':'コソトノホモヨロヲゴゾドボポォョ'}.items():
    for c in cs: VO[c]=v
def morae(pron):
    out=[]
    for c in pron:
        if c in 'ャュョァィゥェォヮ' and out and out[-1][0] not in('ッ','ン'): out[-1][0]+=c
        elif c=='’': out[-1][1]=True
        elif c=='ー':
            if out: out.append([VO.get(out[-1][0][-1],'ア') if out[-1][0] not in('ン','ッ') else out[-1][0],False])
        elif 'ァ'<=c<='ヴ': out.append([{'ヲ':'オ','ヂ':'ジ','ヅ':'ズ'}.get(c,c),False])
    return out
def kana_of(ms,acc): # AquesTalk-style notation: ' after the accented mora, _ before a devoiced one
    s=''.join(('_' if d and k[-1:] not in 'ッンアイウエオ' else '')+k+("'" if i==acc-1 else '') for i,(k,d) in enumerate(ms)); return s if acc else s+"'"
def from_features(f):
    """accent phrases as decided by the text front end"""
    for a,b in zip(f,f[1:]):
        if a['pron']=='ジュー' and b['pron']=='プン': a['pron']='ジュッ' # 10 minutes
    for x in f:
        if x['pos']!='動詞' and re.fullmatch('[ぁ-ゖ]+',x['string']) and re.search('[オコソトノホモヨロゴゾドボポョ]ウ$',x['pron']): x['pron']=x['pron'][:-1]+'ー'
    ms=morae(''.join(x['pron'] for x in f)); lab=pyopenjtalk.make_label(f); out='';k=0;i=0;pause=False
    while i<len(lab):
        ph=re.search(r'-(.+?)\+',lab[i])[1]
        if ph in('sil','pau'):
            if ph=='pau' and out: pause=True
            i+=1; continue
        m=re.search(r'/F:(\d+)_(\d+)#(\w+)',lab[i]); n,a,q=int(m[1]),int(m[2]),m[3]=='1'; got=0
        while got<n: 
            if re.search(r'-(.+?)\+',lab[i])[1] in('a','i','u','e','o','A','I','U','E','O','N','cl'): got+=1
            i+=1
        part=ms[k:k+n]; k+=n
        if out: out+='、' if pause else '/'
        pause=False; out+=kana_of(part,a)+('？' if q else '')
    assert k==len(ms),(k,len(ms)); return out
import build_audio as BA
SAY={int(k):v['say'] for k,v in O(open(H+'/word_fixes.json')).items() if 'say' in v} # words said as two groups
TWO={int(k):v for k,v in O(open(H+'/advanced/say.json')).items()} # four-character words
OTHER={int(k):v['voice'] for k,v in O(open(H+'/word_fixes.json')).items() if 'voice' in v}
def word_kana(r):
    if r[0] in SAY: return SAY[r[0]]
    if r[0] in TWO: return '/'.join(kana_of(morae(BA.kata(h)),n) for h,n in TWO[r[0]])
    w=re.sub('〜','',r[1]); k=BA.kata(re.sub('〜','',r[2])); acc=r[4]; n=pyopenjtalk.run_frontend(w); read=''.join(x['read'] for x in n if x['pos']!='記号')
    ok=read.replace('ヲ','オ')==k.replace('ヲ','オ') and not (n[0]['pos']=='助詞' and n[0]['string'] in('は','へ') and len(n)>1); m=re.match('[⓪①②③④⑤⑥⑦⑧⑨⑩]',acc); a='⓪①②③④⑤⑥⑦⑧⑨⑩'.index(m[0]) if m else None
    if ok and (a is None or re.search('[-+]',acc.split(',')[0]) or 'ヲ' in k or BA.mora(k)>9): return from_features(n)
    if not ok and '+' in acc: return from_features(pyopenjtalk.run_frontend(r[2]))
    ms=morae(''.join(x['pron'] for x in n if x['pos']!='記号') if ok else BA.heur(k,'動1' in r[5])); return kana_of(ms,min(a or 0,len(ms)))
READ=O(open(H+'/test_readings.json'))
from voicevox_core.blocking import Onnxruntime,OpenJtalk,Synthesizer,VoiceModelFile
VV=sys.argv[1]; dic=os.path.dirname(pyopenjtalk.__file__)+'/open_jtalk_dic_utf_8-1.11'
S=Synthesizer(Onnxruntime.load_once(filename=glob.glob(VV+'/ort/lib/libvoicevox_onnxruntime.so.1.*')[0]),OpenJtalk(dic),acceleration_mode='CPU',cpu_num_threads=1)
for n in (0,2,4,12):
    with VoiceModelFile.open(f'{VV}/{n}-0.18.0.vvm') as m: S.load_voice_model(m)
def speak(kana,sid,speed,tone=1.0,pre=.04,post=.1):
    q=S.create_audio_query_from_kana(kana,sid); q.speed_scale=speed; q.intonation_scale=tone; q.pre_phoneme_length=pre; q.post_phoneme_length=post
    r=wave.open(io.BytesIO(S.synthesis(q,sid))); return np.frombuffer(r.readframes(r.getnframes()),dtype=np.int16).astype(np.float64)
def level(x): # same loudness for every clip, without clipping
    b=x[np.abs(x)>300]; rms=np.sqrt((b**2).mean()) if len(b) else 1; return x*min(4600/rms,30500/max(1,np.abs(x).max()))
def mp3(x):
    e=lameenc.Encoder(); e.set_bit_rate(48); e.set_in_sample_rate(24000); e.set_channels(1); e.set_quality(2); e.silence(); return bytes(e.encode(x.astype(np.int16).tobytes())+e.flush())
def clip(it):
    kind,t,_,v=it
    if kind=='word' and ('f' if v==F else 'm') in OTHER.get(t[0],{}): # the usual voices hardly voice a j at the start: ten sounds like nine
        sid,speed=OTHER[t[0]]['f' if v==F else 'm']; return mp3(level(speak(word_kana(t),sid,speed,1.12,pre=.1)))
    if kind=='word': return mp3(level(speak(word_kana(t),v,.8,1.12)))
    if kind=='kana': return mp3(level(speak(t,v,.86)))
    if kind=='say': return mp3(level(speak(from_features(pyopenjtalk.run_frontend(t)),v,.85)))
    if kind=='sent':
        f=prepare(re.sub(r'……|――','、',t).replace('Wi-Fi','ワイファイ')); return mp3(level(speak(from_features(f),v,.87))) if f else b''
    parts=[]
    from_lines=[(m[1] if (m:=re.match(r'(男|女)[^：]{0,6}：(.*)',l.strip())) else '', m[2] if m else l.strip()) for l in t.split('\n') if l.strip()]
    for who,u in from_lines:
        for a,b in READ.items(): u=u.replace(a,b)
        x=level(speak(from_features(pyopenjtalk.run_frontend(u)),{'男':M,'女':F2,'':F}[who],.92)); parts+=[x,np.zeros(24000*45//100)]
    return mp3(np.concatenate(parts[:-1]))
def patch(pairs): # replace single clips inside finished packs: [(pack, index)]
    P=packs(); todo={}
    for n,i in pairs: todo.setdefault(n,[]).append(i)
    for n,ix in todo.items():
        L=O(open(f'{H}/vlen/{n}.json')); b=open(f'{D}audio/v/{n}.mp3','rb').read(); c=[];at=0
        for v in L: c.append(b[at:at+v]); at+=v
        for i in ix: c[i]=clip(P[n][i])
        open(f'{D}audio/v/{n}.mp3','wb').write(b''.join(c)); json.dump([len(x) for x in c],open(f'{H}/vlen/{n}.json','w')); print(n,ix,flush=True)
if __name__=='__main__' and sys.argv[2]=='patch':
    patch([(a.split(':')[0],int(a.split(':')[1])) for a in sys.argv[3:]])
elif __name__=='__main__':
    P=packs(); names=[l.strip() for l in open(sys.argv[2]) if l.strip()]; part,parts=int(sys.argv[3]),int(sys.argv[4]); os.makedirs(H+'/vlen',exist_ok=True); os.makedirs(D+'audio/v',exist_ok=True)
    for n in names[part::parts]:
        if os.path.exists(f'{H}/vlen/{n}.json'): continue
        L=[];b=b''
        for it in P[n]:
            try: m=clip(it)
            except Exception as e: print('FAIL',n,it[0],(it[1][1:3] if it[0]=='word' else it[1][:60]),repr(e)[:160],flush=True); m=b''
            L.append(len(m)); b+=m
        open(f'{D}audio/v/{n}.mp3','wb').write(b); json.dump(L,open(f'{H}/vlen/{n}.json','w')); print(n,len(b),flush=True)
