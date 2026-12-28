"""Note brute des cartes du Powered Cube : plusieurs relevés déjà présents dans DraftMaster, réunis dans un petit fichier.

Refaire le fichier après une mise à jour des relevés : python notes.py. Aucun accès au réseau."""
import json
from pathlib import Path
from statistics import mean,pstdev
from import17 import folder

DATA=Path(__file__).resolve().parent.parent/'data'
HOME=folder/'notes'
KEY='Cube_-_Powered'
# Occurrences ajoutées à la moyenne : une carte peu vue reste près du centre.
PRIOR=600
# Le relevé LimitedGrades porte sur une édition plus récente du cube : il compte double.
RECENT=2

def build():
    from lands import normalized
    read=lambda p:json.loads((DATA/p).read_text(encoding='utf8'))
    names=[n for s in read('arena-cubes/arena_powered/list.json')['sections'].values() for n in s]
    old=json.loads((folder/(KEY+'.PremierDraft.json')).read_text(encoding='utf8'))['cards']
    recent=read('power-rankings/limitedgrades-powered-cache.json')
    untapped=read('power-rankings/untapped-reference-v2.json')
    catalog=read('cards/master-cards.json')['cards']
    catalog=catalog.values() if isinstance(catalog,dict) else catalog
    base=sum(w for w,_ in old.values())/sum(n for _,n in old.values())
    games=sum(c['gameCount'] for c in recent['cards'])
    middle=sum(c['winrate']*c['gameCount'] for c in recent['cards'])/games/100
    cards={}
    for n in (*names,*old,*(c['name'] for c in recent['cards']),*untapped['scores']):cards.setdefault(normalized(n),dict(name=n))
    total={k:[0,0] for k in cards}
    for n,(w,k) in old.items():
        total[normalized(n)][0]+=w-k*base
        total[normalized(n)][1]+=k
    for c in recent['cards']:
        k=c['gameCount']
        total[normalized(c['name'])][0]+=RECENT*k*(c['winrate']/100-middle)
        total[normalized(c['name'])][1]+=RECENT*k
        cards[normalized(c['name'])]['recent']=[c['winrate'],k]
    for k,(gain,n) in total.items():
        if n>=300:cards[k]['results']=gain/(n+PRIOR)
    for n,v in untapped['scores'].items():cards[normalized(n)]['untapped']=v
    for c in catalog:
        k=normalized(c['name'])
        if k in cards and 'untapped' not in cards[k] and 'results' not in cards[k]:cards[k]['catalog']=c['powerScore']['score']
    spread=pstdev(c['results'] for c in cards.values() if 'results' in c)
    scores=list(untapped['scores'].values())
    centre,width=mean(scores),pstdev(scores)
    out={}
    for k,c in sorted(cards.items()):
        parts=[c['results']/spread] if 'results' in c else []
        if 'untapped' in c:parts.append((c['untapped']-centre)/width)
        # Score du catalogue calculé d’après l’Elo CubeCobra : même échelle, influence réduite.
        if not parts and 'catalog' in c:parts.append(.6*(c['catalog']-centre)/width)
        if not parts:continue
        row=dict(z=round(mean(parts),3))
        if 'recent' in c:row['recent']=c['recent']
        for f in ('untapped','catalog'):
            if f in c:row[f]=round(c[f])
        out[k]=row
    HOME.mkdir(parents=True,exist_ok=True)
    target=HOME/(KEY+'.json')
    tmp=target.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(key=KEY,sources=['17Lands, novembre 2025','LimitedGrades, '+recent['capturedAt'][:10],'Untapped, '+untapped['generatedAt'][:10],'Catalogue DraftMaster (Elo CubeCobra)'],cards=out),ensure_ascii=False,separators=(',',':'),sort_keys=True),encoding='utf8')
    tmp.replace(target)
    here={normalized(n) for n in names}
    print(len(here),'cartes du cube ·',sum(k in out for k in here),'notées ·',sum('catalog' in out.get(k,{}) for k in here),"d’après le catalogue ·",sorted(cards[k]['name'] for k in here-set(out)))

if __name__=='__main__':build()
