"""Build data/g0.json, grammar above N1, from tools/advanced/grammar.txt (written for this project). Point numbers follow the file:
only add at the end, saved progress refers to them. usage: build_advgram.py [review]"""
import sys,os,re,json
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); import furi
from furi import segments,show,ruby,log
furi.FIX.update(json.load(open(H+'/advanced/grammar_furigana.json'))); FIRST=755; rows=[];theme=''
for l in open(H+'/advanced/grammar.txt'):
    l=l.rstrip('\n')
    if not l or l[0]=='#': continue
    k,b=l[0],l[1:].strip()
    if k=='%': theme=b; continue
    if k=='@': p,c,m=b.split('|'); r=[FIRST+len(rows),p,c,m,'',[],'','',[],theme]; rows.append(r)
    elif k=='>': r[4]=b
    elif k=='n': r[6]=b
    elif k=='c': r[7]=b
    elif k=='+':
        raw,zh=b.split('|'); mark=[];cut=[];s=''
        for ch in raw:
            if ch=='/': cut.append(len(s))
            elif ch in '{}': mark.append(len(s))
            else: s+=ch
        seg=segments(s,p); at=0;edge={0}
        for t,y in seg: at+=len(t); edge.add(at)
        fine=[]                                  # kana may be cut anywhere, a word with furigana may not
        for t,y in seg: fine+=[(t,y)] if y else [(ch,None) for ch in t]
        def piece(a,z):
            at=0;o=[]
            for t,y in fine:
                if at>=a and at+len(t)<=z: o.append((t,y))
                elif at<z and at+len(t)>a: raise SystemExit(f'cut inside a word: {s} {t}')
                at+=len(t)
            return show(o)
        cut=[0]+cut+[len(s)]; tiles=[piece(a,z) for a,z in zip(cut,cut[1:])]; whole=piece(0,len(s)); assert ''.join(tiles)==whole; assert len(tiles)<=9,s
        r[5].append([whole,zh,tiles if len(set(tiles))==len(tiles)>2 else 0])
        if mark: gap=(piece(0,mark[0])+'（　）'+piece(mark[1],len(s)),piece(*mark),zh)
    elif k=='?':
        *o,why=b.split('|'); assert len(o)==3; r[8]=[[gap[0],[gap[1]]+[ruby(y,p) for y in o],gap[2],why]]; assert len({re.sub(r'\[.*?\]','',y) for y in r[8][0][1]})==4,p
for r in rows: assert all(r[i] for i in (4,5,6,7,8)) and len(r[5])==3,r[1]
if 'review' in sys.argv:
    seen=set()
    for w,t,y,s in log:
        if (t,y) not in seen or y=='?': seen.add((t,y)); print(f'{t}={y} ▸ {s[:40]}')
else:
    open(H+'/../data/g0.json','w').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in rows)+'\n]\n'); print('g0',len(rows),rows[0][0],rows[-1][0])
