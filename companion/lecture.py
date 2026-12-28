"""Lecture d’ensemble du draft, pour le bandeau sous Arena.

Les étiquettes disent déjà quoi prendre et pourquoi en trois mots. Ici, on dit ce qu’elles ne montrent pas : niveau du booster,
cartes qui font le tour, couleurs qui partent, synergie à expliquer, état du deck. Tout est calculé, sans IA, sur les boosters déjà vus."""
from functools import lru_cache
import archetypes,flux,moteur
from coach import NAMES,lookup
from commentaire import ANSWERS,EARLY,HINTS,SPELLS,State,also,answer,measured,note,painted,percent,plural,ranking,richness,strongest
from lands import normalized

# Au-delà, le texte ne tient plus sur les deux lignes du bandeau.
LIMIT=250
# Une remarque de cette force passe même si le sujet vient d’être abordé.
URGENT=80
# Nombre de choix pendant lesquels un sujet ordinaire n’est pas repris.
QUIET=3
# Un deck qui va bien n’a pas besoin de l’entendre souvent.
REST=dict(équilibre=12,complet=5)
SEATS=8
PLAYERS={1:'Un joueur',2:'Deux joueurs',3:'Trois joueurs',4:'Quatre joueurs',5:'Cinq joueurs',6:'Six joueurs',7:'Sept joueurs'}
BOOSTERS={n:'d’un booster' if n==1 else f'de {n} boosters' for n in range(1,10)}
LINKS={('blink','arrivée'):'{a} peut faire revenir {b} en jeu : son effet d’arrivée se déclenche une fois de plus.',
 ('équipement','jetons'):'Les jetons de {b} servent de porteurs à {a} : perdre une créature ne te laisse pas sans cible.',
 ('sacrifice','jetons'):'{b} fournit des jetons à sacrifier pour {a}, sans te coûter une vraie carte.',
 ('attaque','jetons'):'{a} renforce toute l’équipe : chaque jeton de {b} compte alors comme une vraie menace.'}

def of(colors):return also(['du '+NAMES[k] for k in 'WUBRG' if k in colors])
def count(n,word):return plural(n,word) if n else 'Aucune '+word
def low(text):return text[:1].lower()+text[1:]

def table_talk(event,k,pack,first,mine,s):
    """Choix 9 à 12 : le premier booster est revenu. Ce qui reste et ce qui est parti."""
    b,p=k
    table=flux.load(flux.event(event))
    if not table or not first or not SEATS<p<=flux.LAST:return
    came=[lookup(n) for n in pack if n in first]
    rare=sorted((w,c.name,c) for c in came if note(event,c)>=5.5 and not (c.land and len(set(c.colors)&set(s.pair))<2) and (w:=table.wheel(c.en,p-SEATS)) is not None and w<=.3)
    if rare:
        w,_,c=rare[0]
        yield 95-w*20,'tour','Elle a fait le tour',f'{c.name} est revenue ! Sept joueurs l’ont laissée passer, alors que cela n’arrive que {percent(w)} du temps.'+(f' Même surprise pour {rare[1][2].name}.' if len(rare)>1 else f' Elle demande {of(s.outside(c))} : la table n’en veut peut-être pas.' if s.outside(c) else '')
    offered=[lookup(n) for n in first if n not in mine]
    left={c.id for c in came}
    seen={x:[c for c in offered if not c.land and x in c.colors] for x in 'WUBRG'}
    gone={x:sum(c.id not in left for c in v) for x,v in seen.items()}
    hot=max((x for x in seen if len(seen[x])>=3),key=lambda x:(gone[x]/len(seen[x]),gone[x]),default=None)
    cold=min((x for x in seen if len(seen[x])>=3),key=lambda x:(gone[x]/len(seen[x]),-len(seen[x])),default=None)
    if hot and gone[hot]>=3 and gone[hot]/len(seen[hot])>=.75:
        text=f'Ce booster a fait le tour : '+(f'les {gone[hot]} cartes avec du {NAMES[hot]} sont toutes parties.' if gone[hot]==len(seen[hot]) else f'{gone[hot]} des {len(seen[hot])} cartes avec du {NAMES[hot]} sont parties.')
        if cold and cold!=hot and gone[cold]/len(seen[cold])<=.34:text+=f' Le {NAMES[cold]}, lui, est resté : {len(seen[cold])-gone[cold]} sur {len(seen[cold])}.'
        yield 60,'partis','Ce que la table a pris',text+' Un seul booster ne suffit pas à conclure, mais garde-le en tête.'

def late(event,k,pack,s):
    """Choix 3 à 8 : une carte forte qui aurait dû partir."""
    b,p=k
    table=flux.load(flux.event(event))
    if not table or not 3<=p<=SEATS:return
    found=sorted((v,-note(event,c),c.id) for c in map(lookup,pack) if c.en and measured(event,c) and note(event,c)>=7 and (v:=table.stay(c.en,p)) is not None and v<=.25)
    if not found:return
    v,_,n=found[0]
    c=lookup(n)
    text=f'{PLAYERS[p-1]} ont vu {c.name} avant toi et l’ont laissée. À ce choix, elle n’est encore là que {percent(v)} du temps.'
    out=s.outside(c)
    if out and len(s.playable)>=5:text+=f' Elle demande {of(out)} : si cela se répète, cette couleur est peut-être libre en amont.'
    yield 92-v*20,'tardive','Encore là !',text

def level(event,k,ranked,s):
    """Ce que vaut ce booster comparé à ceux qu’on voit d’habitude au même choix."""
    b,p=k
    cards=[c for c,_,_ in ranked if c.en]
    if not cards or not 1<=p<=9:return
    order=sorted(cards,key=lambda c:-note(event,c))
    best=note(event,order[0])
    rich=richness(event,p,round(best,2))
    if rich is None:return
    mine=[c for c in cards if not c.land and s.pair and not s.outside(c)]
    if rich>=.9:
        strong=[c for c in order if note(event,c)>=max(6.5,best-1)][:3]
        text='Moins d’un booster sur dix monte aussi haut à ce choix.'+(f' {also([c.name for c in strong])} auraient chacune pu être le meilleur choix d’un booster ordinaire.' if len(strong)>1 else f' Tout repose sur {order[0].name}, la suite est plus ordinaire.')
        yield 72,'niveau','Booster exceptionnel',text
    elif rich<=.12:
        tail='Aucun regret à avoir : profite-en pour combler un trou du deck.' if len(s.playable)>=5 else 'Ne lui donne pas trop de poids dans le choix de tes couleurs.'
        yield 68,'niveau','Booster maigre',f'Près de neuf boosters sur dix offrent mieux à ce choix. {tail}'
    if len(s.playable)>=6 and best>=6.3 and s.outside(order[0]):
        away=[c for c in order[:4] if s.outside(c) and note(event,c)>=6]
        own=max((note(event,c) for c in mine),default=0)
        if len(away)>=2 and own<5.5:yield 56,'ailleurs','Riche, mais pour les autres',f'{also([c.name for c in away[:3]])} sont hors de ton {painted(s.pair)}. Ce booster aide surtout tes voisins de gauche.' if b!=2 else f'{also([c.name for c in away[:3]])} sont hors de ton {painted(s.pair)}. Ce booster aide surtout tes voisins de droite.'

def plan_ahead(event,k,ranked,s):
    """Deux cartes utiles dans le même booster : laquelle peut attendre."""
    b,p=k
    table=flux.load(flux.event(event))
    if not table or p>=SEATS or len(s.playable)<3:return
    mine=[c for c,x,_ in ranked[1:] if x>=4.6 and not c.land and not s.outside(c)]
    back=[(w,c) for c in mine if (w:=table.wheel(c.en,p)) is not None and w>=.3]
    if back:
        w,c=max(back,key=lambda r:r[0])
        yield 54,'retour','Regarde plus loin',f'{plural(len(mine)+1,"carte")} de ce booster peuvent entrer dans ton deck. {c.name} revient {percent(w)} du temps : laisse-la passer et guette-la au choix {p+SEATS}.'

def synergy(event,ranked,s):
    """La raison longue derrière une des trois premières cartes : son rôle dans le plan, ou avec une carte déjà prise."""
    plans=archetypes.leading(s.cards,2) if archetypes.covers(event) else []
    for i,(c,_,_) in enumerate(ranked[:3]):
        if not c.en or c.land or s.pair and s.outside(c):continue
        for _,a,keys,others in plans:
            allies=sorted((x for x in keys+others if x.en!=c.en),key=lambda x:x.land)
            why=a['reasons'].get(normalized(c.en))
            # Un plan dont les couleurs ne sont pas celles du deck n’éclaire pas ce choix.
            if not why or len(allies)<2 or not set(a['colors'])<=set(s.pair):continue
            named=[x for x in allies if x.en in why]
            for x in named:why=why.replace(x.en,x.name)
            yield (78 if named else 66)-i,'synergie/'+c.en,a['name'],f'{c.name} : {low(why)} Elle rejoint {also([x.name for x in (named or allies)[:2]])} dans ce plan. {a["pitfall"]}'
            break
        for (x,y),text in LINKS.items():
            for mine,want in ((x,y),(y,x)):
                ally=next((o for o in s.playable if want in o.tags and o.en!=c.en),None) if mine in c.tags else None
                if ally:
                    a,o=(c,ally) if mine==x else (ally,c)
                    yield 58-i,'synergie/'+a.en,'Deux cartes qui se parlent',text.format(a=a.name,b=o.name)
        if c.en in HINTS:yield 57-i,'synergie/'+c.en,'Bon à savoir',f'{c.name} : {low(HINTS[c.en])}'

def detour(event,ranked,s):
    """La carte la plus forte est ailleurs : ce que coûterait vraiment le changement de couleur."""
    top=strongest(event,ranked)
    if not top or not s.pair or not s.outside(top) or len(s.playable)<4 or note(event,top)<5.8:return
    out=s.outside(top)
    have=[c for c in s.cards if not c.land and set(out)&set(c.colors)]
    weak=min(s.pair,key=lambda x:sum(x in c.colors for c in s.playable))
    lost=sum(weak in c.colors for c in s.playable)
    yield 53,'détour','Le prix du détour',f'{top.name} tente, mais tu n’as que {plural(len(have),"carte")} dans cette direction ({" et ".join(NAMES[x] for x in out)}). Changer voudrait dire renoncer à {plural(lost,"carte")} avec du {NAMES[weak]}.' if have else f'{top.name} tente, mais ce serait ta première carte avec {of(out)}. Changer voudrait dire renoncer à {plural(lost,"carte")} avec du {NAMES[weak]}.'

def current(event,k,looks,s):
    """La couleur qui circule plus que d’habitude. Indice faible, toujours présenté comme tel."""
    b,p=k
    table=flux.load(flux.event(event))
    if not table or not looks:return
    start=b==2 and p<=3
    x,v=max(table.flow([(q,[lookup(n).en for n in cards]) for q,cards in looks],flux.palette()).items(),key=lambda r:r[1])
    if v<1.5:return
    if start:yield 63,'couleur',f'Le {NAMES[x]} circule',f'Au premier booster, le {NAMES[x]} est passé plus que d’habitude. Le même voisin te servira au troisième. L’indice est faible : utilise-le seulement pour départager deux cartes.'
    else:yield 51,'couleur',f'Le {NAMES[x]} circule',f'Depuis le début de ce booster, tu vois passer plus de {NAMES[x]} fort que d’habitude. '+('C’est une de tes couleurs : d’autres cartes utiles peuvent suivre.' if x in s.pair else 'Un simple indice, pas une raison de changer de cap.')

def course(event,k,s,ranked):
    """Où en est le deck, avec les choix qui restent."""
    b,p=k
    size=len(s.playable)
    ahead=(3-b)*15+16-p if 1<=b<=3 and 1<=p<=15 else 0
    if len(s.pair)<2 or size<4:
        if s.cards:yield 30,'cap','Rien n’est figé','Ton deck n’a pas encore deux couleurs nettes. À ce stade, une carte forte vaut mieux qu’une carte assortie.'
        return
    part=min(1,((b-1)*15+p-1)/45) if 1<=b<=3 else 1
    if p==1 and b>1:
        yield 76,'cap',f'Cap du booster {b}',f'Tu l’ouvres en {painted(s.pair)}, avec {plural(size,"carte")} jouables sur {SPELLS}. '+(f'Il te reste {ahead} choix : '+('la place existe encore pour changer de deuxième couleur.' if b==2 and size<9 else 'tiens ton cap et comble les trous.') if size<SPELLS else 'Le compte y est : ne prends plus que mieux.')
    if size>=SPELLS:
        worst=min(s.playable,key=lambda c:note(event,c))
        yield 55,'complet','Le deck est plein',f'Tu as {size} cartes jouables pour {SPELLS} à 23 places. Une carte de plus n’aide que si elle fait mieux que {worst.name}, ta plus faible.'
    elif b==3 and ahead and SPELLS-size>=ahead*.6:
        yield 64,'compte','Il faut des cartes jouables',f'Il te manque {SPELLS-size} cartes jouables et il reste {ahead} choix. La couleur passe avant la puissance maintenant.'
    here=[c for c,_,_ in ranked if not c.land and not s.outside(c)]
    # Un manque se mesure à ce qu’on devrait avoir à ce moment du draft.
    if part>=.3:
        if s.early<EARLY*part*.7:
            n=sum(c.creature and c.cmc<=2 for c in here)
            yield 50,'courbe','Début de partie fragile',f'{count(s.early,"créature")} à deux manas ou moins sur les {EARLY} visées. '+(f'Ce booster en propose {n} dans tes couleurs.' if n else 'Ce booster n’en a pas dans tes couleurs : ce sera la priorité des suivants.')
        if s.answers<ANSWERS*part*.7:
            n=sum(answer(c) for c in here)
            yield 49,'réponses','Peu de réponses',f'{count(s.answers,"réponse")} sur les {ANSWERS} visées. '+(f'Ce booster en propose {n} dans tes couleurs.' if n else 'Rien ici pour y remédier : garde ce manque en tête.')
        if size>7 and s.creatures<size*.4:yield 48,'menaces','Qui va gagner la partie ?',f'{plural(s.creatures,"créature")} sur {size} cartes jouables. Il te faut de quoi conclure, pas seulement de quoi répondre.'
        if s.top>=5:yield 48,'haut','Le haut de courbe est plein',f'Déjà {s.top} cartes à cinq manas ou plus. À puissance proche, prends désormais la moins chère.'
        if s.duals<1 and b>1:yield 46,'mana','Pense à ton mana',f'Aucun terrain ne relie encore ton {painted(s.pair)}. Ils comptent autant qu’un sort moyen à partir de maintenant.'

        if s.early>=EARLY*part*.7 and s.answers>=ANSWERS*part*.7:
            yield 44,'équilibre','Dans les temps',f'{plural(s.early,"créature")} à deux manas ou moins, {plural(s.answers,"réponse")}, {plural(size,"carte")} jouables : le deck avance bien. Tu peux viser la puissance plutôt que combler un trou.'

def ordinary(event,k,ranked,s):
    """Rien de marquant : situer le booster et dire combien de cartes servent. Sans repère, mieux vaut se taire."""
    own=sum(not c.land and not s.outside(c) for c,_,_ in ranked) if s.pair else 0
    if s.pair and not own:
        yield 10,'calme','Rien pour toi ici',f'Aucun sort de ce booster ne va dans ton {painted(s.pair)}. '+('Un terrain utile, sinon prive un voisin d’une bonne carte.' if k[1]<12 else 'Le reste du paquet ne changera pas ton deck.')
        return
    best=max((note(event,c) for c,_,_ in ranked if c.en),default=0)
    rich=richness(event,k[1],round(best,2)) if 1<=k[1]<=9 else None
    if rich is None:return
    title,place=('Plutôt riche' if rich>=.65 else 'Plutôt pauvre' if rich<=.35 else 'Dans la moyenne',f'Sa meilleure carte dépasse celle {BOOSTERS[max(1,min(9,round(rich*10)))]} sur dix à ce choix. ')
    yield 10,'calme',title,place+(f'{plural(own,"sort")} sur {len(ranked)} cartes {"va" if own<2 else "vont"} dans ton {painted(s.pair)}.' if s.pair else 'Pour l’instant, prends simplement les meilleures cartes.')

@lru_cache(maxsize=400)
def remarks(event,k,pack,pool,first,mine,looks):
    """Remarques possibles à ce choix, de la plus forte à la plus banale."""
    ranked=ranking(event,pack,pool)[0]
    s=State(event,pool)
    if len(pack)==1:return ((99,'fin','Fin de booster',f'Dernière carte. Ton deck compte {plural(len(s.playable),"carte")} jouables'+(f' en {painted(s.pair)}.' if s.pair else '.')),)
    found=[*table_talk(event,k,pack,first,mine,s),*late(event,k,pack,s),*level(event,k,ranked,s),*plan_ahead(event,k,ranked,s),*synergy(event,ranked,s),*detour(event,ranked,s),*current(event,k,looks,s),*course(event,k,s,ranked),*ordinary(event,k,ranked,s)]
    return tuple(sorted((r for r in found if len(r[3])<=LIMIT),key=lambda r:-r[0]))

def read(event,packs,picks,at):
    """La remarque à afficher, ou None s’il n’y a rien d’utile à dire. Rejoue le draft pour ne pas répéter un sujet récent ni une phrase déjà lue."""
    if at not in packs:return None
    try:return pick(event,packs,picks,at)
    except moteur.Down:return dict(topic='moteur',title=moteur.OFF,text=moteur.SILENT)

def pick(event,packs,picks,at):
    last,told={},set()
    pool=[]
    said=None
    for i,k in enumerate(sorted(x for x in packs if x<=at)):
        b,p=k
        pack=tuple(packs[k])
        if pack:
            before=(b,p-SEATS)
            rows=remarks(event,k,pack,tuple(pool),tuple(packs.get(before,())),tuple(picks.get(before,())),
                tuple((q,tuple(v)) for (c,q),v in sorted(packs.items()) if (c==1 if b==2 and p<=3 else c==b and q<=p)) if b==2 and p<=3 or 5<=p<=SEATS else ())
            said=next((r for r in rows if r[3] not in told and r[1] not in told and (r[0]>=URGENT or i-last.get(r[1].split('/')[0],-99)>REST.get(r[1],QUIET))),None)
            if said:
                last[said[1].split('/')[0]]=i
                told.add(said[1] if '/' in said[1] else said[3])
        pool+=picks.get(k,())
    return dict(topic=said[1].split('/')[0],title=said[2],text=said[3]) if said else None
