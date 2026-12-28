"""Résume les replays publics 17Lands du cube. Usage ponctuel : python resume_cube.py <replay.csv.gz>. Nécessite numpy."""
import csv,gzip,json,re,sys,time,zlib
from collections import Counter,defaultdict
from multiprocessing import Pool
from pathlib import Path
import cube,lands
from coach import lookup
from extract import db,loc

KEYNAME='Cube_-_Powered.PremierDraft'
SOURCE='https://data.17landscapes.com/analysis_data/replay_data/replay_data_public.'+KEYNAME+'.csv.gz'
PATTERNS=dict(contre=r'counter target',
    balayage=r'(destroy|exile) all (creatures|nonland)|all creatures get -|damage to each creature|each player chooses a number of lands',
    retrait=r'(destroy|exile) (up to one |another )?target[^.]{0,40}(creature|permanent)|damage to (any target|target creature)|target creature gets -|sacrifices a[^.]*creature',
    reanimation=r'(return|put)[^.]*creature card[^.]*graveyard[^.]*(to|onto) the battlefield',tour=r'extra turn')
EXTRA={'Balance':'balayage','Damn':'balayage','Winds of Abandon':'balayage','Fiery Confluence':'balayage'}
ints=lambda s:[int(float(x)) for x in s.split('|') if x]
info={}
def card(n):
    if n not in info:
        c=lookup(n)
        row=db.execute('select AbilityIds from Cards where GrpId=?',(n,)).fetchone()
        text=' '.join(loc(x.split(':')[-1],'enUS') for x in row[0].split(',') if x).lower() if row else ''
        fam=EXTRA.get(c.en) or next((k for k,p in PATTERNS.items() if re.search(p,text)),None) if not c.land else None
        info[n]=(c,fam,frozenset(c.colors) if len(c.colors)<=2 else frozenset())
    return info[n]
def init(head):
    global I,DECK,Q,DS,NCOL
    I={n:i for i,n in enumerate(head)};NCOL=len(head);DS=lands.load(KEYNAME)
    ids={}
    for g,t in db.execute('select c.GrpId,l.Loc from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and c.IsToken=0'):ids.setdefault(lands.normalized(t),g)
    DECK=[]
    for i,n in enumerate(head):
        if n.startswith('deck_') and (g:=ids.get(lands.normalized(n[5:]))) and not lookup(g).land:DECK.append((i,DS.rating(lookup(g))-5))
def work(block):
    hands=[];risk=Counter();games=Counter();cards=Counter();again=Counter()
    for line in block.decode('utf8').splitlines():
        r=line.split(',')
        if len(r)!=NCOL:continue
        get=lambda k:r[I[k]]
        test=zlib.crc32(get('draft_id').encode())%5==0
        play=get('on_play')=='True'
        if get('num_mulligans') in ('0','1') and get('user_game_win_rate_bucket'):
            q=sum(v*float(r[i]) for i,v in DECK if r[i] and r[i]!='0')/23
            hands.append((test,get('num_mulligans')=='0',get('won')=='True',float(get('user_game_win_rate_bucket')),q,*cube.features(ints(get('candidate_hand_1')),play,DS.rating)))
        again[get('num_mulligans'),play]+=1
        again[get('num_mulligans')+'+',play]+=get('won')=='True'
        seen=set();named=set()
        for k in range(1,11):
            t,u=k,(k+1 if play else k)
            if not get(f'oppo_turn_{k}_eot_oppo_lands_in_play'):break
            own=[n for x in ('creatures_cast','non_creatures_cast','oppo_instants_sorceries_cast') for n in ints(get(f'oppo_turn_{k}_{x}'))]
            board=ints(get(f'oppo_turn_{k}_eot_oppo_lands_in_play'))
            for n in own+board:seen|=card(n)[2]
            spent=float(get(f'oppo_turn_{k}_oppo_mana_spent') or 0)
            mine=ints(get(f'user_turn_{u}_oppo_instants_sorceries_cast')) if get(f'user_turn_{u}_eot_user_life') else None
            key=''.join(x for x in 'WUBRG' if x in seen)
            if mine is not None:
                fams={card(n)[1] for n in mine}
                for f in ('contre','retrait'):risk[test,f,key,cube.opened(len(board)-spent)]+=1;risk[test,f+'+',key,cube.opened(len(board)-spent)]+=f in fams
                for n in mine:seen|=card(n)[2]
            if k<10 and get(f'oppo_turn_{k+1}_eot_oppo_life'):
                nxt=[n for x in ('creatures_cast','non_creatures_cast','oppo_instants_sorceries_cast') for n in ints(get(f'oppo_turn_{k+1}_{x}'))]
                fams={card(n)[1] for n in nxt}
                for f in ('balayage','reanimation','tour'):risk[test,f,key,cube.stage(len(board)+1)]+=1;risk[test,f+'+',key,cube.stage(len(board)+1)]+=f in fams
            # Pour les réponses, seuls les sorts lancés pendant ton tour comptent.
            for group,quick in ((own,False),(mine or [],True)):
                for n in group:
                    if card(n)[1] and quick==(card(n)[1] in ('contre','retrait')):named.add((card(n)[1],card(n)[0].en))
        key=''.join(x for x in 'WUBRG' if x in seen)
        games[key]+=1
        for f,n in named:cards[key,f,n]+=1
    return hands,risk,games,cards,again
def blocks(f):
    tail=b''
    while b:=f.read(24<<20):
        b=tail+b;i=b.rfind(b'\n')+1;yield b[:i];tail=b[i:]
    if tail:yield tail
def fit(np,X,y):
    w=np.zeros(X.shape[1])
    for _ in range(12):
        p=1/(1+np.exp(-X@w))
        w+=np.linalg.solve((X*(p*(1-p))[:,None]).T@X+5*np.eye(len(w)),X.T@(y-p)-5*w)
    return w
def main(path):
    import numpy as np
    t0=time.time();hands=[];risk=Counter();games=Counter();cards=Counter();again=Counter()
    with gzip.open(path,'rb') as f:
        head=next(csv.reader([f.readline().decode('utf8')]))
        with Pool(6,init,(head,)) as p:
            for a,b,c,d,e in p.imap_unordered(work,blocks(f)):hands+=a;risk.update(b);games.update(c);cards.update(d);again.update(e)
    print(sum(games.values()),'parties',round(time.time()-t0),'s')
    A=np.array(hands,float);T,K,Y,U,Q,F=A[:,0]>0,A[:,1]>0,A[:,2],A[:,3],A[:,4],A[:,5:]
    one=np.ones(len(A));XK=np.c_[one,(U-.55)*10,Q-Q.mean(),F];XM=XK[:,:4];good=U>=.6
    s=lambda z:1/(1+np.exp(-z))
    wk,wm,ws=fit(np,XK[K&~T],Y[K&~T]),fit(np,XM[~K&~T],Y[~K&~T]),fit(np,XK[~T&good],K[~T&good].astype(float))
    pk=s(XK@wk);check=[[round(float(pk[T&K][q].mean()),3),round(float(Y[T&K][q].mean()),3)] for q in np.array_split(np.argsort(pk[T&K]),10)]
    print('mains, prévu et observé',check)
    wk,wm,ws=fit(np,XK[K],Y[K]),fit(np,XM[~K],Y[~K]),fit(np,XK[good],K[good].astype(float))
    def table(which):
        out=defaultdict(dict)
        for (t,f,key,b),n in risk.items():
            if f.endswith('+') or not which(t):continue
            q=out[f].setdefault(key,{});old=q.get(b,[0,0]);q[b]=[old[0]+n,old[1]+risk[t,f+'+',key,b]]
        return out
    train,held=cube.Risk(table(lambda t:not t)),table(lambda t:t)
    for f in held:
        rows=[(train.rate(f,key,b),n,x) for key,q in held[f].items() for b,(n,x) in q.items()]
        rows.sort();total=sum(n for _,n,_ in rows);acc=[0,0,0];line=[]
        for p,n,x in rows:
            acc=[acc[0]+p*n,acc[1]+x,acc[2]+n]
            if acc[2]>=total/6:line.append((round(100*acc[0]/acc[2],1),round(100*acc[1]/acc[2],1)));acc=[0,0,0]
        print(f,'prévu et observé en %',line)
    top={}
    for key in games:
        for f in PATTERNS:
            best=sorted(((n,name) for (k,g,name),n in cards.items() if k==key and g==f),reverse=True)[:12]
            if best:top.setdefault(f,{})[key]=[[name,n] for n,name in best]
    data=dict(key=KEYNAME,source=SOURCE,games=sum(games.values()),period='2025-10-30 au 2025-11-19',colors=dict(games),
        keep=[round(float(v),4) for v in wk],mulligan=[round(float(v),4) for v in wm],habit=[round(float(v),4) for v in ws],
        after={n:{'jeu' if play else 'pioche':[again[n,play],again[n+'+',play]] for play in (True,False)} for n in ('1','2')},
        risk=table(lambda t:True),cards=top)
    cube.HOME.mkdir(parents=True,exist_ok=True)
    out=cube.HOME/(KEYNAME+'.json');out.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(out.name,out.stat().st_size//1024,'Ko',round(time.time()-t0),'s')
if __name__=='__main__':main(sys.argv[1])
