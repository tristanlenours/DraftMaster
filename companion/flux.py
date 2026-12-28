"""Lecture de table en cube : ce qui circule, ce qui revient. Repères tirés des drafts publics 17Lands."""
import csv,gzip,json,re,sys,tempfile,urllib.request,shutil
from functools import lru_cache
from itertools import groupby
from math import sqrt
from pathlib import Path
from import17 import folder
from lands import normalized

HOME=folder/'flux'
TABLE=8
# Mesuré sur 9 545 drafts mis de côté : la couleur qui passe au premier booster annonce faiblement le troisième (r=0,15).
LAST=12

def rows(path):
    """Donne chaque draft : une liste (paquet, choix, cartes proposées, carte prise), numérotée à partir de 1."""
    with gzip.open(path,'rt',encoding='utf8',newline='') as f:
        reader=csv.reader(f)
        head=next(reader)
        at={k:head.index(k) for k in ('draft_id','pack_number','pick_number','pick')}
        cols=[i for i,k in enumerate(head) if k.startswith('pack_card_')]
        first,last=cols[0],cols[-1]+1
        if cols!=list(range(first,last)):raise ValueError('Colonnes inattendues')
        names=[head[i][10:] for i in cols]
        yield head,names
        for uid,group in groupby(reader,key=lambda r:r[at['draft_id']]):
            draft=[]
            for r in group:
                line=''.join(v or '0' for v in r[first:last])
                if len(line)!=len(names):raise ValueError('Quantité inattendue')
                draft.append((int(r[at['pack_number']])+1,int(r[at['pick_number']])+1,[m.start() for m in re.finditer('[1-9]',line)],r[at['pick']],r))
            yield uid,draft

def aggregate(path):
    data=rows(path)
    return count(next(data)[1],data)

def count(names,data):
    index={n:i for i,n in enumerate(names)}
    seen=[[0]*15 for _ in names]
    back=[[0]*7 for _ in names]
    base=[[0]*7 for _ in names]
    taken=[[0,0] for _ in names]
    drafts=0
    for uid,draft in data:
        drafts+=1
        packs={(b,p):cards for b,p,cards,*_ in draft}
        for b,p,cards,pick,*_ in draft:
            if p>15:continue
            for i in cards:seen[i][p-1]+=1
            if pick in index:
                taken[index[pick]][0]+=p
                taken[index[pick]][1]+=1
            # La carte prise ne peut pas revenir : seules les autres renseignent sur la table.
            if p<8 and (later:=packs.get((b,p+TABLE))) is not None:
                for i in cards:
                    if names[i]!=pick:
                        base[i][p-1]+=1
                        back[i][p-1]+=i in later
    if not drafts:raise ValueError('Archive vide')
    return dict(drafts=drafts,cards={n:dict(seen=seen[i],base=base[i],back=back[i],taken=taken[i]) for i,n in enumerate(names) if seen[i][0]})

def build(key,path=None):
    if not re.fullmatch(r'Cube[A-Za-z0-9_-]*\.[A-Za-z]+',key):raise ValueError('Réservé aux cubes : '+key)
    url=f'https://data.17landscapes.com/analysis_data/draft_data/draft_data_public.{key}.csv.gz'
    with tempfile.TemporaryDirectory() as d:
        if not path:
            path=Path(d)/'archive.gz'
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Lumen-MTGA/1.0 (personal draft analysis)'}),timeout=60) as src,path.open('wb') as out:shutil.copyfileobj(src,out)
        data=dict(key=key,source=url,**aggregate(path))
    HOME.mkdir(parents=True,exist_ok=True)
    target=HOME/(key+'.json')
    tmp=target.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    tmp.replace(target)
    print(key,data['drafts'],'drafts',len(data['cards']),'cartes')

class Table:
    def __init__(self,data):
        self.drafts=data['drafts']
        self.cards={normalized(n):v for n,v in data['cards'].items()}
        self.cache={}
    def stay(self,name,pick):
        """Probabilité qu’une carte ouverte au premier choix soit encore là à ce choix."""
        c=self.cards.get(normalized(name))
        if not c or c['seen'][0]<200 or not 1<=pick<=15:return None
        return min(1,c['seen'][pick-1]/c['seen'][0])
    def wheel(self,name,pick):
        """Probabilité de revoir une carte non prise huit choix plus tard."""
        c=self.cards.get(normalized(name))
        if not c or not 1<=pick<=7 or c['base'][pick-1]<200:return None
        return c['back'][pick-1]/c['base'][pick-1]
    def expected(self,pick,colors):
        """Surprise moyenne et variance par couleur, pour une carte tirée au hasard parmi celles encore présentes."""
        if pick not in self.cache:
            total=0
            stats={k:[0,0] for k in 'WUBRG'}
            for name in self.cards:
                s=self.stay(name,pick)
                if s is None:continue
                total+=s
                for k in colors(name):
                    v=(1-s)/len(colors(name))
                    stats[k][0]+=s*v
                    stats[k][1]+=s*v*v
            self.cache[pick]={k:(a/total,b/total-(a/total)**2) for k,(a,b) in stats.items()} if total else {}
        return self.cache[pick]
    def flow(self,looks,colors):
        """Écart réduit par couleur sur les choix 2 à 12. Positif : la couleur passe plus que d’habitude."""
        got={k:0 for k in 'WUBRG'}
        mean={k:0 for k in got}
        var={k:0 for k in got}
        for pick,names in looks:
            if not 2<=pick<=LAST:continue
            known=[(n,s) for n in names if (s:=self.stay(n,pick)) is not None]
            reference=self.expected(pick,colors)
            if not known or not reference:continue
            for n,s in known:
                for k in colors(n):got[k]+=(1-s)/len(colors(n))
            for k,(m,v) in reference.items():
                mean[k]+=len(known)*m
                var[k]+=len(known)*v
        return {k:(got[k]-mean[k])/sqrt(var[k]) if var[k]>0 else 0 for k in got}

@lru_cache(maxsize=1)
def palette():
    """Couleurs par nom anglais. Les terrains n’indiquent pas ce que jouent les voisins."""
    from coach import lookup
    from extract import db
    ids={}
    for n,title in db.execute('select c.GrpId,l.Loc from Cards c join Localizations_enUS l on l.LocId=c.TitleId where l.Formatted=1 and c.IsPrimaryCard=1 and c.IsToken=0'):
        ids.setdefault(normalized(title),n)
    @lru_cache(maxsize=4000)
    def colors(name):
        n=ids.get(normalized(name))
        c=lookup(n) if n else None
        return '' if not c or c.land else c.colors
    return colors

def event(event):
    return 'Cube_-_Powered.PremierDraft' if re.match(r'^(?:Trad)?CubeDraft_(?:Trad_)?Powered(?:_|$)',event) else ''

@lru_cache(maxsize=4)
def load(key):
    if not key:return None
    try:return Table(json.loads((HOME/(key+'.json')).read_text(encoding='utf8')))
    except (OSError,ValueError,KeyError):return None

COLORS=dict(W='blanc',U='bleu',B='noir',R='rouge',G='vert')

def advise(name,packs,current,choices):
    """Chances de retour par carte et remarques sur la table. N’utilise que les paquets déjà vus et ne modifie pas le classement."""
    from coach import lookup
    table=load(event(name))
    if not table or not current:return {},[]
    b,p=current
    back={c.id:table.wheel(c.en,p) for c,_,_ in choices if c.en}
    notes=[]
    if len(choices)>1:
        (a,x,_),(z,y,_)=choices[:2]
        u,v=back.get(a.id),back.get(z.id)
        if u is not None and v is not None and x-y<.8 and u>=.5 and u-v>=.25:
            notes.append(f'{a.name} revient {u:.0%} du temps, {z.name} {v:.0%}. Leurs scores sont proches : prendre {z.name} d’abord peut te laisser les deux.')
    # Aux trois derniers choix, le reliquat du paquet n’apprend plus rien.
    if TABLE<p<=LAST:
        first=packs.get((b,p-TABLE),())
        late=sorted((w,lookup(n).name) for n in packs.get((b,p),()) if n in first and (w:=table.wheel(lookup(n).en,p-TABLE)) is not None and w<=.3)
        if late:notes.append('Retour inattendu · '+', '.join(f'{title} ({w:.0%} d’habitude)' for w,title in late[:2])+'. Tes voisins n’en voulaient pas.')
    # Les boosters 1 et 3 viennent du même voisin. Le signal est faible et change d’un choix à l’autre :
    # il n’est donné qu’une fois le premier booster complet, au moment de confirmer ses couleurs.
    looks=[(k,[lookup(n).en for n in cards]) for (pack,k),cards in packs.items() if pack==1]
    if b==2 and p<=3:
        k,score=max(table.flow(looks,palette()).items(),key=lambda x:x[1])
        if score>=1.5:notes.append(f'Le {COLORS[k]} passe plus que d’habitude au booster 1. Le même voisin te sert au booster 3. Indice faible, à n’utiliser que pour départager.')
    return back,notes

if __name__=='__main__':build(*sys.argv[1:])
