"""Listes de travail en Limité. Utilise seulement les choix enregistrés et les terrains de base."""
from itertools import combinations
from collections import Counter
import re
from functools import lru_cache
from coach import NAMES, lookup, PALETTE
import archetypes, commentaire, lands, moteur

BASICS=dict(zip(PALETTE,['Plains','Island','Swamp','Mountain','Forest']))

def mana(c):
    if len(c.colors)==5:
        explicit=set(re.findall(r'Ajoutez \{([WUBRG])\}',c.text))
        if explicit:return explicit
    return set(c.colors)

def mox(c):
    """Couleur d’un Mox sans condition, sinon ''. Dans ta couleur, il tient la place d’un terrain."""
    found=c.cmc==0 and not c.land and re.search(r'^\{T\} ?: Ajoutez \{([WUBRG])\}\.$',c.text,re.M)
    return found[1] if found else ''

def build(ids,event):
    cards=list(map(lookup,ids))
    data=lands.load(lands.event_key(event))
    result=[]
    for style in ('Pression','Équilibre'):
        options=[]
        for count in (1,2,3):
            for pair in combinations(PALETTE,count):
                colors=set(pair)
                spells=[c for c in cards if not c.land and c.en and set(c.colors)<=colors]
                if len(spells)<22:continue
                ranked=[(a.card,a.score,a.why) for a in moteur.rank(spells,spells,data)[0]]
                if ranked[0][2]==moteur.OFF:raise moteur.Down()
                def weight(row):
                    c,v,_=row
                    return v+(1.35 if c.creature and c.cmc<=2 else -.65*max(0,c.cmc-3)) if style=='Pression' else v
                order=sorted(ranked,key=weight,reverse=True)
                fast=style=='Pression' and sum(c.creature and c.cmc<=2 for c,_,_ in order[:24])>=7 and len(order)>=24
                # Un Mox de ces couleurs passe devant : il remplace un terrain, pas un sort.
                order.sort(key=lambda r:mox(r[0]) not in pair)
                size=min((24 if fast else 23)+sum(mox(c) in pair for c,_,_ in order),len(order))
                main=[c for c,_,_ in order[:size]]
                demand=Counter()
                for c in main:
                    for k in c.colors:
                        demand[k]+=1+(c.cmc<=2)
                if set(demand)!=colors:continue
                dual=[c for c in cards if c.land and len(mana(c)&colors)>1]
                dual.sort(key=lambda c:('arrive engagé.' in c.text,c.en))
                dual=dual[:7]
                basics=Counter()
                sources=Counter(k for c in dual for k in mana(c)&colors)
                sources.update(k for c in main if (k:=mox(c)) in colors)
                utility=[c for c in cards if c.en in ('Strip Mine','Wasteland')][:1] if count<=2 and len(dual)>=2 else []
                for _ in range(40-size-len(dual)-len(utility)):
                    k=max(pair,key=lambda k:demand[k]**.5/(sources[k]+1))
                    basics[k]+=1
                    sources[k]+=1
                if count==3 and min(sources.values())<4:continue
                score=sum(map(weight,order[:size]))-4*(count-1)-sum(max(0,(8 if demand[k]>=6 else 5)-sources[k])*2 for k in pair)
                deck=main+dual+utility
                used=Counter(c.id for c in deck)
                cuts=[]
                for c in cards:
                    if used[c.id]:used[c.id]-=1
                    elif not c.land and set(c.colors)<=colors:cuts.append(c.en)
                names=Counter(c.en for c in sorted(deck,key=lambda c:(c.land,c.cmc,c.en)))
                names.update({BASICS[k]:n for k,n in basics.items()})
                assert sum(names.values())==40
                options.append((score,dict(style=style,colors=''.join(pair),sources=dict(sources),
                   spells=size,creatures=sum(c.creature for c in main),early=sum(c.creature and c.cmc<=2 for c in main),
                   curve=[sum(min(c.cmc,6)==n for c in main) for n in range(7)],cuts=cuts,
                   text='Deck\n'+'\n'.join(f'{n} {name}' for name,n in names.items()))))
        if options:
            best=max(options,key=lambda row:row[0])[1]
            if not result or set(best['text'].splitlines())!=set(result[0]['text'].splitlines()):result.append(best)
    return result

SPELLS=23

def slow(c):
    """Terrain qui arrive engagé sans recours. Payer des points de vie en est un."""
    return bool(re.search(r'arrive engagée?\.',c.text)) and not re.search(r'payer \d+ points? de vie',c.text)

@lru_cache(maxsize=8)
def trim(ids,event):
    """Le pool trié pour jouer 40 cartes dans les deux couleurs du deck, avec la raison de chaque coupe.

    kind : couleur, faible ou terrain pour une carte à retirer, limite pour une place à discuter, vide pour une carte à garder.
    Rien n’est proposé tant que le deck n’a pas deux couleurs."""
    s=commentaire.State(event,ids)
    if len(s.pair)<2:return None
    ranked=commentaire.advice(event,ids,ids)[0]
    if ranked[0].why==moteur.OFF:raise moteur.Down()
    keep,rows=[],[]
    data=lands.load(lands.event_key(event))
    raw={a.card.id:('≈' if data and data.rated and not data.known(a.card) else '')+commentaire.number(max(0,min(10,a.raw))) for a in ranked if a.card.en and a.card.en not in BASICS.values()}
    def row(c,kind='',tag='',why=''):rows.append(dict(id=c.id,name=c.name,en=c.en,fr=c.fr,land=c.land,kind=kind,tag=tag,why=why,raw=raw.get(c.id,'')))
    # Un Mox de tes couleurs remplace un terrain : un sort de plus, un terrain de moins.
    own=set(s.pair)
    ranked=sorted(ranked,key=lambda a:mox(a.card) not in own)
    room=SPELLS+sum(mox(a.card) in own for a in ranked)
    playable=sum(not a.card.land and bool(a.card.en) and not a.out for a in ranked)
    for a in ranked:
        c=a.card
        if not c.en:continue
        note=commentaire.number(a.score)
        if c.land:
            made=mana(c)
            if made and not made&set(s.pair):row(c,'terrain','Terrain hors couleurs','Aucune de tes couleurs')
            # Un terrain engagé qui ne donne qu’une couleur fait moins bien qu’un terrain de base.
            elif len(made&set(s.pair))==1 and slow(c):row(c,'terrain','Terrain de base plutôt','Arrive engagé pour une seule de tes couleurs')
            else:row(c)
        elif out:=a.out:
            asked=' et du '.join(NAMES[k] for k in out)
            row(c,'couleur','Demande du '+asked,'Demande du '+asked)
        elif len(keep)<room:
            keep.append(c)
            # Les deux dernières places se discutent, s’il existe de quoi les remplacer.
            if len(keep)>room-2 and playable>room and not mox(c):row(c,'limite','À discuter · '+note,'Dernière place, '+note+' sur 10 pour ce deck')
            else:row(c)
        else:row(c,'faible','En trop · '+note,note+' sur 10 pour ce deck')
    return dict(colors=commentaire.painted(s.pair),cards=rows,missing=max(0,commentaire.SPELLS-len(keep)),spells=len(keep),
        creatures=sum(c.creature for c in keep),early=sum(c.creature and c.cmc<=2 for c in keep),answers=sum(commentaire.answer(c) for c in keep),
        curve=[sum(min(c.cmc,6)==n for c in keep) for n in range(7)],lands=40-len(keep),mox=sum(mox(c) in own for c in keep))
