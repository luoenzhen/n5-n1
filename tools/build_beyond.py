"""Build data/pro.json (after N1: exams, business Japanese, natural speech, reading between the lines, reading, writing) from tools/beyond/*.txt,
written for this project. usage: build_beyond.py [review]"""
import sys,os,re,json
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); import furi
from furi import ruby,isj,log
B=H+'/beyond/'; furi.FIX.update(json.load(open(B+'furigana.json')))
def lines(f): return [(l[0],l[1:].strip()) for l in open(B+f).read().split('\n') if l and l[0]!='#']
def q(b,w): # question|Chinese|right|wrong x3|why
    x,zh,*o,why=b.split('|'); assert len(o)==4 and len(set(o))==4,b; gap='（　）' in x; ja=gap or isj(x)
    if gap: a,c=x.split('（　）'); x=ruby(a+'〇'+c,w).replace('〇','（　）') if ja else x
    elif ja and '【' in x: x=ruby(x.replace('【','〔').replace('】','〕'),w).replace('〔','【').replace('〕','】')
    return [x,o,why,zh]
def opts(o,w,read=False): return [y if read or not (isj(y) or JA) else ruby(y,w) for y in o]
talks=[];texts=[];sets=[];write=[];exams=[]
for k,b in lines('1_talks.txt'):
    if k=='@': i,c,t,sc=b.split('|'); x=dict(id=i,no=len(talks)+1,c=c,lv='N1+',t=t,scene=sc,roles={},lines=[],key={},notes=[],words=[],tip='',quiz=[]); talks.append(x)
    elif k=='R': r,n=b.split('='); x['roles'][r]=n.split('|')
    elif k=='K' and b.count('|')==2: j,z,d=b.split('|'); x['key']=dict(ja=ruby(j,x['t']),zh=z,d=d)
    elif k=='N': x['notes'].append([ruby(b.split('|')[0],x['t']),b.split('|')[1]])
    elif k=='I': x['tip']=b
    elif k=='?': JA='（　）' in b; y=q(b,x['t']); y[1]=opts(y[1],x['t']); x['quiz'].append(y)
    else: assert b[0]==':',b; j,z=b[1:].strip().split('|'); assert k in x['roles'],(k,x['t']); x['lines'].append([k,ruby(j,x['t']),z])
for k,b in lines('2_texts.txt'):
    if k=='@': i,c,t,tz,d=b.split('|'); x=dict(id=i,g='pro',c=c,lv='N1+',t=ruby(t),tz=tz,by='原创',d=d,src='',lines=[],quiz=[],words=[]); texts.append(x)
    elif k=='+': j,z=b.split('|'); x['lines'].append([ruby(j,t),z])
    else: y=b.split('|'); assert len(y)==6,b; JA=True; x['quiz'].append([y[0],opts(y[1:5],t),y[5]])
for k,b in lines('3_sets.txt'):
    if k=='@': i,c,t,d,e=b.split('|'); x=dict(id=i,c=c,t=t,d=d,e=e,quiz=[]); sets.append(x)
    else:
        JA=isj(b.split('|')[2]) or '（　）' in b; y=q(b,x['t']); y[1]=opts(y[1],x['t'],read=x['id'] in('z5','z6')); x['quiz'].append(y)
for k,b in lines('4_writing.txt'):
    if k=='@': i,t,d,e=b.split('|'); x=dict(id=i,t=t,d=d,e=e,steps=[],lines=[],notes=[],tasks=[]); write.append(x)
    elif k=='S': x['steps'].append(b)
    elif k=='+': j,z=b.split('|'); x['lines'].append([ruby(j,t),z])
    elif k=='N': j,z=b.split('|'); x['notes'].append([ruby(j,t),z])
    else: a,c,j,z,n=b.split('|'); x['tasks'].append([a,c.split('；'),ruby(j,t),z,int(n)]); print(x['id'],'model answer',len(j),'characters for',n)
known={y['id'] for y in talks+texts+sets+write}
for k,b in lines('5_exams.txt'):
    if k=='@': n,j,top,who,url=b.split('|'); x=dict(n=n,ja=j,top=top,who=who,url=url,d='',parts=[],use=[]); exams.append(x)
    elif k=='>': x['d']=b
    elif k=='*': x['parts']=b.split('；')
    else: x['use']=b.split(' '); assert set(x['use'])<=known
for x in talks: assert len(x['lines'])>=8 and x['key'] and x['tip'] and len(x['notes'])>=3 and len(x['quiz'])==3,x['t']; assert {l[0] for l in x['lines']}==set(x['roles']),x['t']
if 'review' in sys.argv:
    seen=set()
    for w,t,r,s in log:
        if (t,r) not in seen or r=='?': seen.add((t,r)); print(f'{t}={r} ▸ {s[:44]}')
else:
    json.dump(dict(exams=exams,talks=talks,texts=texts,sets=sets,write=write),open(H+'/../data/pro.json','w'),ensure_ascii=False,separators=(',',':')); print(len(talks),len(texts),len(sets),sum(len(x['quiz']) for x in sets),len(write),os.path.getsize(H+'/../data/pro.json'))
