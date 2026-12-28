"""Build site/data/g5..g1.json. usage: build_grammar.py <yume repo dir>  (run with the pyopenjtalk venv)
row = [id, pattern, connection, meaning, explanation, [[sentence, zh, [chunks]|0]...], note, compare, [[question, [right, wrong...], zh, why]...]]
Ids follow level then course order and are FROZEN: saved progress uses them as g<id>."""
import sys,os,json,re,collections
from grammar_match import load,match,sure,bare,LV
import pyopenjtalk
H=os.path.dirname(os.path.abspath(__file__));OUT=H+'/../data/'
G,Q=load(sys.argv[1])
SEG=re.compile(r'([一-鿿々〆ヶヵ〇]+)\[([^\]]*)\]')
def units(s):
    """[(raw text, bare text)] where a ruby group cannot be cut"""
    out=[];i=0
    for m in SEG.finditer(s):
        out+=[(c,c) for c in s[i:m.start()]]; out.append((m[0],m[1])); i=m.end()
    return out+[(c,c) for c in s[i:]]
def cut(s,a,b):
    """raw text before / inside / after the bare range a..b; None if it would split a ruby group"""
    pos=0;p=['','','']
    for raw,b_ in units(s):
        e=pos+len(b_); k=0 if e<=a else 1 if pos>=a and e<=b else 2 if pos>=b else None
        if k is None: return None
        p[k]+=raw; pos=e
    return p
own=collections.defaultdict(list);bad=[]
for line in open(H+'/grammar_own.txt'):
    f=line.rstrip('\n').split('|'); i=int(f[0])
    if f[1][0]=='*': own[i].append([f[1][1:],f[2:6],f[6],'']); continue
    r,z=G[i]['ex'][int(f[1])]; m=re.fullmatch(r'(.*)\{(.+)\}(.*)',f[2]); t=bare(r)
    at=t.find(m[1]+m[2]+m[3])
    c=cut(r,at+len(m[1]),at+len(m[1])+len(m[2])) if at>=0 else None
    if not c: bad.append(line.strip()+'   <<< '+r); continue
    opts=[c[1]]+f[3:6]
    if len(set(map(bare,opts)))!=4: bad.append('dup '+line)
    own[i].append([c[0]+'（　）'+c[2],opts,z,''])
if bad: print('BAD\n'+'\n'.join(bad)); sys.exit(1)
qs=collections.defaultdict(list);left=0
for q,c,l in match(G,Q):
    if sure(c) and len(q[1])==4 and len(set(q[1]))==4: qs[c[0][1]].append(q)
    else: left+=1
FUNC={'助詞','助動詞','記号'}
def chunks(s):
    t=bare(s)
    if not 9<=len(t)<=46 or re.search(r'[「」『』―…→／（）A-Z？！]|。.',t): return 0
    n=pyopenjtalk.run_frontend(t)
    if sum(len(x['string']) for x in n)!=len(t): return 0
    b=[];pos=0;prev=None
    for x in n:
        glue=prev and (x['pos'] in FUNC or x['pos_group1'] in('接尾','非自立') or prev['pos']=='接頭詞'
             or (x['pos']=='名詞' and prev['pos']=='名詞' and prev['string']!='、') or (x['pos']=='動詞' and x['pos_group1']!='自立') or (prev['pos_group1']=='サ変接続' and x['orig']=='する') or prev['pos_group1']=='数')
        if not glue or (prev and prev['string']=='、'): b.append(pos)
        pos+=len(x['string']); prev=x
    ends=b[1:]+[len(t)]; parts=[]
    for a,e in zip(b,ends):
        c=cut(s,a,e)
        if not c: return 0
        parts.append(c[1])
    # join the shortest neighbours until there are at most five pieces
    while len(parts)>5:
        i=min(range(len(parts)-1),key=lambda i:len(bare(parts[i]))+len(bare(parts[i+1]))); parts[i:i+2]=[parts[i]+parts[i+1]]
    if len(parts)<4 or len(set(map(bare,parts)))!=len(parts): return 0
    assert ''.join(parts)==s
    return parts
rows=collections.defaultdict(list);stat=collections.Counter()
for g in G:
    ex=[[r,z,chunks(r)] for r,z in g['ex']]
    q=qs[g['id']]+own[g['id']]
    stat['q']+=len(q);stat['noq']+=not q;stat['order']+=any(e[2] for e in ex);stat['orders']+=sum(bool(e[2]) for e in ex)
    if not q: print('no question',g['id'],g['p'])
    rows[g['lv']].append([g['id'],g['p'],g['c'],g['m'],g['d'],ex,g['note'],g['cmp'],q])
for l in LV:
    json.dumps(rows[l]); open(f'{OUT}g{l[1]}.json','w').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in rows[l])+'\n]\n')
    print(l,rows[l][0][0],rows[l][-1][0],len(rows[l]),os.path.getsize(f'{OUT}g{l[1]}.json'))
print(dict(stat),'left for level tests',left)
import random; random.seed(3)
for g in random.sample(G,14):
    r=rows[g['lv']][g['id']-rows[g['lv']][0][0]]
    for e in r[5]:
        if e[2]: print(' | '.join(map(bare,e[2]))); break
