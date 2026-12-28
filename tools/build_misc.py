"""Pack kana recordings, audio lengths and kana strokes. usage: build_misc.py <kana mp3 dir> <NihonList Resources> <tmp dir>"""
import sys,os,glob,json,subprocess
K,R,T=sys.argv[1:4]; H=os.path.dirname(os.path.abspath(__file__)); D=H+'/../'
b=b'';kl={}
for f in sorted(glob.glob(K+'/kana-*.mp3')):
    n=os.path.basename(f)[5:-4]
    if n.startswith('tokushon'): continue
    o=f'{T}/{n}.mp3'
    subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-af','silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03','-ac','1','-ar','24000','-b:a','48k','-map_metadata','-1',o],check=True)
    d=open(o,'rb').read(); kl[n]=[len(b),len(d)]; b+=d
open(D+'audio/kana.mp3','wb').write(b)
packs=[json.load(open(f'{H}/len/{p}.json')) for p in range(107)]
assert sum(map(len,packs))==10654
json.dump({'kana':kl,'words':packs},open(D+'data/audio.json','w'),separators=(',',':'))
s=json.load(open(R+'/kana_strokes.json'))
json.dump({chr(int(k,16)):v for k,v in s.items()},open(D+'data/strokes.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(kl),len(b),len(s))
