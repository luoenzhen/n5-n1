"""Compare what the voice will really say with the furigana, for every sentence and word. Prints only what needs a look.
usage: check_readings.py   (needs pyopenjtalk; records nothing)"""
import sys,os,re,json
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); sys.argv=['x','none']
src=open(H+'/build_voice.py').read().split('from voicevox_core.blocking')[0]
N={'__file__':H+'/build_voice.py','__name__':'o'}; exec(src,N)
import pyopenjtalk; from build_gaudio import prepare
P=N['packs']()
import build_gaudio as G, build_audio as BA, collections
O=set('オコソトノホモヨロヲゴゾドボポョォ')
def flags(f,ruby): # ruby = set of character positions that come from furigana
    at=0; out=[]
    for x in f:
        s=x['string']; pr=x['pron'].replace('’',''); rd=x['read']; span=range(at,at+len(s)); inr=any(k in ruby for k in span)
        if inr and x['pos_group1'] in('係助詞','格助詞') and s in('は','へ'): out.append(('particle inside furigana',s))
        if inr and len(s)>1 and (rd.replace('ヲ','オ').count('ハ')!=pr.count('ハ') or rd.count('ヘ')!=pr.count('ヘ')): out.append(('h lost',s,pr))
        for m in re.finditer('(.)ウ',pr):
            if m[1] in O and not (x['pos']=='動詞' and m.end()==len(pr)) and s not in('山の上','ひょう','ちょう'): out.append(('ou',s,pr))
        at+=len(s)
    ps=[x['pron'].replace('’','') for x in f if x['pos']!='記号']
    for a,b in zip(ps,ps[1:]):
        if a.endswith('ジュー') and b[0] in 'パピプペポ' : out.append(('juu+',a,b))
    return out
tot=collections.Counter(); 
for n,items in P.items():
    for i,it in enumerate(items):
        if it[0] not in('sent','say'): continue
        t=it[1] if it[0]=='say' else re.sub(r'……|――','、',it[1]).replace('Wi-Fi','ワイファイ')
        if it[0]=='say': f=pyopenjtalk.run_frontend(t); ruby=set()
        else:
            f=prepare(t)
            if not f: continue
            # which characters of the analysed text come from furigana: hiragana where the original has kanji
            p=G.parts(G.speak_text(t)); full=''.join(x['string'] for x in f); pos=0; ruby=set()
            for a,b in p:
                if b:
                    k=full.find(b,pos); j=full.find(a,pos)
                    if k>=0 and (j<0 or k<j) and k-pos<2: ruby|=set(range(k,k+len(b))); pos=k+len(b)
                    elif j>=0: pos=j+len(a)
                else: pos+=len(a)
        for z in flags(f,ruby): tot[z[0]]+=1; print(n,i,z,'|',re.sub(r'\[[^\]]*\]','',t)[:44] if z[0]!='ou' else '')
print(tot)
RIGHT=set('こんにちは こんばんは こういう どういう では それでは じつは なかには または ようは ていいん ついては あるいは あっというま もしくは こううん けいい せいいっぱい ひいては ならでは せいいく しゅうちゅうごうう せいいん えいい こううんりゅうすい せいしんせいい なさけはひとのためならず'.split()) # は as a particle, or vowels that stay apart
print('== words')
kn=lambda s:s.replace('ヲ','オ').replace('ヅ','ズ').replace('ヂ','ジ')
for it in [x for n,v in P.items() if n[0]=='f' for x in v]:
    r=it[1]; k=BA.kata(re.sub('〜','',r[2])); s=N['word_kana'](r); got=re.sub("['/、？_]",'',s)
    # expected with long vowels written out
    ms=''.join(a for a,b in N['morae'](k)); a,b=kn(ms),kn(got)
    v={c:N['VO'].get(c,c) for c in set(a+b)}
    def fold(q): # おう->おお, えい->ええ
        q=re.sub('(.)ウ',lambda m:m[1]+('オ' if m[1] in O else 'ウ'),q); return re.sub('(.)イ',lambda m:m[1]+('エ' if N['VO'].get(m[1])=='エ' else 'イ'),q)
    if fold(a)!=fold(b) and r[2] not in RIGHT: print(r[0],r[1],r[2],s)
