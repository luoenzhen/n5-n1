"""Build site/data/*.json from the source datasets. Word ids are the learning order and are FROZEN in tools/ids.json,
because saved progress refers to them. usage: build_data.py <NihonList Resources dir>"""
import json,re,sys,os,collections
R=sys.argv[1]; H=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(H,'../data')
words=json.load(open(R+'/vocab.json'))['words']
shin=json.load(open(R+'/opencc_jp_shinjitai.json'))['characters']; t2s=json.load(open(R+'/opencc_t2s.json'))['characters']
LV=['N5','N4','N3','N2','N1']
clean=lambda s:re.sub(r'\[[^\]]*\]','',s).replace(' ','')
seen=set(); W=[]
for x in sorted(words,key=lambda a:(LV.index(a['l']),float(a['o']))):
    key=(clean(x['w']),x['k'],x['m'])
    if key in seen: continue
    seen.add(key); W.append(x)
idf=os.path.join(H,'ids.json'); ids=json.load(open(idf)) if os.path.exists(idf) else {}
for x in W:
    if x['id'] not in ids: ids[x['id']]=len(ids)
json.dump(ids,open(idf,'w'))
JP_ONLY={'気':'气','沢':'泽','広':'广','駅':'驿','図':'图','働':None,'込':None,'畑':None,'峠':None,'匂':None,'弁':None}
def glyph(w):
    out=[]
    for c in dict.fromkeys(w):
        if not '一'<=c<='鿿': continue
        s=t2s.get(shin.get(c,c),shin.get(c,c))
        if c in JP_ONLY: s=JP_ONLY[c]
        if s and s!=c: out.append(c+s)
    return out[:4]
files=collections.defaultdict(list)
for x in W:
    w=clean(x['w'])
    ex=[[e['t'],e['r'],e['z']] for e in x['s']]
    files[x['l']].append([ids[x['id']],w,x['k'],x['m'],x.get('a',''),x['p'],x.get('n',''),''.join(glyph(w)),ex])
FIX={int(k):v for k,v in json.load(open(H+'/word_fixes.json')).items()} # corrections to the source list
for l,a in files.items():
    a.sort(key=lambda r:r[0])
    for r in a:
        f=FIX.get(r[0],{}); r[1]=f.get('w',r[1]); r[3]=f.get('m',r[3])
        for x,y in f.get('ex',[]):
            for e in r[8]: e[1]=e[1].replace(x,y)
    open(f'{OUT}/{l.lower()}.json','w').write('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False,separators=(',',':')) for r in a)+'\n]\n')
    print(l,len(a),a[0][0],a[-1][0])
