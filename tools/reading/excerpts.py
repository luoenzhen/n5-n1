"""Excerpts from Aozora Bunko plain-text files: id -> (file number, [(start text, sentence count)])."""
import re,glob,os
PICK={
 'tebukuro':('637',[('「お母ちゃん、お手々が冷たい',2),('子供の狐は、町の灯を目あてに',1),('とうとう帽子屋がみつかりました',1),('「今晩は」',1),('すると、中では何か',1),('子狐はその光がまばゆかった',1),('「このお手々にちょうどいい',1),('すると帽子屋さんは',5),]),
 'gon1':('628',[('その中山から、少しはなれた山の中に',4),]),
 'gon2':('628',[('そのあくる日もごんは、栗をもって',14),]),
 'chumon':('43754',[('二人の若い紳士が、すっかりイギリス',1),('「ぜんたい、ここらの山は',3),('その時ふとうしろを見ますと',1),('そして玄関には',1),('「どなたもどうかお入りください。',2),('「君、ちょうどいい',2),]),
 'yamanashi':('46605',[('二疋の蟹の子供らが',12),]),
 'ame':('45630',[('雨ニモマケズ',3)]),
 'botchan':('752',[('親譲りの無鉄砲で',9),]),
 'kumo':('92',[('ある日の事でございます',9),]),
 'torokko':('43016',[('小田原熱海間に',8),]),
 'rashomon':('127',[('ある日の暮方の事である',9),]),
 'neko':('789',[('吾輩《わがはい》は猫である。',10),]),
 'kusamakura':('776',[('山路《やまみち》を登りながら',8),]),
 'kokoro':('773',[('私《わたくし》はその人を常に',8),]),
 'ginga':('456',[('「ではみなさんは',5),('するとどこかで、ふしぎな声が',2),]),
 'sangetsu':('624',[('隴西《ろうさい》の李徴',5),]),
 'lemon':('424',[('えたいの知れない不吉な塊',8),]),
 'gakumon':('47061',[('「天は人の上に人を造らず',4),]),
 'takase':('45245',[('高瀬舟《たかせぶね》は京都の',6),]),
 'hatsukoi':('1508',[('まだあげ初《そ》めし',1)]),
 'yogore':('894',[('汚れつちまつた悲しみに',1)]),
}
def body(n,D):
    t=open(f'{D}/{n}.txt').read(); p=t.split('-'*55); return (p[2] if len(p)>2 else t).split('底本：')[0]
def clean(s): return re.sub(r'［＃[^］]*］','',s).replace('｜','').strip('　 \n')
def sentences(t): return [clean(x) for x in re.findall(r'「[^」]*」|[^。！？「\n]*(?:「[^」]*」[^。！？「\n]*)*[。！？]|[^\n]+',t) if clean(x)]
if __name__=='__main__':
    import sys; D=sys.argv[1]
    for k,(n,ps) in PICK.items():
        b=body(n,D); i=0
        if k in('ame','hatsukoi','yogore'):
            a=b.find(ps[0][0]); print('\n##',k); print(clean(b[a:a+900])); continue
        print('\n##',k)
        for st,c in ps:
            a=b.find(st)
            if a<0: a=re.sub(r'《[^》]*》','',b).find(st); print('   !! 找不到',st,'(去注音后',a,')'); continue
            for x in sentences(b[a:a+2500])[:c]: print(i,x); i+=1
