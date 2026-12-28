"""Run before every release: gives the site a version made from its own files, so that open and cached pages notice the change.
usage: release.py [check]"""
import hashlib,os,re,sys
R=os.path.dirname(os.path.abspath(__file__))+'/../'; U=R+'js/update.js'; src=open(U).read(); line=re.compile(r"VERSION = '[^']*'")
h=hashlib.sha256()
for d in ('.','js','css','data'):
    for f in sorted(os.listdir(R+d)):
        if (d!='.' or f=='index.html') and os.path.isfile(R+d+'/'+f): h.update(f.encode()); h.update(line.sub('',open(R+d+'/'+f,encoding='utf-8').read()).encode())
v=h.hexdigest()[:10]
if 'check' in sys.argv: assert f"VERSION = '{v}'" in src and v in open(R+'version.json').read(),'run tools/release.py first'
else: open(U,'w').write(line.sub(f"VERSION = '{v}'",src)); open(R+'version.json','w').write('{"v":"'+v+'"}\n')
print('version',v)
